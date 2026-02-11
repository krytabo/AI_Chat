<!-- packages/ai-chat-vue3/src/AiChatWidget.vue -->
<template>
  <div class="ai-chat-root" id="ai-chat-widget-root">
    <!-- 懸浮按鈕 -->
    <button
      v-if="layout === 'floating'"
      :class="['ai-chat-fab', { 'ai-chat-fab--idle': fabBounce && !isOpen && !isDragging }]"
      :style="fabStyle"
      type="button"
      @pointerdown="onPointerDown"
      @touchstart.prevent
      @touchmove.prevent
    >
      <span class="ai-chat-fab-label">
        <slot name="fab-label">AI</slot>
      </span>
    </button>

    <!-- 主聊天面板 -->
    <section
      v-if="layout === 'fullscreen' || isOpen"
      class="ai-chat-panel"
      :class="{
        'ai-chat-panel--fullscreen': layout === 'fullscreen',
        'ai-chat-panel--listening': isListeningEffect
      }"
      :style="[
        (layout === 'fullscreen' || isMobile ? {} : panelStyle),
        { '--mic-intensity': userMicLevel }
      ]"
    >
      <!--排隊等候畫面-->
      <template v-if="loading">
        <div class="ai-chat-queue-overlay">
          <div class="ai-chat-queue-spinner"></div>
          <div class="ai-chat-queue-position">
            <p>我們正在安排您連線使用</p>
            <p>請勿關閉本畫面，避免重新排隊</p>
            <p>預計等待人數 <span>{{ queuePosition }}</span> 人</p>
          </div>
          <p v-if="queueMessage" class="ai-chat-queue-message">{{ queueMessage }}</p>
        </div>
      </template>

      <!--已經正式進入對話列表-->
      <template v-else>
        <!-- 標題列 -->
        <header class="ai-chat-header">
          <div class="ai-chat-title">
            <slot name="header-title">AI Chat</slot>

            <button
              type="button"
              class="ai-chat-header-action"
              :class="{ 'ai-chat-header-action--active': isVoiceMode }"
              title="語音對話"
              @click="toggleVoiceMode"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"></path><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg>
            </button>
            <button
              v-if="showClearHistory"
              type="button"
              class="ai-chat-header-action"
              title="清空紀錄"
              @click="handleClearHistory"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
            </button>
                      <p class="ai-chat-status">{{ statusLabel }}</p>
                      <div v-if="isConnected" class="ai-chat-timer">
                        {{ formattedSessionTime }}
                      </div>
                      <span class="ai-chat-status-dot" :class="isConnected ? 'ai-chat-status-dot--on' : 'ai-chat-status-dot--off'"></span>
            <button type="button" class="ai-chat-header-close" @pointerdown="onPointerDown" title="關閉對話視窗">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x-icon lucide-x"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
        </header>

        <main class="ai-chat-body">
          <!-- 虛擬頭像覆蓋層 (Voice Mode Overlay) -->
          <div class="ai-chat-voice-overlay">
            <div class="ai-chat-voice-avatar-container">
              <div class="ai-chat-voice-avatar-wrapper">
                <AiLive2DAvatar :audio-level="currentAudioLevel" />
              </div>
              <p class="ai-chat-voice-hint">{{ voiceStatusText }}</p>
            </div>

            <div class="ai-chat-voice-actions">
              <template v-if="!isVoiceCallActive">
                <button class="ai-chat-voice-btn ai-chat-voice-btn--start" @click="startVoiceCall">
                  <span>開始通話</span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-phone-call-icon lucide-phone-call"><path d="M13 2a9 9 0 0 1 9 9"/><path d="M13 6a5 5 0 0 1 5 5"/><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg>
                </button>
              </template>
              <template v-else>
                <button class="ai-chat-voice-btn ai-chat-voice-btn--interrupt" @click="interruptVoiceCall">
                  打斷
                </button>
                <button class="ai-chat-voice-btn ai-chat-voice-btn--stop" @click="stopVoiceCall">
                  掛斷
                </button>
              </template>
            </div>
          </div>

          <!-- 聊天列表區塊 -->
          <div class="chat-list" ref="scrollContainer">
            <div class="ai-chat-list" ref="bodyEl">
              <div
                v-for="message in messages"
                :key="message.id"
                class="ai-chat-item"
                :class="`ai-chat-item--${message.role}`"
              >
                <div class="ai-chat-bubble" :class="bubbleClass(message)">
                  <!-- Loading 狀態氣泡 -->
                  <template v-if="message.type === 'loading'">
                    <div class="ai-chat-bubble-loading">
                      <span v-if="message.content !== '...'" style="margin-right: 6px; font-size: 0.9em;">{{ message.content }}</span>
                      <span class="typing-dot"></span>
                      <span class="typing-dot"></span>
                      <span class="typing-dot"></span>
                    </div>
                  </template>

                  <!-- 文字內容 -->
                  <template v-else-if="message.content">{{ message.content }}</template>

                  <!-- 內嵌音訊播放器 -->
                  <div v-if="message.audio?.length" class="ai-chat-inline-player">
                    <button @click="playMessageAudio(message, true)" class="ai-chat-inline-player-button">
                      <svg v-if="!message.isAudioPlaying" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
                      <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path></svg>
                    </button>
                    <span class="ai-chat-inline-player-duration">{{ formatAudioDuration(message.audioDuration) }}s</span>
                  </div>

                  <!-- 圖片 -->
                  <template v-if="message.type === 'image'">
                    <img
                      :src="message.imageUrl"
                      alt="image"
                      class="ai-chat-image"
                      @click="zoomImage(message.imageUrl)"
                    />
                  </template>
                  <!-- Tool 調用資訊 -->
                  <template v-else-if="message.type === 'tool'">
                    <div class="ai-chat-meta ai-chat-meta--tool">Tool</div>
                    <div class="ai-chat-meta-text">{{ message.toolContent }}</div>
                  </template>

                  <!-- 訊息內嵌快速問答按鈕 (支援分類卡片與傳統按鈕) -->
                  <div v-if="message.quickReplies && message.quickReplies.length" class="ai-chat-bubble-actions">
                    <!-- 模式 A: 分類卡片 (當第一項是物件且有 category 時) -->
                    <div v-if="typeof message.quickReplies[0] === 'object'" class="ai-chat-category-container">
                      <div
                        v-for="(cat, idx) in message.quickReplies"
                        :key="idx"
                        class="ai-chat-category-card"
                      >
                        <div class="ai-chat-category-header">{{ cat.category }}</div>
                        <div class="ai-chat-category-body">
                          <button
                            v-for="q in cat.items"
                            :key="q"
                            type="button"
                            class="ai-chat-category-btn"
                            @click="handleQuickQuestion(q)"
                          >
                            {{ q }}
                          </button>
                        </div>
                      </div>
                    </div>

                    <!-- 模式 B: 傳統平面按鈕 -->
                    <template v-else>
                      <button
                        v-for="q in message.quickReplies"
                        :key="q"
                        type="button"
                        class="ai-chat-bubble-btn"
                        @click="handleQuickQuestion(q)"
                      >
                        {{ q }}
                      </button>
                    </template>
                  </div>
                </div>
              </div>

              <!-- 系統狀態提示 -->
              <div v-if="serverHintText" class="ai-chat-item ai-chat-item--system">
                <div class="ai-chat-system-hint">
                  <p>{{ serverHintText }}</p>
                </div>
              </div>
            </div>
          </div>
        </main>

        <!-- 底部控制列 -->
        <footer class="ai-chat-footer">
          <!-- 快速問題 (Mode 1: 下方顯示) -->
          <div v-if="props.quickQuestionMode === 1" class="ai-chat-quick-questions">
            <button
              v-for="q in flattenedQuickQuestions"
              :key="q"
              type="button"
              class="ai-chat-quick-btn"
              @click="handleQuickQuestion(q)"
            >
              {{ q }}
            </button>
          </div>

          <div class="ai-chat-controls">
            <input
              v-model="inputText"
              type="text"
              placeholder="輸入訊息..."
              class="ai-chat-input"
              @compositionstart="isComposing = true"
              @compositionend="isComposing = false"
              @keydown.enter="sendTextMessage"
            />
            <button type="button" class="ai-chat-send" @click="sendTextMessage">送出</button>

            <label v-if="photo" class="ai-chat-upload">
              圖片
              <input type="file" accept="image/*" class="ai-chat-upload-input" @change="handleImageUpload" />
            </label>

            <div class="ai-chat-audio-controls">
              <!-- 手動錄音按鈕 -->
              <button
                v-if="!isRecording && !recordedUrl"
                type="button"
                class="ai-chat-audio-btn"
                @click="startRecording"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-mic-icon lucide-mic"><path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/></svg>
              </button>
              <label v-if="!isRecording && !recordedUrl && isLocal" class="ai-chat-audio-btn">
                上傳
                <input type="file" accept="audio/*" class="ai-chat-upload-input" @change="handleAudioFileUpload" />
              </label>

              <!-- 錄音中狀態 -->
              <div v-if="isRecording" class="ai-chat-recording">
                <div class="ai-chat-wave">
                  <span class="ai-chat-wave-bar" :style="{ width: waveLevel + '%' }"></span>
                </div>
                <span class="ai-chat-record-time">{{ formattedRecordTime }}</span>
                <button type="button" class="ai-chat-audio-btn ai-chat-audio-btn--stop" @click="stopRecording">
                  停止
                </button>
              </div>

              <!-- 錄音完成預覽 -->
              <div v-if="recordedUrl" class="ai-chat-recorded">
                <audio :src="recordedUrl" controls class="ai-chat-audio-preview" />
                <button type="button" class="ai-chat-audio-btn" @click="resetRecording">重新錄音</button>
                <button type="button" class="ai-chat-audio-btn ai-chat-audio-btn--send" @click="sendRecording">
                  送出
                </button>
                <button v-if="isLocal" type="button" class="ai-chat-audio-btn" @click="testAvatarWithRecording" title="測試 Avatar">
                  測試 Avatar
                </button>
              </div>
            </div>
          </div>
      </footer>

      <!-- 斷線/閒置 覆蓋層 -->
      <div v-if="isSessionExpired || isIdleExpired" class="ai-chat-expired-overlay">
        <p class="ai-chat-expired-text">
          {{ isSessionExpired ? '體驗時間已經到' : '閒置時間過長，已暫時斷線。' }}
        </p>
        <button class="ai-chat-reconnect-btn" @click="handleReconnectClick">
          重新連線
        </button>
      </div>

      <!-- 伺服器爆滿覆蓋層 -->
      <div v-if="isServerBusy" class="ai-chat-expired-overlay">
        <p class="ai-chat-expired-text">目前服務人數爆滿，請稍後再試</p>
        <button class="ai-chat-reconnect-btn" @click="handleReconnectClick">重新連線</button>
      </div>
      </template>
    </section>

    <!-- 圖片燈箱-->
    <div v-if="zoomedImageUrl" class="ai-chat-lightbox" @click="closeZoom">
      <div class="ai-chat-lightbox-content">
        <img :src="zoomedImageUrl" class="ai-chat-lightbox-image" alt="image"/>
      </div>
      <button class="ai-chat-lightbox-close" @click.stop="closeZoom">✕</button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { VoiceAgentClient, AudioProcessor } from "@krystalnaroo/ai-chat-core";
import AiLive2DAvatar from "./AiLive2DAvatar.vue";
import { useChatHistory } from "./composables/useChatHistory.js";

const props = defineProps({
  basePath: { type: String, default: "/ws" }, //WebSocket 連線路徑
  url: { type: String, default: "" }, //完整 WebSocket URL (優先使用)
  host: { type: String, default: "" },  //伺服器 Host (可選)
  port: { type: Number, default: null },   //伺服器 Port (可選)
  openMode: { type: String, default: "panel" }, //開啟模式：'panel' (展開面板) 或 'page' (開新分頁)
  pageUrl: { type: String, default: "/ai-chat" }, //若 openMode 為 'page'，要跳轉的網址
  pageTarget: { type: String, default: "_blank" }, //開新頁的 target 屬性 (e.g. _blank)
  imageBaseUrl: { type: String, default: "https://ezdwg.ezplus.com.tw" }, //圖片資源的基礎 URL
  mergeAgentResponses: { type: Boolean, default: true },//是否合併 AI 的連續回覆 (串流模式)
  maxRecordSeconds: { type: Number, default: 60 },  //最大錄音秒數 (手動模式)
  layout: { type: String, default: "floating" }, //版面配置：'floating' (懸浮球) 或 'fullscreen' (全螢幕)
  fabBounce: { type: Boolean, default: true }, //懸浮按鈕是否啟用上下抖動動畫
  photo: { type: Boolean, default: false },  //是否顯示上傳圖片按鈕
  vadEnergyThreshold: { type: Number, default: 10 },  //VAD 音量門檻 (目前主要由後端控制)
  showClearHistory: { type: Boolean, default: true },  //是否顯示清空歷史紀錄按鈕
  enableHistoryStorage: { type: Boolean, default: true }, //是否啟用 IndexedDB 歷史紀錄儲存
  initialPosition: { type: Object, default: { bottom: 200, right: 1 } }, // 初始位置設定 (e.g. { bottom: 24, right: 24 } 或 { top: 100, left: 0 })
  autoReconnect: { type: Boolean, default: true }, // 是否啟用斷線自動重連 (僅在面板開啟時)
  maxReconnectAttempts: { type: Number, default: 10 }, // 最大重連嘗試次數
  reconnectInterval: { type: Number, default: 3000 }, // 重連間隔 (毫秒)
  sessionTimeout: { type: Number, default: 600 }, // 最大會話時間 (秒，預設10分鐘)
  idleTimeout: { type: Number, default: 60 }, // 最大閒置時間 (秒，預設1分鐘)
  welcomeMessage: { type: String, default: "👋 您好！我是億集科技的 AI 智能管家\n專門為您解答各項服務疑問。您可以透過以下方式與我互動：\n\n⌨️ 文字對話：\n在下方輸入框直接提問。\n\n🎙️ 語音發送：\n點擊麥克風圖示，發送錄製語音。\n\n📞 即時對談：\n點擊「開始通話」，進入真人般的雙向語音互動。\n\n您可以試著問我：「請介紹公司」或點擊下方快選按鈕。請問今天有什麼我可以幫您的嗎？😊" },
  quickQuestions: {
      type: Array,    default: () => [
      {
        category: "公司資訊",
        items: ["請介紹公司", "公司成立時間", "聯絡方式"]
      },
      {
        category: "業務資訊",
        items: ["主要業務內容", "服務建案類型", "iHome 系統介紹"]
      },
      {
        category: "徵才資訊",
        items: ["工作經驗要求", "升遷機會", "員工福利"]
      }
    ]
  },
  quickQuestionMode: { type: Number, default: 2 }, // 0:不顯示, 1:顯示下方(Default), 2:顯示對話中
  });
const client = new VoiceAgentClient({  basePath: props.basePath,
  url: props.url || undefined,
  host: props.host || undefined,
  port: props.port ?? undefined
});
const isLocal = import.meta.env.MODE === "development";
const audioProcessor = new AudioProcessor();
const { saveMessage, loadMessages, clearHistory } = useChatHistory();

const loading = ref(true);
const inputText = ref(""); //輸入框文字
const messages = ref([]); //對話訊息列表
const uiState = ref("IDLE"); //連線狀態：IDLE, CONNECTED, DISCONNECTED, LISTENING...
const isOpen = ref(false); //面板是否展開
const isMobile = ref(false); //是否為手機版
const serverHintText = ref(""); //來自 Server 的系統提示文字
let idSeed = 0; //訊息 ID 種子
const isComposing = ref(false); //是否正在輸入法組字中
const flattenedQuickQuestions = computed(() => {
  if (!props.quickQuestions || props.quickQuestions.length === 0) return [];
  // 如果是物件陣列 (分類模式)，則攤平 items
  if (typeof props.quickQuestions[0] === 'object') {
    return props.quickQuestions.flatMap(cat => cat.items || []);
  }
  // 否則直接回傳 (純字串模式)
  return props.quickQuestions;
});

/** 視窗拖曳與定位相關狀態 **/
const viewport = ref({ width: 0, height: 0 });
const position = ref({ x: 0, y: 0 });
const dragStart = ref({ x: 0, y: 0 });
const startPos = ref({ x: 0, y: 0 });
const isDragging = ref(false);
const moved = ref(false);
const snappedEdge = ref("right");
const isFirstLayout = ref(true);

/** 手動錄音狀態 (Manual Mode)相關狀態 **/
const isRecording = ref(false);
const recordTime = ref(0);
const waveLevel = ref(10);
const recordedUrl = ref("");
const recordedPcm = ref(null);
const objectUrls = new Set();
let recordAudioContext = null;
let recordStream = null;
let recordProcessor = null;
let recordChunks = [];
let recordTimer = null;

/** 即時語音通話狀態 (VAD Call)相關狀態 **/
const isVoiceMode = ref(false); //是否切換到語音/Avatar模式介面
const isVoiceCallActive = ref(false); //是否真的建立 VAD 連線中
const currentAudioLevel = ref(0); //播放音量 (用於驅動 Avatar 嘴型)
const userMicLevel = ref(0); //麥克風音量 (用於驅動 UI 邊框)
let volumeInterval = null;
let callStream = null;
let callProcessor = null;
let callAudioContext = null;

/** 訊息與音訊佇列管理相關狀態 **/
let activeLlmMessageId = null; //當前正在串流的 LLM 文字訊息 ID
let pendingUserMessageId = null; //等待語音辨識結果的 Loading 氣泡 ID
let pendingAudioBuffers = []; //尚未分配給任何訊息的音訊緩衝區
let messageAudioQueue = []; //(非合併模式) 等待音訊的訊息 ID 佇列
let streamingMessageId = null; //(合併模式) 當前正在接收音訊的訊息 ID
let isEnginePlaying = false; //AudioProcessor 是否正在播放中
let isAgentSpeaking = false; //後端 AI 是否正在說話 (或尚未發送 text_response_end)
let lastSentText = ""; //上一次發送的文字 (用於去重)
let lastSentTime = 0; //上一次發送的時間 (用於去重)
let reconnectCount = 0; // 當前已嘗試重連次數
let hasConnectedBefore = false; // 是否已經連線過（用於區分首次連線與手動重開）
let reconnectTimer = null; // 重連計時器

// Session & Idle Management
const sessionTimeRemaining = ref(0);
const isSessionExpired = ref(false);
const isIdleExpired = ref(false);
const isQueuing = ref(false);       // 是否正在排隊中
const queuePosition = ref(0);       // 排隊位置
const queueMessage = ref('');       // 排隊訊息
const isServerBusy = ref(false);    // 伺服器爆滿 (close code 1013)
let sessionInterval = null;
let idleTimer = null;

/** VAD視覺特效相關狀態 **/
const isListeningEffect = ref(false); //是否顯示彩虹邊框動畫
const zoomedImageUrl = ref(null); //圖片燈箱 URL
const scrollContainer = ref(null);
const bodyEl = ref(null);

const statusLabel = computed(() => {
  const currentlyPlaying = messages.value.some(m => m.isAudioPlaying);
  if (currentlyPlaying) return "播放中";
  if (uiState.value === "CONNECTED") return "已連線";
  if (uiState.value === "LISTENING") return "聆聽中";
  if (uiState.value === "THINKING") return "思考中";
  if (uiState.value === "AWAKE") return "喚醒";
  if (uiState.value === "DISCONNECTED") return "未連線";
  return "待機";
});
const isConnected = computed(() => uiState.value !== "DISCONNECTED" && uiState.value !== "IDLE");
const formattedSessionTime = computed(() => {
  if (sessionTimeRemaining.value <= 0) return "00:00";
  const m = Math.floor(sessionTimeRemaining.value / 60).toString().padStart(2, "0");
  const s = (sessionTimeRemaining.value % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
});
const formattedRecordTime = computed(() => {
  const minutes = Math.floor(recordTime.value / 60).toString().padStart(2, "0");
  const seconds = (recordTime.value % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
});
const voiceStatusText = computed(() => {
  if (!isVoiceCallActive.value) return '準備開始通話';
  const aiSpeaking = messages.value.some(m => m.isAudioPlaying);
  if (aiSpeaking) return 'AI 正在說話...';
  return '正在聆聽您的聲音...';
});
const fabStyle = computed(() => ({ left: `${position.value.x}px`, top: `${position.value.y}px` }));
const panelStyle = computed(() => {
  const { width, height } = viewport.value;
  let left, top;
  if (snappedEdge.value === "left") {
    left = position.value.x + buttonSize + gap;
    top = clamp(position.value.y - panelSize.height / 2 + buttonSize / 2, 16, height - panelSize.height - 16);
  } else if (snappedEdge.value === "right") {
    left = position.value.x - panelSize.width - gap;
    top = clamp(position.value.y - panelSize.height / 2 + buttonSize / 2, 16, height - panelSize.height - 16);
  } else if (snappedEdge.value === "top") {
    top = position.value.y + buttonSize + gap;
    left = clamp(position.value.x - panelSize.width / 2 + buttonSize / 2, 16, width - panelSize.width - 16);
  } else {
    top = position.value.y - panelSize.height - gap;
    left = clamp(position.value.x - panelSize.width / 2 + buttonSize / 2, 16, width - panelSize.width - 16);
  }
  return { left: `${left}px`, top: `${top}px` };
});
const buttonSize = 56;
const panelSize = { width: 660, height: 600 };
const gap = 12;


/**
 * 啟動或更新「正在聆聽」的 UI 狀態
 * @param {boolean} isInterruption - 是否為打斷 (插話) 狀態
 * - True: 顯示 "偵測到外部語音干擾..." (強制更新)
 * - False: 顯示 "..." (一般等待，若原本就是打斷狀態則不降級)
 */
const activateListeningUI = (isInterruption = false) => {
  isListeningEffect.value = true;
  const interruptionText = "偵測到外部語音干擾，正在接收中...";

  //決定要顯示的文字內容
  let content = "...";
  if (isInterruption) {
    content = interruptionText;
  } else {
    //如果不是強制打斷，檢查當前是否已經是打斷狀態
    //若是，則保持打斷文字，不要降級成 "..."
    if (pendingUserMessageId) {
      const existingMsg = findMessage(pendingUserMessageId);
      if (existingMsg && existingMsg.content === interruptionText) {
        content = interruptionText;
      }
    }
  }

  //創建或更新 Loading 訊息氣泡
  if (!pendingUserMessageId) {
    pendingUserMessageId = pushMessage({ role: 'user', type: 'loading', content });
  } else {
    const message = findMessage(pendingUserMessageId);
    if (message) {
      message.content = content;
    }
  }
}; //啟動或更新「正在聆聽」的 UI 狀態

const scrollToBottom = async () => {
  await nextTick();
  const el = isMobile.value && scrollContainer.value ? scrollContainer.value : bodyEl.value;
  if (!el) return;
  const scroll = () => { el.scrollTop = el.scrollHeight; };
  requestAnimationFrame(scroll);
  setTimeout(scroll, 100);
}; //捲動聊天視窗到底部
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const formatAudioDuration = (seconds) => Math.round(seconds * 10) / 10;
const bubbleClass = (message) => message.type === "tool" ? "ai-chat-bubble--tool" : `ai-chat-bubble--${message.role}`;
const findMessage = (messageId) => messages.value.find((message) => message.id === messageId);
const zoomImage = (url) => { zoomedImageUrl.value = url; };
const closeZoom = () => { zoomedImageUrl.value = null; };

const updateViewport = () => {
  viewport.value = { width: window.innerWidth, height: window.innerHeight };
  isMobile.value = viewport.value.width <= 768;
  //確保按鈕在畫面內
  position.value = {
    x: clamp(position.value.x, 0, viewport.value.width - buttonSize),
    y: clamp(position.value.y, 0, viewport.value.height - buttonSize)
  };
  //若未拖曳，則吸附邊緣
  if (!isDragging.value) {
    if (snappedEdge.value === "left") position.value.x = 0;
    else if (snappedEdge.value === "right") position.value.x = viewport.value.width - buttonSize;
    else if (snappedEdge.value === "top") position.value.y = 0;
    else if (snappedEdge.value === "bottom") position.value.y = viewport.value.height - buttonSize;
  }
}; //更新視窗大小資訊與 RWD 狀態
const handleQuickQuestion = (text) => {
  inputText.value = text;
  sendTextMessage();
}; //處理快速問題點擊
const handleClearHistory = async () => {
  if (props.enableHistoryStorage) {
    await clearHistory();
  }
  messages.value = [];
}; //清空歷史紀錄 (IndexedDB + State)
const toggleVoiceMode = () => {
  isVoiceMode.value = !isVoiceMode.value;
  if (!isVoiceMode.value && isVoiceCallActive.value) stopVoiceCall();
  else if (isVoiceMode.value) startVoiceCall();
}; //切換語音模式/介面
const startVolumeTracking = () => {
  if (volumeInterval) clearInterval(volumeInterval);
  volumeInterval = setInterval(() => {
    if (messages.value.some(m => m.isAudioPlaying) || isVoiceMode.value) {
      // 安全檢查：避免舊版 core 缺少 getVolume 方法導致崩潰
      if (typeof audioProcessor.getVolume === 'function') {
        currentAudioLevel.value = audioProcessor.getVolume();
      } else {
        currentAudioLevel.value = 0;
      }
    } else {
      currentAudioLevel.value = 0;
    }
  }, 50);
}; //監控音量以驅動嘴型動畫 (Lipsync)
const stopVolumeTracking = () => {
  if (volumeInterval) clearInterval(volumeInterval);
  currentAudioLevel.value = 0;
};

/** 模式一：即時語音通話相關 **/
const startVoiceCall = async () => {
  if (isVoiceCallActive.value) return;
  resetIdleTimer(); // 重置閒置計時

  //重置狀態
  isVoiceMode.value = true;
  isAgentSpeaking = false;
  isEnginePlaying = false;
  messageAudioQueue = [];
  pendingAudioBuffers = [];
  streamingMessageId = null;
  pendingUserMessageId = null;

  //1. 初始化 AudioContext (必須在使用者互動後)
  if (!callAudioContext) {
    callAudioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (callAudioContext.state === 'suspended') {
    await callAudioContext.resume();
  }

  //2. 發送 VAD 開始訊號
  client.sendJSON({ type: "start_vad" }, false);
  isVoiceCallActive.value = true;
  activateListeningUI(false); //初始並非打斷

  //3. 取得麥克風並開始處理
  try {
    callStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = callAudioContext.createMediaStreamSource(callStream);
    callProcessor = callAudioContext.createScriptProcessor(4096, 1, 1);

    source.connect(callProcessor);
    callProcessor.connect(callAudioContext.destination);

    callProcessor.onaudioprocess = (event) => {
        if (!isVoiceCallActive.value) return;

        const input = event.inputBuffer.getChannelData(0);

        //計算音量 RMS 供視覺回饋用
        let sum = 0;
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
        const rms = Math.sqrt(sum / input.length);
        userMicLevel.value = Math.min(1, rms * 5); //放大並限制在 0-1

        //降採樣並傳送 (不需前端 VAD，直接串流)
        const downsampled = downsampleBuffer(input, callAudioContext.sampleRate, 16000);
        const pcm = floatTo16BitPCM(downsampled);
        client.sendAudio(pcm.buffer);
    };

  } catch (error) {
    console.error("Failed to start voice call:", error);
    stopVoiceCall();
  }
}; //開始語音通話 (VAD 模式)
const stopVoiceCall = () => {
  if (!isVoiceCallActive.value) return;
  isVoiceCallActive.value = false;
  isVoiceMode.value = false;
  isListeningEffect.value = false;
  userMicLevel.value = 0;

  if (pendingUserMessageId) {
    messages.value = messages.value.filter(m => m.id !== pendingUserMessageId);
    pendingUserMessageId = null;
  }

  //停止麥克風處理
  if (callProcessor) {
    callProcessor.disconnect();
    callProcessor.onaudioprocess = null;
    callProcessor = null;
  }
  if (callStream) {
    callStream.getTracks().forEach(track => track.stop());
    callStream = null;
  }

  //發送結束訊號
  client.sendJSON({ type: "stop_vad" }, false);
}; //停止語音通話
const interruptVoiceCall = () => {
  if (!isVoiceCallActive.value) return;
  stopAllPlayback();
  client.sendJSON({ type: "user_interrupt" }, false);

  //手動打斷視為插話
  activateListeningUI(true);
  streamingMessageId = null;
}; //手動打斷
const handleVadTurnStart = () => {
  console.log("Backend VAD: Turn Start");

  //檢查是否為「插話」：如果 AI 正在說話或正在播放
  const isInterrupting = isAgentSpeaking || messages.value.some(m => m.isAudioPlaying);

  //立即停止音訊
  stopAllPlayback();

  //根據是否插話，顯示不同的提示文字
  activateListeningUI(isInterrupting);

  //重置串流狀態，準備接收新的使用者語音
  streamingMessageId = null;
  messageAudioQueue = [];
  pendingAudioBuffers = [];
}; //WebSocket事件: VAD偵測到使用者開始說話 (Turn Start)
const handleAgentResumed = () => {
  console.log("Agent Resumed: False alarm");

  //停止彩虹邊框動畫
  isListeningEffect.value = false;

  //移除「偵測到外部語音干擾...」的氣泡，因為是誤觸
  if (pendingUserMessageId) {
    messages.value = messages.value.filter(m => m.id !== pendingUserMessageId);
    pendingUserMessageId = null;
  }

  //保持 isAgentSpeaking = true，因為 AI 即將重播被切斷的內容

  //讓最後一則 AI 訊息準備好接收重播的音訊
  //這解決了如果後端沒有發送新的 text_response，音訊會卡在 pendingAudioBuffers 的問題
  const lastAi = [...messages.value].reverse().find(m => m.role === 'ai');
  if (lastAi) {
    //將其設為當前串流目標
    streamingMessageId = lastAi.id;

    //重置播放狀態，允許自動播放
    lastAi.hasAutoplayed = false;
    lastAi.isAudioPlaying = false;
    lastAi.userInterrupted = false;

    //清空舊音訊緩衝，避免「舊斷片 + 新重播」重複播放
    //假設後端會重傳整句音訊
    lastAi.audio = [];
    lastAi.audioDuration = 0;
    lastAi.playedAudioIndex = 0;

    //如果已經啟用了歷史紀錄，這裡需要更新 IndexedDB 嗎？
    //暫時不需要，等到新的音訊進來 attachAudioToMessage 會觸發 saveMessage
  }
}; //WebSocket 事件: Agent 恢復 (誤觸打斷後的恢復)

/** 模式二：訊息處理邏輯相關 **/
const pushMessage = (messageData) => {
  const id = `${Date.now()}-${idSeed++}`;
  const baseMessage = {
    id,
    role: "system",
    type: "text",
    content: "",
    audio: [],
    audioDuration: 0,
    isAudioPlaying: false,
    playedAudioIndex: 0,
    hasAutoplayed: false,
    userInterrupted: false,
    timestamp: Date.now(),
  };
  messages.value.push({ ...baseMessage, ...messageData });

  //Loading 狀態暫不存入歷史紀錄，避免下次載入看到 Loading
  if (messageData.type !== 'loading' && props.enableHistoryStorage) {
    saveMessage({ ...baseMessage, ...messageData });
  }

  scrollToBottom();
  return id;
}; //將訊息加入列表並儲存
const sendTextMessage = (event) => {
  if (isComposing.value) return;
  if (event instanceof KeyboardEvent) event.preventDefault();

  resetIdleTimer(); // 重置閒置計時

  const text = inputText.value.trim();
  if (!text) return;

  lastSentText = text;
  lastSentTime = Date.now();

  //發送文字時，停止之前的播放
  stopAllPlayback();
  streamingMessageId = null;
  messageAudioQueue = [];
  pendingAudioBuffers = [];

  client.sendText(text);
  pushMessage({ role: 'user', type: 'text', content: text });
  inputText.value = "";
}; //發送文字訊息

/** 音訊播放邏輯相關 **/
const stopAllPlayback = () => {
  const wasPlaying = isEnginePlaying ||
                     isAgentSpeaking || //注意：這裡不一定代表正在發聲，而是代表回合未結束
                     messageAudioQueue.length > 0 ||
                     pendingAudioBuffers.length > 0 ||
                     messages.value.some(m => m.isAudioPlaying);

  audioProcessor.stop();
  isEnginePlaying = false;
  //注意：這裡不將 isAgentSpeaking 設為 false，因為打斷後 AI 可能會恢復
  //isAgentSpeaking 僅在 text_response_end 或 明確停止時重置

  messages.value.forEach(m => {
    m.isAudioPlaying = false;
  });

  return wasPlaying;
}; //停止所有音訊播放 (含 AudioContext 與 狀態)
const playMessageAudio = async (message, forceRestart = false) => {
  if (!message || !message.audio || message.audio.length === 0) return;

  //若正在播放同一則，則暫停
  if (message.isAudioPlaying) {
    audioProcessor.stop();
    isEnginePlaying = false;
    message.isAudioPlaying = false;
    message.userInterrupted = true;
    return;
  }

  //停止其他訊息的播放
  messages.value.forEach(m => { if (m.id !== message.id) m.isAudioPlaying = false; });
  audioProcessor.stop();
  isEnginePlaying = false;

  message.userInterrupted = false;
  message.isAudioPlaying = true;

  //決定從哪裡開始播
  if (forceRestart) {
    message.playedAudioIndex = 0;
  } else if (message.playedAudioIndex >= message.audio.length) {
    message.playedAudioIndex = 0;
  }

  await processPlayQueue(message);
}; //播放特定訊息的音訊
const processPlayQueue = async (message) => {
  if (!message.isAudioPlaying) return;
  if (isEnginePlaying) return;

  if (message.playedAudioIndex >= message.audio.length) {
    return;
  }

  isEnginePlaying = true;

  const chunksToPlay = message.audio.slice(message.playedAudioIndex);
  const count = chunksToPlay.length;

  if (count === 0) {
    isEnginePlaying = false;
    return;
  }

  if (!audioProcessor.isReady()) {
    try { await audioProcessor.resume(); } catch (e) {
      console.error("Failed to resume audio context", e);
      isEnginePlaying = false;
      return;
    }
  }

  message.playedAudioIndex += count;

  audioProcessor.play(chunksToPlay, () => {
    isEnginePlaying = false;
    if (!message.isAudioPlaying) return;

    //檢查是否有新加入的 chunk (串流中)
    if (message.playedAudioIndex < message.audio.length) {
      processPlayQueue(message);
    } else {
      message.isAudioPlaying = false;
    }
  });
}; //處理訊息內部的音訊佇列 (遞迴播放)
const attachAudioToMessage = async (messageId, buffer) => {
  const message = findMessage(messageId);
  if (!message) return;

  message.audio.push(buffer);
  const duration = await audioProcessor.getAudioDuration(buffer);
  message.audioDuration += duration;

  if (props.enableHistoryStorage) {
    saveMessage(message); //儲存更新後的音訊資料
  }

  //自動播放邏輯
  if (message.isAudioPlaying && !isEnginePlaying) {
    processPlayQueue(message);
  } else if (!message.isAudioPlaying && !message.userInterrupted && !isEnginePlaying) {
    message.hasAutoplayed = true;
    playMessageAudio(message, false);
  }
}; //將接收到的音訊 Buffer 附加到訊息上

/** WebSocket 資料處理相關 **/
const handleAudio = (buffer) => {
  isAgentSpeaking = true; //收到音訊代表 AI 正在輸出
  resetIdleTimer(); // 重置閒置計時 (持續收到音訊封包代表 AI 仍在回應)

  if (props.mergeAgentResponses) {
    if (streamingMessageId) {
      attachAudioToMessage(streamingMessageId, buffer);
    } else {
      //若尚未建立訊息框，先緩存，等待第一個文字包建立訊息
      const lastAi = [...messages.value].reverse().find(m => m.role === 'ai');
      if (lastAi && !lastAi.hasAutoplayed) attachAudioToMessage(lastAi.id, buffer); //嘗試附加到上一則 (若還在活躍中)
      else pendingAudioBuffers.push(buffer);
    }
    return;
  }

  //非合併模式：依序分配給佇列中的訊息 ID
  if (messageAudioQueue.length > 0) {
    const targetId = messageAudioQueue.shift();
    attachAudioToMessage(targetId, buffer);
  }
  else {
    pendingAudioBuffers.push(buffer);
  }
}; //收到音訊二進位資料
const handleTextResponseEnd = () => {
  isAgentSpeaking = false;
  resetIdleTimer(); // AI 回合結束，正式開始閒置倒數
  console.log("Turn Ended.");
}; //收到文字回應結束訊號，代表本次回合結束，之後的使用者發話不算插話
const handleText = (payload) => {
  resetIdleTimer(); // 重置閒置計時 (收到使用者語音辨識)
  const content = typeof payload === 'string' ? payload : payload?.text;
  serverHintText.value = "";

  if (content) {
    //簡單去重：若跟剛送出的文字一樣且在短時間內，忽略之
    if (content === lastSentText && Date.now() - lastSentTime < 5000) {
        if (pendingUserMessageId) {
            messages.value = messages.value.filter(m => m.id !== pendingUserMessageId);
            pendingUserMessageId = null;
        }
        return;
    }

    //將 Loading 氣泡轉換為正式文字
    if (pendingUserMessageId) {
      const msg = findMessage(pendingUserMessageId);
      if (msg) {
        msg.type = 'text';
        msg.content = content;
        if (props.enableHistoryStorage) {
          saveMessage(msg);
        }
      }
      pendingUserMessageId = null;
    } else {
      pushMessage({ role: 'user', type: 'text', content: content });
    }

    streamingMessageId = null;
    messageAudioQueue = [];
    pendingAudioBuffers = [];

    //收到最終文字，停止聆聽特效
    isListeningEffect.value = false;
  }
}; //收到使用者語音辨識結果 (Final Text)
const handleStateUpdate = (payload) => {
  if (payload?.state) {
    uiState.value = payload.state;

    //當後端進入聆聽狀態時，啟動 UI 特效
    if ((payload.state === "LISTENING" || payload.state === "AWAKE") && isVoiceCallActive.value) {
        //這裡我們不呼叫 stopAllPlayback，因為 VAD Turn Start 已經做過了
        //我們只需要確保 UI 正確顯示
        //若先前已經判定為插話 (isInterrupting)，這裡不應覆蓋其狀態

        //傳入 false 表示 "如果不是插話，就顯示一般 ..."
        //activateListeningUI 內部有邏輯保護插話文字不被覆蓋
        activateListeningUI(false);

        streamingMessageId = null;
        messageAudioQueue = [];
        pendingAudioBuffers = [];
    }

    if (payload.state === "LISTENING") {
      streamingMessageId = null;
      if (props.mergeAgentResponses) pendingAudioBuffers = [];
    }
  }
}; //收到系統狀態更新 (Listening, Thinking...)
const handleAgentResponse = (payload) => {
  resetIdleTimer(); // 重置閒置計時 (收到 AI 回覆)
  //過濾系統校準訊息
  const hintTexts = [
    "正在檢測環境噪音",
    "請保持安靜",
    "環境校準完成，您可以開始說話了"
  ];
  if (payload?.content && hintTexts.some(text => payload.content.includes(text))) {
    serverHintText.value = payload.content;
    isAgentSpeaking = !payload.content.includes("環境校準完成");
    return;
  } else {
    serverHintText.value = "";
  }

  //正式回應開始
  isAgentSpeaking = true;
  isListeningEffect.value = false; //AI 開始回話，停止聆聽特效

  //移除使用者的 Loading 氣泡 (若還在)
  if (pendingUserMessageId) {
    messages.value = messages.value.filter(m => m.id !== pendingUserMessageId);
    pendingUserMessageId = null;
  }

  //處理多媒體附件
  if (Array.isArray(payload?.artifacts)) {
    payload.artifacts.forEach((artifact) => {
      let url = null;
      if (typeof artifact === 'string') url = artifact;
      else if (artifact && typeof artifact === 'object') {
        if (artifact.type === 'image') url = artifact.url || artifact.data;
        else if (artifact.url && /\.(jpeg|jpg|gif|png|webp)$/i.test(artifact.url)) url = artifact.url;
      }
      if (url) pushMessage({ role: "ai", type: "image", imageUrl: normalizeImageUrl(url) });
    });
  }

  if (!payload?.content) return;

  //串流文字處理
  if (props.mergeAgentResponses) {
    if (!streamingMessageId) {
      streamingMessageId = pushMessage({ role: "ai", type: "text", content: payload.content });
      //若有先到的音訊包，現在附加進去
      if (pendingAudioBuffers.length > 0) {
        pendingAudioBuffers.forEach(buf => attachAudioToMessage(streamingMessageId, buf));
        pendingAudioBuffers = [];
      }
    } else {
      const message = findMessage(streamingMessageId);
      if (message) {
          //簡單去重：若後端重發了某些片段 (打斷恢復時可能發生)
          if (!message.content.endsWith(payload.content)) {
             message.content += payload.content;
             if (props.enableHistoryStorage) {
               saveMessage(message);
             }
             scrollToBottom();
          }
      }
    }
  } else {
    //非合併模式：每句一個氣泡
    const messageId = pushMessage({ role: "ai", type: "text", content: payload.content });
    messageAudioQueue.push(messageId);
    if (pendingAudioBuffers.length > 0) {
      pendingAudioBuffers.forEach(buf => attachAudioToMessage(messageId, buf));
      pendingAudioBuffers = [];
    }
  }
}; //收到 Agent 的文字回覆 (完整或串流片段)
const handleLlmDelta = (payload) => {
  isAgentSpeaking = true;
  const chunk = payload?.content;
  if (!chunk) return;
  isListeningEffect.value = false;

  if (!activeLlmMessageId) {
    activeLlmMessageId = pushMessage({ role: "ai", type: "text", content: chunk });
  } else {
    const target = findMessage(activeLlmMessageId);
    if (target) {
        target.content += chunk;
        if (props.enableHistoryStorage) {
          saveMessage(target);
        }
        scrollToBottom();
    }
  }
}; //收到 LLM 原始 Delta (打字機效果)
const handleTtsStop = () => stopAllPlayback();
const handleQueueUpdate = (payload) => {
  isQueuing.value = true;
  loading.value = true;
  queuePosition.value = payload.position ?? 0;
  queueMessage.value = payload.message ?? '';
  stopSessionTimers(); // 排隊中不計時
};
const handleSessionCreated = (payload) => {
  isQueuing.value = false;
  loading.value = false;
  // 排隊完成，執行正常的連線初始化
  startSessionTimers();
  //歡迎訊息已在 onMounted 中推送，此處不重複發送
};
const handleDisconnected = (event) => {
  uiState.value = "DISCONNECTED";
  isVoiceCallActive.value = false;
  isListeningEffect.value = false;
  isQueuing.value = false;
  loading.value = false;
  stopSessionTimers(); // 清除計時器

  // Close Code 1013: 伺服器爆滿，停止自動重連
  if (event?.code === 1013) {
    isServerBusy.value = true;
    return;
  }

  // 自動重連機制：僅在面板開啟、啟用重連、且「非」主動斷線(過期)時觸發
  if (!isSessionExpired.value && !isIdleExpired.value && props.autoReconnect && isOpen.value && reconnectCount < props.maxReconnectAttempts) {
    console.log(`Connection lost. Attempting reconnect (${reconnectCount + 1}/${props.maxReconnectAttempts})...`);

    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      reconnectCount++;
      client.connect();
    }, props.reconnectInterval);
  }
};
const handleConnected = () => {
  // 檢查是否為斷線重連
  const isReconnect = uiState.value === "DISCONNECTED" || reconnectCount > 0;

  if (uiState.value === "IDLE" || uiState.value === "DISCONNECTED") {
    uiState.value = "CONNECTED";
  }

  // 重置過期狀態
  isSessionExpired.value = false;
  isIdleExpired.value = false;
  startSessionTimers(); // 開始倒數與閒置偵測

  //手動重開面板時發送歡迎訊息（排除首次連線與自動重連）
  //首次連線：歡迎訊息已在 onMounted 中推送
  //自動重連：對話還在，不需要再推送
  const isAutoReconnect = reconnectCount > 0;
  if (hasConnectedBefore && !isAutoReconnect && props.welcomeMessage) {
    pushMessage({
      role: 'ai',
      type: 'text',
      content: props.welcomeMessage,
      quickReplies: props.quickQuestionMode === 2 ? props.quickQuestions : []
    });
  }
  hasConnectedBefore = true;

  // 連線成功，重置重連計數
  reconnectCount = 0;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
};

/** Session & Idle Logic **/
const startSessionTimers = () => {
  stopSessionTimers();

  // 1. Session Countdown (10 mins)
  sessionTimeRemaining.value = props.sessionTimeout;
  sessionInterval = setInterval(() => {
    sessionTimeRemaining.value--;
    if (sessionTimeRemaining.value <= 0) {
      handleSessionExpired();
    }
  }, 1000);

  // 2. Idle Timer (1 min)
  resetIdleTimer();
};
const stopSessionTimers = () => {
  if (sessionInterval) clearInterval(sessionInterval);
  if (idleTimer) clearTimeout(idleTimer);
  sessionInterval = null;
  idleTimer = null;
};
const resetIdleTimer = () => {
  if (idleTimer) clearTimeout(idleTimer);
  if (isSessionExpired.value) return; // 若已過期就不再計時

  idleTimer = setTimeout(() => {
    handleIdleExpired();
  }, props.idleTimeout * 1000);
};
const handleSessionExpired = () => {
  isSessionExpired.value = true;
  stopSessionTimers();
  gracefulDisconnect();
};
const handleIdleExpired = () => {
  isIdleExpired.value = true;
  stopSessionTimers();
  gracefulDisconnect();
};
const gracefulDisconnect = () => {
  // 斷線，但不強制停止正在播放的音訊 (讓使用者聽完最後一句)
  // 注意：client.disconnect() 本身不會呼叫 audioProcessor.stop()，除非我們在 handleDisconnected 裡做了
  // 我們在 handleDisconnected 裡確實沒有呼叫 stopAllPlayback()，所以音訊應該會繼續播
  client.disconnect();
};
const handleReconnectClick = () => {
  isSessionExpired.value = false;
  isIdleExpired.value = false;
  isServerBusy.value = false;
  client.connect();
};

/** 音訊處理相關 **/
const downsampleBuffer = (buffer, inputRate, outRate) => {
  if (inputRate === outRate) return buffer;
  const ratio = inputRate / outRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offset = 0, newOffset = 0;
  while(newOffset < newLength) {
    const nextOffset = Math.round((newOffset + 1) * ratio);
    let R = 0, C = 0;
    for(let i = offset; i < nextOffset && i < buffer.length; i++) { R += buffer[i]; C++; }
    result[newOffset] = R / C;
    newOffset++; offset = nextOffset;
  }
  return result;
}; //降採樣 PCM 資料
const floatTo16BitPCM = (input) => {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return output;
}; //Float32 轉 Int16 PCM
const buildWavBlob = (pcm, sampleRate) => {
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const write = (offset, str) => { for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i)); };
  write(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); write(8, 'WAVE');
  write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((sample, i) => view.setInt16(44 + i * 2, sample, true));
  return new Blob([view], { type: 'audio/wav' });
}; //建立 WAV Blob
const arrayBufferToBase64 = (buffer) => {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) { binary += String.fromCharCode(bytes[i]); }
  return window.btoa(binary);
};

/** 模式三：手動錄音函式 (Manual Record)相關 **/
const startRecording = async () => {
  if (isRecording.value) return;
  resetIdleTimer(); // 重置閒置計時
  resetRecording();
  if (!recordAudioContext) recordAudioContext = new (window.AudioContext || window.webkitAudioContext)();
  await recordAudioContext.resume();
  recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const source = recordAudioContext.createMediaStreamSource(recordStream);
  recordProcessor = recordAudioContext.createScriptProcessor(4096, 1, 1);
  source.connect(recordProcessor);
  recordProcessor.connect(recordAudioContext.destination);
  recordChunks = []; recordTime.value = 0; waveLevel.value = 10; isRecording.value = true;
  recordProcessor.onaudioprocess = (event) => {
    if (!isRecording.value) return;
    const input = event.inputBuffer.getChannelData(0);
    const downsampled = downsampleBuffer(input, recordAudioContext.sampleRate, 16000);
    recordChunks.push(floatTo16BitPCM(downsampled));
    const rms = Math.sqrt(input.reduce((s, v) => s + v*v, 0) / input.length);
    waveLevel.value = Math.min(100, Math.max(10, rms * 220));
  };
  recordTimer = setInterval(() => {
    recordTime.value += 1;
    if (recordTime.value >= props.maxRecordSeconds) stopRecording();
  }, 1000);
}; //開始手動錄音
const stopRecording = () => {
  if (!isRecording.value) return;
  isRecording.value = false;
  if (recordProcessor) recordProcessor.disconnect();
  if (recordStream) recordStream.getTracks().forEach((track) => track.stop());
  if (recordTimer) clearInterval(recordTimer);
  const totalLength = recordChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const pcm = new Int16Array(totalLength);
  let offset = 0;
  recordChunks.forEach((chunk) => { pcm.set(chunk, offset); offset += chunk.length; });
  recordedPcm.value = pcm;
  const wavBlob = buildWavBlob(pcm, 16000);
  const url = URL.createObjectURL(wavBlob);
  recordedUrl.value = url; objectUrls.add(url);
}; //停止手動錄音
const resetRecording = () => {
  if (recordedUrl.value) URL.revokeObjectURL(recordedUrl.value);
  recordedUrl.value = ""; recordedPcm.value = null; recordChunks = []; recordTime.value = 0; waveLevel.value = 10;
}; //重置錄音狀態
const sendRecording = async () => {
  if (!recordedPcm.value) return;
  const pcmBuffer = recordedPcm.value.buffer;
  client.sendJSON({ type: "start_capture" }, false);
  client.sendAudio(pcmBuffer);
  const base64Audio = arrayBufferToBase64(pcmBuffer);
  client.sendJSON({ type: "stop_capture", payload: base64Audio, sample_rate: 16000 }, false);
  const duration = await audioProcessor.getAudioDuration(pcmBuffer);
  pushMessage({ role: "user", type: "text", content: `[語音訊息]`, audio: [pcmBuffer], audioDuration: duration });
  resetRecording();
}; //發送錄音 (Base64)
const handleAudioFileUpload = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  resetRecording();
  if (!recordAudioContext) recordAudioContext = new (window.AudioContext || window.webkitAudioContext)();
  const arrayBuffer = await file.arrayBuffer();
  const audioBuffer = await recordAudioContext.decodeAudioData(arrayBuffer);
  const inputData = audioBuffer.getChannelData(0);
  const downsampled = downsampleBuffer(inputData, audioBuffer.sampleRate, 16000);
  const pcm = floatTo16BitPCM(downsampled);
  recordedPcm.value = pcm;
  const wavBlob = buildWavBlob(pcm, 16000);
  const url = URL.createObjectURL(wavBlob);
  recordedUrl.value = url; objectUrls.add(url);
  event.target.value = "";
}; //處理音訊檔案上傳
const testAvatarWithRecording = () => {
  if (!recordedPcm.value) return;
  if (!isVoiceMode.value) isVoiceMode.value = true;
  const pcmBuffer = recordedPcm.value.buffer;
  audioProcessor.stop();
  if (!audioProcessor.isReady()) audioProcessor.resume();
  audioProcessor.play([pcmBuffer]);
}; //測試 Avatar (用錄音檔驅動)

/** 其他功能相關 **/
const handleImageUpload = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      client.sendImage(reader.result);
      pushMessage({ role: 'user', type: 'image', imageUrl: reader.result });
    }
  };
  reader.readAsDataURL(file);
  event.target.value = "";
};
const normalizeImageUrl = (url) => {
  if (!url) return "";
  if (url.startsWith("data:")) return url;
  if (url.startsWith("/static/")) return `${props.imageBaseUrl}${url}`;
  return url;
};

/** 視窗拖曳相關 **/
const snapToEdge = () => {
  const { width, height } = viewport.value;
  const leftDist = position.value.x;
  const rightDist = width - (position.value.x + buttonSize);
  const topDist = position.value.y;
  const bottomDist = height - (position.value.y + buttonSize);
  const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);
  if (minDist === leftDist) { position.value.x = 0; snappedEdge.value = "left"; }
  else if (minDist === rightDist) { position.value.x = width - buttonSize; snappedEdge.value = "right"; }
  else if (minDist === topDist) { position.value.y = 0; snappedEdge.value = "top"; }
  else { position.value.y = height - buttonSize; snappedEdge.value = "bottom"; }
};
const onPointerDown = (event) => {
  isDragging.value = true; moved.value = false;
  dragStart.value = { x: event.clientX, y: event.clientY };
  startPos.value = { ...position.value };
};
const onPointerMove = (event) => {
  if (!isDragging.value) return;
  const dx = event.clientX - dragStart.value.x;
  const dy = event.clientY - dragStart.value.y;
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved.value = true;
  position.value = {
    x: clamp(startPos.value.x + dx, 0, viewport.value.width - buttonSize),
    y: clamp(startPos.value.y + dy, 0, viewport.value.height - buttonSize)
  };
};
const onPointerUp = () => {
  if (!isDragging.value) return;
  isDragging.value = false;
  if (moved.value) snapToEdge();
  else {
    if (props.openMode === "page") window.open(props.pageUrl, props.pageTarget);
    else isOpen.value = !isOpen.value;
  }
}; //點擊按鈕
watch(isOpen, async (open) => {
  if (open) {
    client.connect();
    await nextTick();
    await nextTick();
    await scrollToBottom();
  } else {
    //關閉面板時：立即停止音訊播放 → 清理佇列 → 斷線
    stopAllPlayback();
    pendingAudioBuffers = [];
    messageAudioQueue = [];
    streamingMessageId = null;
    isAgentSpeaking = false;
    client.disconnect();
  }
});

onMounted(async () => {
  audioProcessor.initialize();
  startVolumeTracking();
  updateViewport();

  //載入歷史訊息
  if (props.enableHistoryStorage) {
    const history = await loadMessages();
    if (history && history.length > 0) {
        messages.value = history;
        setTimeout(scrollToBottom, 100);
    } else {
      // 若無歷史紀錄，顯示歡迎訊息
      if (props.welcomeMessage) {
        pushMessage({
          role: 'ai',
          type: 'text',
          content: props.welcomeMessage,
          quickReplies: props.quickQuestionMode === 2 ? props.quickQuestions : []
        });
      }
    }
  } else {
    // 若不使用歷史紀錄，每次開啟都顯示歡迎訊息
    if (props.welcomeMessage) {
      pushMessage({
        role: 'ai',
        type: 'text',
        content: props.welcomeMessage,
        quickReplies: props.quickQuestionMode === 2 ? props.quickQuestions : []
      });
    }
  }

  // 設定初始位置
  if (props.initialPosition) {
    let x = 0;
    let y = 0;
    const { width, height } = viewport.value;

    if (typeof props.initialPosition.left === 'number') x = props.initialPosition.left;
    else if (typeof props.initialPosition.right === 'number') x = width - buttonSize - props.initialPosition.right;
    else x = width - buttonSize - 24; // Default right

    if (typeof props.initialPosition.top === 'number') y = props.initialPosition.top;
    else if (typeof props.initialPosition.bottom === 'number') y = height - buttonSize - props.initialPosition.bottom;
    else y = height - buttonSize - 24; // Default bottom

    position.value = {
      x: clamp(x, 0, width - buttonSize),
      y: clamp(y, 0, height - buttonSize)
    };
  } else {
    // 預設右下角
    position.value = {
      x: Math.max(viewport.value.width - buttonSize - 24, 0),
      y: Math.max(viewport.value.height - buttonSize - 24, 0)
    };
  }

  snapToEdge();
  isFirstLayout.value = false;

  //事件監聽
  window.addEventListener("resize", updateViewport);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);

  //WebSocket 事件綁定
  client.on("state_update", handleStateUpdate);
  client.on("agent_response", handleAgentResponse);
  client.on("llm_delta", handleLlmDelta);
  client.on("text", handleText);
  client.on("text_response_end", handleTextResponseEnd);
  client.on("audio", handleAudio);
  client.on("tts_stop", handleTtsStop);
  client.on("vad_turn_start", handleVadTurnStart);
  client.on("agent_resumed", handleAgentResumed);
  client.on("queue_update", handleQueueUpdate);
  client.on("session_created", handleSessionCreated);
  client.on("disconnected", handleDisconnected);
  client.on("connected", handleConnected);

  // fullscreen 模式沒有懸浮按鈕，頁面載入即連線
  if (props.layout === 'fullscreen') {
    client.connect();
  }
});
onUnmounted(() => {
  client.disconnect();
  stopVolumeTracking();
  stopSessionTimers();

  client.off("state_update", handleStateUpdate);
  client.off("agent_response", handleAgentResponse);
  client.off("llm_delta", handleLlmDelta);
  client.off("text", handleText);
  client.off("text_response_end", handleTextResponseEnd);
  client.off("audio", handleAudio);
  client.off("tts_stop", handleTtsStop);
  client.off("vad_turn_start", handleVadTurnStart);
  client.off("agent_resumed", handleAgentResumed);
  client.off("queue_update", handleQueueUpdate);
  client.off("session_created", handleSessionCreated);
  client.off("disconnected", handleDisconnected);
  client.off("connected", handleConnected);

  objectUrls.forEach(url => URL.revokeObjectURL(url));
  window.removeEventListener("resize", updateViewport);
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  if (recordTimer) clearInterval(recordTimer);
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (recordStream) recordStream.getTracks().forEach((track) => track.stop());
  if (callStream) callStream.getTracks().forEach(track => track.stop());
});
</script>

<style lang="scss">
#ai-chat-widget-root {
  line-height: 1.5;
  box-sizing: border-box;
  text-align: left;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  color: #0f172a;

  /* 使用更高權重確保子元素重置 */
  &, *, *::before, *::after {
    margin: 0;
    padding: 0;
    border-width: 0;
    border-style: solid;
    border-color: #e2e8f0;
  }

  button, input, optgroup, select, textarea {
    font-family: inherit;
    font-size: 100%;
    line-height: inherit;
    color: inherit;
    margin: 0;
    padding: 0;
    background: transparent;
    text-transform: none;
  }

  img, svg, video, canvas, audio, iframe, embed, object {
    display: block;
    vertical-align: middle;
  }

  /* --- 元件核心樣式 --- */
  &.ai-chat-root {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 9999;
    font-family: "Segoe UI", system-ui, sans-serif;
  }

  .ai-chat-panel,
  .ai-chat-fab,
  .ai-chat-lightbox,
  .ai-chat-toast {
    pointer-events: auto;
  }

  .ai-chat-fab {
    position: fixed;
    min-width: 56px;
    min-height: 56px;
    padding: 16px 0;
    border: none;
    border-radius: 999px;
    background: #0f172a;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 12px 24px rgba(15, 23, 42, 0.3);
    cursor: pointer;
    pointer-events: auto;
    outline: none;
  }

  .ai-chat-fab--idle {
    animation: ai-chat-bounce 2s ease-in-out infinite;
  }

  @keyframes ai-chat-bounce {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-6px); }
  }

  .ai-chat-panel {
    position: fixed;
    width: 660px;
    height: 600px;
    background: #fff;
    border-radius: 20px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.18);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    pointer-events: auto;
    transition: box-shadow 0.3s ease;
    filter: none;

    &--listening {
      &::after {
        content: "";
        position: absolute;
        border-radius: inherit;
        border: 8px solid transparent;
        inset: 0;
        padding: 4px;
        background: linear-gradient(#fff, #fff) padding-box,
        linear-gradient(
            45deg,
            #ff0000, #ff7f00, #ffff00, #00ff00, #0000ff, #4b0082, #8b00ff
        ) border-box;
        z-index: 101;
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        opacity: calc(0.3 + var(--mic-intensity, 0) * 0.7);
        transition: opacity 0.1s linear;
        pointer-events: none;
      }
    }
  }

  .ai-chat-bubble-loading {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 2px;
  }

  .typing-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background-color: #94a3b8;
    animation: typing-bounce 1.4s infinite ease-in-out both;
  }

  .typing-dot:nth-child(1) { animation-delay: -0.32s; }
  .typing-dot:nth-child(2) { animation-delay: -0.16s; }

  @keyframes typing-bounce {
    0%, 80%, 100% { transform: scale(0); }
    40% { transform: scale(1); }
  }

  @keyframes glow-pulse {
    0%, 100% { filter: blur(1px); opacity: 0.85; }
    50% { filter: blur(6px); opacity: 1; }
  }

  .ai-chat-header {
    display: flex;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid #f1f5f9;
  }

  .ai-chat-header-close {
    background: none;
    border: none;
    color: #64748b;
    cursor: pointer;
    padding: 4px;
    display: none;
    align-items: center;
    justify-content: center;
    margin-left: 8px;
    border-radius: 4px;
    transition: all 0.2s;
    &:hover { background: #f1f5f9; color: #0f172a; }
    &--active { color: #3b82f6; background: #eff6ff; }
  }

  .ai-chat-header-action {
    background: none;
    border: none;
    color: #64748b;
    cursor: pointer;
    padding: 4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-left: 8px;
    border-radius: 4px;
    transition: all 0.2s;
    &:hover { background: #f1f5f9; color: #0f172a; }
    &--active { color: #3b82f6; background: #eff6ff; }
  }

  .ai-chat-title {
    display: flex;
    font-size: 1rem;
    font-weight: 600;
    color: #0f172a;
    align-items: center;
    gap: 4px;
    flex: 1
  }

  .ai-chat-status {
    font-size: 0.75rem;
    color: #64748b;
    flex: 1;
    text-align: right;
  }

  .ai-chat-status-dot { width: 10px; height: 10px; border-radius: 999px; }
  .ai-chat-status-dot--on { background: #22c55e; box-shadow: 0 0 8px rgba(34, 197, 94, 0.4); }
  .ai-chat-status-dot--off { background: #cbd5f5; }

  .ai-chat-timer {
    font-family: monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
    color: #64748b;
    background: #f1f5f9;
    padding: 2px 6px;
    border-radius: 4px;
    margin: 0 8px;
  }

  .ai-chat-body {
    flex: 1;
    overflow: hidden;
    position: relative;
    display: flex;
    width: 660px;
  }

  .ai-chat-voice-overlay {
    inset: 0;
    background: rgba(255, 255, 255, 0.95);
    backdrop-filter: blur(4px);
    z-index: 100;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    animation: ai-chat-fade-in 0.3s ease-out;
  }

  .ai-chat-voice-avatar-container {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
  }

  .ai-chat-voice-avatar-wrapper {
    width: 300px;
    height: 300px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ai-chat-voice-hint {
    font-size: 0.9rem;
    color: #64748b;
    font-weight: 500;
    margin-top: 10px;
  }

  .ai-chat-voice-actions {
    padding: 32px;
    width: 100%;
    display: flex;
    justify-content: center;
    gap: 16px;
  }

  .ai-chat-voice-btn {
    display: flex;
    align-items: center;
    gap: 10px;
    border: none;
    border-radius: 999px;
    padding: 12px 32px;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    &--start { background: #0f172a; color: #fff; &:hover { background: #1e293b; } }
    &--stop { background: #ef4444; color: #fff; &:hover { background: #dc2626; } }
    &--interrupt { background: #f59e0b; color: #fff; &:hover { background: #d97706; } }
  }

  .chat-list { flex: 1; }
  .ai-chat-list {
    padding: 0 0 0 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 410px;
    overflow-y: auto;
  }

  .ai-chat-item { display: flex; }
  .ai-chat-item--user { justify-content: flex-end; }
  .ai-chat-item--ai { justify-content: flex-start; }
  .ai-chat-item--system { justify-content: center; }

  .ai-chat-bubble {
    max-width: 85%;
    border-radius: 16px;
    padding: 10px 12px;
    font-size: 0.875rem;
    line-height: 1.5;
    background: #f1f5f9;
    color: #0f172a;
    white-space: pre-wrap; /* 支援換行符號顯示 */
  }

  .ai-chat-bubble--user { background: #0f172a; color: #fff; }
  .ai-chat-bubble--ai { background: #f1f5f9; color: #0f172a; }

  .ai-chat-system-hint {
    padding: 8px 16px;
    margin: 8px 0;
    color: #9cabc5;
    font-size: 0.8rem;
    text-align: center;
    width: 100%;
    p { margin: 0; }
  }

  .ai-chat-inline-player {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    background: rgba(0, 0, 0, 0.05);
    padding: 4px 8px;
    border-radius: 99px;
  }

  .ai-chat-item--user .ai-chat-inline-player { background: rgba(255, 255, 255, 0.1); }

  .ai-chat-inline-player-button {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 50%;
    width: 28px;
    height: 28px;
    cursor: pointer;
    color: #334155;
    padding: 0;
  }

  .ai-chat-item--user .ai-chat-inline-player-button { background: #334155; color: #fff; border-color: #475569; }
  .ai-chat-inline-player-duration { font-size: 0.75rem; font-weight: 500; color: #475569; }
  .ai-chat-item--user .ai-chat-inline-player-duration { color: #cbd5e1; }

  .ai-chat-image { width: 100%; max-height: 192px; object-fit: cover; border-radius: 12px; }
  .ai-chat-image:hover { opacity: 0.9; transition: opacity 0.2s; cursor: zoom-in; }

  .ai-chat-footer { padding: 12px 16px; border-top: 1px solid #f1f5f9; }

  .ai-chat-quick-questions {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 12px;
    margin-bottom: 8px;
    &::-webkit-scrollbar { display: none; }
    -ms-overflow-style: none;
    scrollbar-width: none;
  }

  .ai-chat-quick-btn {
    white-space: nowrap;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 16px;
    padding: 6px 12px;
    font-size: 0.8rem;
    color: #475569;
    cursor: pointer;
    transition: all 0.2s;
    &:hover { background: #e2e8f0; color: #0f172a; border-color: #94a3b8; }
  }

  .ai-chat-bubble-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
    width: 100%;
  }

  .ai-chat-category-container {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    padding-bottom: 8px;
    width: 100%;
    &::-webkit-scrollbar { display: none; }
    scrollbar-width: none;
  }

  .ai-chat-category-card {
    max-width: 160px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
  }

  .ai-chat-category-header {
    background: #f1f5f9;
    padding: 6px 10px;
    font-size: 1rem;
    font-weight: 600;
    color: #475569;
    text-align: center;
    border-bottom: 1px solid #e2e8f0;
  }

  .ai-chat-category-body {
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ai-chat-category-btn {
    background: transparent;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 4px 8px;
    font-size: 0.9rem;
    color: #334155;
    cursor: pointer;
    transition: all 0.2s;
    text-align: center;
    &:hover {
      background: #f8fafc;
      color: #0f172a;
      border-color: #94a3b8;
    }
  }

  .ai-chat-bubble-btn {
    background: #fff;
    border: 1px solid #cbd5e1;
    border-radius: 16px;
    padding: 6px 12px;
    font-size: 0.8rem;
    color: #475569;
    cursor: pointer;
    transition: all 0.2s;
    &:hover {
      background: #f1f5f9;
      color: #0f172a;
      border-color: #94a3b8;
    }
  }

  .ai-chat-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

  .ai-chat-input {
    flex: 1;
    min-width: 140px;
    border-radius: 999px;
    border: 1px solid #e2e8f0;
    padding: 8px 12px;
    font-size: 0.875rem;
    outline: none;
    &:focus { border-color: #94a3b8; }
  }

  .ai-chat-send {
    border: none;
    border-radius: 999px;
    background: #0f172a;
    color: #fff;
    padding: 8px 16px;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }

  .ai-chat-upload {
    border: 1px solid #e2e8f0; border-radius: 999px; padding: 6px 12px; font-size: 0.75rem; color: #475569; cursor: pointer;
  }

  .ai-chat-upload-input { display: none; }

  .ai-chat-audio-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

  .ai-chat-audio-btn {
    border: 1px solid #e2e8f0; border-radius: 999px; padding: 6px 12px; font-size: 0.75rem; color: #475569; background: #fff; cursor: pointer;
  }

  .ai-chat-audio-btn--stop { border-color: #fecaca; color: #dc2626; }
  .ai-chat-audio-btn--send { background: #0f172a; color: #fff; border-color: #0f172a; }

  .ai-chat-recording { display: flex; align-items: center; gap: 8px; }
  .ai-chat-wave { width: 80px; height: 6px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
  .ai-chat-wave-bar { display: block; height: 100%; background: #22c55e; transition: width 0.1s ease; }
  .ai-chat-record-time { font-size: 0.75rem; color: #64748b; }

  .ai-chat-recorded { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ai-chat-audio-preview { max-width: 160px; height: 32px; }

  /* Lightbox Styles */
  .ai-chat-lightbox {
    position: fixed; inset: 0; background: rgba(0, 0, 0, 0.85); display: flex; align-items: center; justify-content: center; z-index: 10000; cursor: zoom-out; animation: ai-chat-fade-in 0.2s ease-out;
  }

  .ai-chat-lightbox-content { max-width: 90vw; max-height: 90vh; }
  .ai-chat-lightbox-image { max-width: 100%; max-height: 90vh; border-radius: 8px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5); display: block; }

  .ai-chat-lightbox-close {
    position: absolute; top: 20px; right: 20px; background: rgba(255, 255, 255, 0.2); border: none; color: #fff; font-size: 24px; width: 40px; height: 40px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 0.2s;
  }

  .ai-chat-lightbox-close:hover { background: rgba(255, 255, 255, 0.4); }

  .ai-chat-queue-overlay {
    position: absolute;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: rgb(0 0 0 / 80%);
    color: #fff;
    z-index: 999;
    gap: 12px;
  }

  .ai-chat-queue-spinner {
    width: 40px;
    height: 40px;
    border: 4px solid rgba(255, 255, 255, 0.3);
    border-top-color: #fff;
    border-radius: 50%;
    animation: ai-chat-spin 0.8s linear infinite;
  }

  @keyframes ai-chat-spin {
    to { transform: rotate(360deg); }
  }

  .ai-chat-queue-position {
    font-size: 18px;
    font-weight: 600;
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;

    span {
      color: #d97706;
      font-size: 30px;
    }
  }

  .ai-chat-queue-message {
    font-size: 14px;
    opacity: 0.8;
    margin: 0;
  }

  .ai-chat-expired-overlay {
    position: absolute;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    z-index: 999;
    gap: 14px;
    justify-content: center;
    background: rgb(0 0 0 / 80%);
    color: #fff;
    font-size: 18px;
  }
  .ai-chat-reconnect-btn {
    border: 1px solid #e2e8f0;
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 1rem;
    color: #475569;
    background: #fff; cursor: pointer;
  }

  @keyframes ai-chat-fade-in { from { opacity: 0; } to { opacity: 1; } }

  @media (max-width: 768px) {
    .ai-chat-input { font-size: 16px; }
    .ai-chat-panel { width: 100dvw; height: 100dvh; left: 0; top: 0; border-radius: 0; overflow: hidden; }
    .ai-chat-root { overflow: hidden; }
    .ai-chat-body { overflow: hidden; flex-direction: column; max-height: calc(100vh - 130px); width: 100%; }
    .chat-list { padding: 0 16px; flex: 1; height: calc(100vh - 300px); overflow-y: auto; overflow-x: hidden; }
    .ai-chat-voice-overlay { flex: 0 0 40%; width: 100%; border-bottom: 1px solid #f1f5f9; }
    .ai-chat-voice-actions { padding: 10px 32px; }
    .ai-chat-voice-avatar-wrapper { width: 200px; height: 200px; }
    .ai-chat-list { flex: 1; width: 100% !important; height: auto; }
    .ai-chat-header-close { display: inline-flex; }
  }
}
</style>
