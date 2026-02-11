<template>
  <div ref="container" class="ai-avatar-container">
    <div v-if="loading" class="ai-avatar-loading">Loading Avatar...</div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const props = defineProps({
  audioLevel: {
    type: Number,
    default: 0
  },
  modelUrl: {
    type: String,
    // [STABLE] Ready Player Me avatar
    default: 'https://models.readyplayer.me/64bfa15f0e72c63d7c3934a6.glb'
  }
});

const container = ref(null);
const loading = ref(true);
let scene, camera, renderer, faceMesh;
let animationId;

const initThree = () => {
  if (!container.value) return;

  // Scene
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f5f9);

  // Camera - Adjusted for Ready Player Me (Full Body)
  const width = container.value.clientWidth;
  const height = container.value.clientHeight;
  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  camera.position.set(0, 1.5, 0.6); // Head is around y=1.5
  camera.lookAt(0, 1.55, 0);

  // Renderer
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.value.appendChild(renderer.domElement);

  // Lights
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 2.0);
  dirLight.position.set(3, 10, 10);
  dirLight.castShadow = true;
  scene.add(dirLight);

  // Load Model
  const loader = new GLTFLoader();
  loader.load(props.modelUrl, (gltf) => {
    const model = gltf.scene;
    scene.add(model);

    // Ready Player Me logic
    faceMesh = null;
    model.traverse((child) => {
      if (child.isMesh && child.morphTargetDictionary) {
        if (child.name.includes('Head') || !faceMesh) {
          faceMesh = child;
        }
      }
    });
    
    loading.value = false;
    animate();
  }, undefined, (error) => {
    console.error('Error loading avatar:', error);
    loading.value = false;
  });
};

const animate = () => {
  animationId = requestAnimationFrame(animate);

  if (faceMesh && faceMesh.morphTargetDictionary) {
    const dict = faceMesh.morphTargetDictionary;
    const time = Date.now() * 0.001;

    // 1. Smile Logic
    const smileL = dict['mouthSmile_L'] ?? dict['mouthSmileLeft'];
    const smileR = dict['mouthSmile_R'] ?? dict['mouthSmileRight'];
    const isSilent = props.audioLevel < 0.01;
    const smileWave = Math.sin(time * 0.5); 
    const targetSmile = (isSilent && smileWave > 0) ? 0.3 : 0; 
    if (smileL !== undefined) faceMesh.morphTargetInfluences[smileL] += (targetSmile - faceMesh.morphTargetInfluences[smileL]) * 0.05;
    if (smileR !== undefined) faceMesh.morphTargetInfluences[smileR] += (targetSmile - faceMesh.morphTargetInfluences[smileR]) * 0.05;

    // 2. Blinking Logic
    const blinkTrigger = Math.sin(time * 2); 
    if (blinkTrigger > 0.98) {
        const blinkL = dict['eyeBlink_L'] ?? dict['eyeBlinkLeft'];
        const blinkR = dict['eyeBlink_R'] ?? dict['eyeBlinkRight'];
        if (blinkL !== undefined) faceMesh.morphTargetInfluences[blinkL] = 1;
        if (blinkR !== undefined) faceMesh.morphTargetInfluences[blinkR] = 1;
    } else {
        const blinkL = dict['eyeBlink_L'] ?? dict['eyeBlinkLeft'];
        const blinkR = dict['eyeBlink_R'] ?? dict['eyeBlinkRight'];
        if (blinkL !== undefined) faceMesh.morphTargetInfluences[blinkL] *= 0.8;
        if (blinkR !== undefined) faceMesh.morphTargetInfluences[blinkR] *= 0.8;
    }

    // 3. Lip Sync
    const mouthIdx = dict['mouthOpen'];
    if (mouthIdx !== undefined) {
      const current = faceMesh.morphTargetInfluences[mouthIdx];
      const target = Math.min(1, props.audioLevel * 4.0); 
      faceMesh.morphTargetInfluences[mouthIdx] += (target - current) * 0.5; 
    }
  }

  renderer.render(scene, camera);
};

const handleResize = () => {
  if (!container.value || !camera || !renderer) return;
  const width = container.value.clientWidth;
  const height = container.value.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
};

onMounted(() => {
  initThree();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  cancelAnimationFrame(animationId);
  if (renderer) {
    renderer.dispose();
  }
});
</script>

<style scoped>
.ai-avatar-container {
  width: 100%;
  height: 100%;
  overflow: hidden;
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
}
.ai-avatar-loading {
  position: absolute;
  color: #64748b;
  font-size: 0.9rem;
}
</style>