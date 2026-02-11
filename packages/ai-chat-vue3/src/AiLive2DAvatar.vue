<!-- packages/ai-chat-vue3/src/AiLive2DAvatar.vue -->
<template>
  <div ref="container" class="ai-live2d-container">
    <canvas ref="canvasEl" />
    <div v-if="loading" class="ai-live2d-loading">載入模型中</div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import * as PIXI from 'pixi.js';
import { Live2DModel } from 'pixi-live2d-display/cubism4';

window.PIXI = PIXI;

const props = defineProps({
  audioLevel: { type: Number, default: 0 }, //音量強度，用於嘴型同步
  // modelUrl: { type: String, default: '/Live2D/kei_basic_free/runtime/kei_basic_free.model3.json' }, //模型 JSON 路徑
  modelUrl: { type: String, default: '/Live2D/Kui/High_school_girl_Kui.model3.json' }, //模型 JSON 路徑
  // modelUrl: { type: String, default: '/Live2D/Lumi/Lumi.model3.json' }, //模型 JSON 路徑
  coreScriptUrl: { type: String, default: '/Live2D/pixiDisplay.min.js' }, //Cubism Core 腳本路徑
  enableInteraction: { type: Boolean, default: false }, //是否啟用滑鼠互動
  enableAutoMotion: { type: Boolean, default: false }, //是否自動播放動作
  autoMotionGroup: { type: String, default: 'Idle' } //自動動作群組名稱
});

const container = ref(null);
const canvasEl = ref(null);
const loading = ref(true);
const baseModelSize = ref({ width: 0, height: 0 }); //模型原始尺寸，避免縮放累積
let app;
let model;
let cubismCorePromise;

const ensureCubismCoreLoaded = () => {
  if (window.Live2DCubismCore) return Promise.resolve();
  if (cubismCorePromise) return cubismCorePromise;

  cubismCorePromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-live2d-cubismcore]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load live2dcubismcore.js')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = props.coreScriptUrl;
    script.async = true;
    script.dataset.live2dCubismcore = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${props.coreScriptUrl}`));
    document.head.appendChild(script);
  });

  return cubismCorePromise;
};

const init = async () => {
  try {
    await ensureCubismCoreLoaded();
  } catch (e) {
    console.error('Live2D Core Load Error:', e);
    loading.value = false;
    return;
  }

  app = new PIXI.Application({
    view: canvasEl.value, //綁定既有 canvas
    resizeTo: container.value, //跟隨容器尺寸自動縮放
    backgroundAlpha: 0, //背景透明
    antialias: true //抗鋸齒
  });

  try {
    model = await Live2DModel.from(props.modelUrl, { autoInteract: props.enableInteraction }); //讀取模型，依設定開啟互動
    baseModelSize.value = {
      width: model.width || 0,
      height: model.height || 0
    };
    fitModel();
    app.stage.addChild(model);

    if (props.enableAutoMotion) {
      const motionManager = model?.internalModel?.motionManager; //取得動作管理器
      if (motionManager?.startRandomMotion) {
        motionManager.startRandomMotion(props.autoMotionGroup); //播放指定群組的動作
      }
    }

    //嘴形同步 & 說話時頭部穩定
    //使用 beforeModelUpdate 事件：在 breath/physics/pose 之後、coreModel.update() 之前觸發
    //這樣才能正確覆蓋 breath 系統設定的頭部搖晃參數
    let headLockWeight = 0; //頭部鎖定權重：0=自由搖擺 1=完全鎖定
    model.internalModel.on('beforeModelUpdate', () => {
      const coreModel = model.internalModel.coreModel;

      //嘴型同步
      const targetOpen = Math.min(1, props.audioLevel * 4.0); //放大音量映射到嘴巴張開值
      coreModel.setParameterValueById('ParamMouthOpenY', targetOpen); //設定嘴型參數

      //說話時鎖定頭部，停止後平滑恢復搖擺（眨眼不受影響）
      const isSpeaking = props.audioLevel > 0.01;
      if (isSpeaking) {
        headLockWeight = Math.min(1, headLockWeight + 0.15); //快速鎖定（約 7 幀）
      } else {
        headLockWeight = Math.max(0, headLockWeight - 0.03); //緩慢釋放（約 33 幀）
      }

      if (headLockWeight > 0.001) {
        //將頭部角度與身體擺動平滑歸零，weight 越大鎖定越強
        coreModel.setParameterValueById('ParamAngleX', 0, headLockWeight);
        coreModel.setParameterValueById('ParamAngleY', 0, headLockWeight);
        coreModel.setParameterValueById('ParamAngleZ', 0, headLockWeight);
        coreModel.setParameterValueById('ParamBodyAngleX', 0, headLockWeight);
      }
    });

    loading.value = false;
  } catch (e) {
    console.error('Live2D Load Error:', e);
    loading.value = false;
  }
};

const fitModel = () => {
  if (!model || !container.value) return;
  const cw = container.value.clientWidth; //容器寬度
  const ch = container.value.clientHeight; //容器高度
  const baseW = baseModelSize.value.width || model.width; //模型原始寬度
  const baseH = baseModelSize.value.height || model.height; //模型原始高度

  //模型大小距離設定-京kai
  /*const scale = Math.min(ch / baseH, cw / baseW) * 0.9; //以寬高較小比例縮放，避免縮放超出畫面
  model.scale.set(scale); //套用縮放
  model.anchor.set(0.5, 0.5); //以中心為錨點，方便置中
  model.x = cw / 2; //水平置中
  model.y = ch * 0.6; //垂直位置，數值越大越往下*/

  //模型大小距離設定-Kui
  const scale = Math.min(ch / baseH, cw / baseW) * 4.5; //以寬高較小比例縮放，避免縮放超出畫面
  model.scale.set(scale); //套用縮放
  model.anchor.set(0.5, 0.5); //以中心為錨點，方便置中
  model.x = cw / 2; //水平置中
  model.y = ch * 2.3; //垂直位置，數值越大越往下

  //模型大小距離設定-Lumi
  /*const scale = Math.min(ch / baseH, cw / baseW) * 2; //以寬高較小比例縮放，避免縮放超出畫面
  model.scale.set(scale); //套用縮放
  model.anchor.set(0.5, 0.5); //以中心為錨點，方便置中
  model.x = cw / 2; //水平置中
  model.y = ch * 0.6; //垂直位置，數值越大越往下*/
};

const handleResize = () => { if (model) fitModel(); };

onMounted(() => {
  setTimeout(init, 50);
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  if (app) app.destroy(true, { children: true });
});
</script>

<style scoped>
.ai-live2d-container {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
}
.ai-live2d-loading {
  position: absolute;
  top: 50%; left: 50%; transform: translate(-50%, -50%);
  color: #64748b; font-size: 0.9rem;
}
</style>
