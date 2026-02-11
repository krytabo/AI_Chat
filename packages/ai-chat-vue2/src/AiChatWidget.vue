<template>
  <div class="ai-chat-root">
    <button
      class="ai-chat-fab"
      :style="fabStyle"
      type="button"
      @pointerdown="onPointerDown"
    >
      <span class="ai-chat-fab-label">AI</span>
    </button>

    <section v-if="isOpen" class="ai-chat-panel" :style="panelStyle">
      <header class="ai-chat-header">
        <div>
          <h2 class="ai-chat-title">AI Chat</h2>
          <p class="ai-chat-status">{{ statusLabel }}</p>
        </div>
        <button
          v-if="needsAudioResume"
          type="button"
          class="ai-chat-audio-alert"
          @click="activateAudio"
        >
          點擊啟用語音
        </button>
        <span class="ai-chat-status-dot" :class="isConnected ? 'ai-chat-status-dot--on' : 'ai-chat-status-dot--off'"></span>
      </header>

      <main class="ai-chat-body" ref="bodyEl">
        <div class="ai-chat-list">
          <div
            v-for="message in messages"
            :key="message.id"
            class="ai-chat-item"
            :class="message.role === 'user' ? 'ai-chat-item--user' : message.role === 'system' ? 'ai-chat-item--system' : 'ai-chat-item--ai'"
          >
            <div class="ai-chat-bubble" :class="bubbleClass(message)">
              <template v-if="message.type === 'text'">
                {{ message.content }}
              </template>
              <template v-else-if="message.type === 'image'">
                <img :src="message.content" alt="image" class="ai-chat-image" />
              </template>
              <template v-else-if="message.type === 'audio'">
                <audio :src="message.content" controls class="ai-chat-audio" />
              </template>
              <template v-else-if="message.type === 'tool'">
                <div class="ai-chat-meta ai-chat-meta--tool">Tool</div>
                <div class="ai-chat-meta-text">{{ message.content }}</div>
              </template>
              <template v-else-if="message.type === 'wake'">
                <div class="ai-chat-meta ai-chat-meta--wake">Wake Word</div>
                <div class="ai-chat-wake-text">{{ message.content }}</div>
              </template>
            </div>
          </div>
        </div>
      </main>

      <footer class="ai-chat-footer">
        <div class="ai-chat-controls">
          <input
            v-model="inputText"
            type="text"
            placeholder="輸入訊息..."
            class="ai-chat-input"
            @keydown.enter.prevent="sendTextMessage"
          />
          <button type="button" class="ai-chat-send" @click="sendTextMessage">送出</button>
          <label class="ai-chat-upload">
            圖片
            <input type="file" accept="image/*" class="ai-chat-upload-input" @change="handleImageUpload" />
          </label>

          <div class="ai-chat-audio-controls">
            <button
              v-if="!isRecording && !recordedUrl"
              type="button"
              class="ai-chat-audio-btn"
              @click="startRecording"
            >
              語音
            </button>
            <div v-if="isRecording" class="ai-chat-recording">
              <div class="ai-chat-wave">
                <span class="ai-chat-wave-bar" :style="{ width: waveLevel + '%' }"></span>
              </div>
              <span class="ai-chat-record-time">{{ formattedRecordTime }}</span>
              <button type="button" class="ai-chat-audio-btn ai-chat-audio-btn--stop" @click="stopRecording">
                停止
              </button>
            </div>
            <div v-if="recordedUrl" class="ai-chat-recorded">
              <audio :src="recordedUrl" controls class="ai-chat-audio" />
              <button type="button" class="ai-chat-audio-btn" @click="resetRecording">重新錄音</button>
              <button type="button" class="ai-chat-audio-btn ai-chat-audio-btn--send" @click="sendRecording">
                送出
              </button>
            </div>
          </div>
        </div>
      </footer>
    </section>
  </div>
</template>

<script>
import { VoiceAgentClient } from "@krystalnaroo/ai-chat-core";

export default {
  name: "AiChatWidget",
  props: {
    basePath: {
      type: String,
      default: "/ws"
    },
    url: {
      type: String,
      default: ""
    },
    host: {
      type: String,
      default: ""
    },
    port: {
      type: Number,
      default: null
    },
    openMode: {
      type: String,
      default: "panel"
    },
    pageUrl: {
      type: String,
      default: "/ai-chat"
    },
    pageTarget: {
      type: String,
      default: "_blank"
    },
    imageBaseUrl: {
      type: String,
      default: "https://ezdwg.ezplus.com.tw"
    },
    mergeAgentResponses: {
      type: Boolean,
      default: true
    },
    maxRecordSeconds: {
      type: Number,
      default: 60
    }
  },
  data() {
    return {
      client: null,
      inputText: "",
      messages: [],
      uiState: "IDLE",
      isOpen: false,
      viewport: { width: 0, height: 0 },
      position: { x: 0, y: 0 },
      dragStart: { x: 0, y: 0 },
      startPos: { x: 0, y: 0 },
      isDragging: false,
      moved: false,
      snappedEdge: "right",
      objectUrls: new Set(),
      idSeed: 0,
      buttonSize: 56,
      panelSize: { width: 360, height: 520 },
      gap: 12,
      audioContext: null,
      nextPlayTime: 0,
      activeLlmMessageId: null,
      activeUserMessageId: null,
      lastSentText: "",
      lastSentAt: 0,
      pendingAgent: { text: "", artifacts: [] },
      isRecording: false,
      recordTime: 0,
      waveLevel: 10,
      recordedUrl: "",
      recordedPcm: null,
      recordStream: null,
      recordProcessor: null,
      recordChunks: [],
      recordTimer: null,
      needsAudioResume: false
    };
  },
  computed: {
    statusLabel() {
      if (this.uiState === "CONNECTED") return "已連線";
      if (this.uiState === "LISTENING") return "聆聽中";
      if (this.uiState === "THINKING") return "思考中";
      if (this.uiState === "SPEAKING") return "播放中";
      if (this.uiState === "AWAKE") return "喚醒";
      if (this.uiState === "DISCONNECTED") return "未連線";
      return "待機";
    },
    isConnected() {
      return this.uiState !== "DISCONNECTED" && this.uiState !== "IDLE";
    },
    formattedRecordTime() {
      const minutes = Math.floor(this.recordTime / 60)
        .toString()
        .padStart(2, "0");
      const seconds = (this.recordTime % 60).toString().padStart(2, "0");
      return `${minutes}:${seconds}`;
    },
    fabStyle() {
      return {
        left: `${this.position.x}px`,
        top: `${this.position.y}px`
      };
    },
    panelStyle() {
      const width = this.viewport.width;
      const height = this.viewport.height;
      let left = this.position.x + this.buttonSize + this.gap;
      let top = this.position.y + this.buttonSize + this.gap;

      if (this.snappedEdge === "left") {
        left = this.position.x + this.buttonSize + this.gap;
        top = this.clamp(
          this.position.y - this.panelSize.height / 2 + this.buttonSize / 2,
          16,
          height - this.panelSize.height - 16
        );
      } else if (this.snappedEdge === "right") {
        left = this.position.x - this.panelSize.width - this.gap;
        top = this.clamp(
          this.position.y - this.panelSize.height / 2 + this.buttonSize / 2,
          16,
          height - this.panelSize.height - 16
        );
      } else if (this.snappedEdge === "top") {
        top = this.position.y + this.buttonSize + this.gap;
        left = this.clamp(
          this.position.x - this.panelSize.width / 2 + this.buttonSize / 2,
          16,
          width - this.panelSize.width - 16
        );
      } else if (this.snappedEdge === "bottom") {
        top = this.position.y - this.panelSize.height - this.gap;
        left = this.clamp(
          this.position.x - this.panelSize.width / 2 + this.buttonSize / 2,
          16,
          width - this.panelSize.width - 16
        );
      }

      return {
        left: `${left}px`,
        top: `${top}px`
      };
    }
  },
  mounted() {
    this.updateViewport();
    this.position = {
      x: Math.max(this.viewport.width - this.buttonSize - 24, 0),
      y: Math.max(this.viewport.height - this.buttonSize - 24, 0)
    };
    this.snapToEdge();

    window.addEventListener("resize", this.updateViewport);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);

    this.client = new VoiceAgentClient({
      basePath: this.basePath,
      url: this.url || undefined,
      host: this.host || undefined,
      port: this.port ?? undefined
    });

    this.client.on("state_update", this.handleStateUpdate);
    this.client.on("text", this.handleText);
    this.client.on("trace", this.handleTrace);
    this.client.on("llm_delta", this.handleLlmDelta);
    this.client.on("agent_response", this.handleAgentResponse);
    this.client.on("audio", this.handleAudio);
    this.client.on("tts_stop", this.stopTts);
    this.client.on("disconnected", this.handleDisconnected);
    this.client.on("connected", this.handleConnected);
    this.client.connect();
  },
  beforeDestroy() {
    if (!this.client) {
      return;
    }
    this.client.disconnect();
    this.client.off("state_update", this.handleStateUpdate);
    this.client.off("text", this.handleText);
    this.client.off("trace", this.handleTrace);
    this.client.off("llm_delta", this.handleLlmDelta);
    this.client.off("agent_response", this.handleAgentResponse);
    this.client.off("audio", this.handleAudio);
    this.client.off("tts_stop", this.stopTts);
    this.client.off("disconnected", this.handleDisconnected);
    this.client.off("connected", this.handleConnected);
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
    window.removeEventListener("resize", this.updateViewport);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    if (this.recordTimer) {
      clearInterval(this.recordTimer);
    }
    if (this.recordStream) {
      this.recordStream.getTracks().forEach((track) => track.stop());
    }
  },
  methods: {
    clamp(value, min, max) {
      return Math.min(Math.max(value, min), max);
    },
    bubbleClass(message) {
      if (message.type === "tool") {
        return "ai-chat-bubble--tool";
      }
      if (message.type === "wake") {
        return "ai-chat-bubble--wake";
      }
      return message.role === "user" ? "ai-chat-bubble--user" : "ai-chat-bubble--ai";
    },
    updateViewport() {
      this.viewport = { width: window.innerWidth, height: window.innerHeight };
      this.position = {
        x: this.clamp(this.position.x, 0, this.viewport.width - this.buttonSize),
        y: this.clamp(this.position.y, 0, this.viewport.height - this.buttonSize)
      };
    },
    snapToEdge() {
      const leftDist = this.position.x;
      const rightDist = this.viewport.width - (this.position.x + this.buttonSize);
      const topDist = this.position.y;
      const bottomDist = this.viewport.height - (this.position.y + this.buttonSize);

      const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);

      if (minDist === leftDist) {
        this.position.x = 0;
        this.snappedEdge = "left";
      } else if (minDist === rightDist) {
        this.position.x = this.viewport.width - this.buttonSize;
        this.snappedEdge = "right";
      } else if (minDist === topDist) {
        this.position.y = 0;
        this.snappedEdge = "top";
      } else {
        this.position.y = this.viewport.height - this.buttonSize;
        this.snappedEdge = "bottom";
      }
    },
    scrollToBottom() {
      this.$nextTick(() => {
        const body = this.$refs.bodyEl;
        if (!body) {
          return;
        }
        body.scrollTop = body.scrollHeight;
      });
    },
    pushMessage(role, type, content) {
      const id = `${Date.now()}-${this.idSeed++}`;
      this.messages.push({
        id,
        role,
        type,
        content
      });
      this.scrollToBottom();
      return id;
    },
    appendToMessage(id, chunk) {
      const target = this.messages.find((message) => message.id === id);
      if (!target) {
        return;
      }
      target.content = `${target.content}${chunk}`;
      this.scrollToBottom();
    },
    sendTextMessage() {
      const text = this.inputText.trim();
      if (!text) {
        return;
      }
      this.stopTts();
      this.client.sendText(text);
      this.pushMessage("user", "text", text);
      this.lastSentText = text;
      this.lastSentAt = Date.now();
      this.inputText = "";
    },
    handleImageUpload(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl === "string") {
          this.client.sendImage(dataUrl);
          this.pushMessage("user", "image", dataUrl);
        }
      };
      reader.readAsDataURL(file);
      event.target.value = "";
    },
    downsampleBuffer(buffer, sampleRate, outRate) {
      if (outRate === sampleRate) {
        return buffer;
      }
      const ratio = sampleRate / outRate;
      const newLength = Math.round(buffer.length / ratio);
      const result = new Float32Array(newLength);
      let offset = 0;
      for (let i = 0; i < result.length; i += 1) {
        const nextOffset = Math.round((i + 1) * ratio);
        let sum = 0;
        let count = 0;
        for (let j = offset; j < nextOffset && j < buffer.length; j += 1) {
          sum += buffer[j];
          count += 1;
        }
        result[i] = sum / count;
        offset = nextOffset;
      }
      return result;
    },
    floatTo16BitPCM(input) {
      const output = new Int16Array(input.length);
      for (let i = 0; i < input.length; i += 1) {
        const s = Math.max(-1, Math.min(1, input[i]));
        output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return output;
    },
    buildWavBlob(pcm16, sampleRate) {
      const buffer = new ArrayBuffer(44 + pcm16.length * 2);
      const view = new DataView(buffer);
      const writeString = (offset, text) => {
        for (let i = 0; i < text.length; i += 1) {
          view.setUint8(offset + i, text.charCodeAt(i));
        }
      };

      writeString(0, "RIFF");
      view.setUint32(4, 36 + pcm16.length * 2, true);
      writeString(8, "WAVE");
      writeString(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeString(36, "data");
      view.setUint32(40, pcm16.length * 2, true);

      let offset = 44;
      pcm16.forEach((sample) => {
        view.setInt16(offset, sample, true);
        offset += 2;
      });

      return new Blob([view], { type: "audio/wav" });
    },
    async startRecording() {
      if (this.isRecording) {
        return;
      }
      this.resetRecording();
      await this.ensureAudioContext();
      this.recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = this.audioContext.createMediaStreamSource(this.recordStream);
      this.recordProcessor = this.audioContext.createScriptProcessor(4096, 1, 1);
      source.connect(this.recordProcessor);
      this.recordProcessor.connect(this.audioContext.destination);
      this.recordChunks = [];
      this.recordTime = 0;
      this.waveLevel = 10;
      this.isRecording = true;

      this.recordProcessor.onaudioprocess = (event) => {
        if (!this.isRecording) {
          return;
        }
        const input = event.inputBuffer.getChannelData(0);
        const downsampled = this.downsampleBuffer(input, this.audioContext.sampleRate, 16000);
        const pcm = this.floatTo16BitPCM(downsampled);
        this.recordChunks.push(pcm);

        let sum = 0;
        for (let i = 0; i < input.length; i += 1) {
          sum += input[i] * input[i];
        }
        const rms = Math.sqrt(sum / input.length);
        this.waveLevel = Math.min(100, Math.max(10, rms * 220));
      };

      this.recordTimer = setInterval(() => {
        this.recordTime += 1;
        if (this.recordTime >= this.maxRecordSeconds) {
          this.stopRecording();
        }
      }, 1000);
    },
    stopRecording() {
      if (!this.isRecording) {
        return;
      }
      this.isRecording = false;
      if (this.recordProcessor) {
        this.recordProcessor.disconnect();
        this.recordProcessor = null;
      }
      if (this.recordStream) {
        this.recordStream.getTracks().forEach((track) => track.stop());
        this.recordStream = null;
      }
      if (this.recordTimer) {
        clearInterval(this.recordTimer);
        this.recordTimer = null;
      }

      const totalLength = this.recordChunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const pcm = new Int16Array(totalLength);
      let offset = 0;
      this.recordChunks.forEach((chunk) => {
        pcm.set(chunk, offset);
        offset += chunk.length;
      });

      this.recordedPcm = pcm;
      const wavBlob = this.buildWavBlob(pcm, 16000);
      this.recordedUrl = URL.createObjectURL(wavBlob);
      this.objectUrls.add(this.recordedUrl);
    },
    resetRecording() {
      if (this.recordedUrl) {
        URL.revokeObjectURL(this.recordedUrl);
        this.objectUrls.delete(this.recordedUrl);
      }
      this.recordedUrl = "";
      this.recordedPcm = null;
      this.recordChunks = [];
      this.recordTime = 0;
      this.waveLevel = 10;
    },
    sendRecording() {
      if (!this.recordedPcm) {
        return;
      }
      this.client.sendAudio(this.recordedPcm.buffer);
      this.resetRecording();
    },
    normalizeImageUrl(url) {
      if (!url) {
        return url;
      }
      if (url.startsWith("/static/")) {
        return `${this.imageBaseUrl}${url}`;
      }
      return url;
    },
    handleText(payload) {
      if (!payload || typeof payload.text !== "string") {
        return;
      }

      if (payload.source === "wake") {
        this.pushMessage("system", "wake", payload.text);
        return;
      }

      if (payload.source === "stt" || payload.source === "text") {
        if (
          payload.source === "text" &&
          payload.role !== "partial" &&
          payload.text === this.lastSentText &&
          Date.now() - this.lastSentAt < 8000
        ) {
          return;
        }
        if (payload.role === "partial") {
          if (!this.activeUserMessageId) {
            this.activeUserMessageId = this.pushMessage("user", "text", payload.text);
          } else {
            this.appendToMessage(this.activeUserMessageId, payload.text);
          }
          return;
        }
        this.activeUserMessageId = null;
        this.pushMessage("user", "text", payload.text);
        return;
      }

      if (payload.source === "llm") {
        if (payload.role === "partial") {
          if (!this.activeLlmMessageId) {
            this.activeLlmMessageId = this.pushMessage("ai", "text", payload.text);
          } else {
            this.appendToMessage(this.activeLlmMessageId, payload.text);
          }
          return;
        }
        this.activeLlmMessageId = null;
        this.pushMessage("ai", "text", payload.text);
      }
    },
    handleLlmDelta(payload) {
      const chunk = payload && payload.content;
      if (!chunk) {
        return;
      }
      if (!this.activeLlmMessageId) {
        this.activeLlmMessageId = this.pushMessage("ai", "text", chunk);
        return;
      }
      this.appendToMessage(this.activeLlmMessageId, chunk);
    },
    handleAgentResponse(payload) {
      if (!this.mergeAgentResponses) {
        if (payload && payload.content) {
          this.pushMessage("ai", "text", payload.content);
        }
        if (payload && Array.isArray(payload.artifacts)) {
          payload.artifacts.forEach((artifact) => {
            if (artifact.type === "image" && artifact.url) {
              this.pushMessage("ai", "image", this.normalizeImageUrl(artifact.url));
            }
          });
        }
        return;
      }
      if (payload && payload.content) {
        this.pendingAgent.text += payload.content;
      }
      if (payload && Array.isArray(payload.artifacts)) {
        payload.artifacts.forEach((artifact) => {
          if (artifact.type === "image" && artifact.url) {
            this.pendingAgent.artifacts.push(artifact);
          }
        });
      }
    },
    handleTrace(payload) {
      const tool = (payload && payload.tool) || "tool";
      const args = payload && payload.args ? JSON.stringify(payload.args, null, 2) : "";
      const content = args ? `${tool}\n${args}` : tool;
      this.pushMessage("system", "tool", content);
    },
    handleStateUpdate(payload) {
      if (payload && payload.state) {
        this.uiState = payload.state;
        if (payload.state === "LISTENING" && this.mergeAgentResponses) {
          this.flushAgentResponse();
        }
      }
    },
    handleDisconnected() {
      this.uiState = "DISCONNECTED";
    },
    handleConnected() {
      if (this.uiState === "IDLE") {
        this.uiState = "CONNECTED";
      }
    },
    flushAgentResponse() {
      if (this.pendingAgent.text) {
        this.pushMessage("ai", "text", this.pendingAgent.text);
      }
      if (this.pendingAgent.artifacts.length) {
        this.pendingAgent.artifacts.forEach((artifact) => {
          if (artifact.type === "image" && artifact.url) {
            this.pushMessage("ai", "image", this.normalizeImageUrl(artifact.url));
          }
        });
      }
      this.pendingAgent = { text: "", artifacts: [] };
    },
    async ensureAudioContext() {
      if (!this.audioContext) {
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.audioContext.state === "suspended") {
        try {
          await this.audioContext.resume();
        } catch (error) {
          this.needsAudioResume = true;
          return false;
        }
      }
      if (this.audioContext.state !== "running") {
        this.needsAudioResume = true;
        return false;
      }
      this.needsAudioResume = false;
      return true;
    },
    async scheduleAudio(buffer) {
      const ready = await this.ensureAudioContext();
      if (!ready) {
        return;
      }
      const decoded = await this.audioContext.decodeAudioData(buffer.slice(0));
      const now = this.audioContext.currentTime;
      if (this.nextPlayTime < now) {
        this.nextPlayTime = now + 0.01;
      }
      const source = this.audioContext.createBufferSource();
      source.buffer = decoded;
      source.connect(this.audioContext.destination);
      source.start(this.nextPlayTime);
      this.nextPlayTime += decoded.duration;
    },
    stopTts() {
      this.nextPlayTime = 0;
    },
    handleAudio(buffer) {
      this.scheduleAudio(buffer).catch(() => {});
    },
    async activateAudio() {
      await this.ensureAudioContext();
      this.needsAudioResume = false;
    },
    async handleAction() {
      if (this.openMode === "page") {
        window.open(this.pageUrl, this.pageTarget);
        return;
      }
      await this.ensureAudioContext();
      this.isOpen = !this.isOpen;
    },
    onPointerDown(event) {
      this.isDragging = true;
      this.moved = false;
      this.dragStart = { x: event.clientX, y: event.clientY };
      this.startPos = { ...this.position };
    },
    onPointerMove(event) {
      if (!this.isDragging) {
        return;
      }
      const dx = event.clientX - this.dragStart.x;
      const dy = event.clientY - this.dragStart.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        this.moved = true;
      }
      this.position = {
        x: this.clamp(this.startPos.x + dx, 0, this.viewport.width - this.buttonSize),
        y: this.clamp(this.startPos.y + dy, 0, this.viewport.height - this.buttonSize)
      };
    },
    onPointerUp() {
      if (!this.isDragging) {
        return;
      }
      this.isDragging = false;
      if (this.moved) {
        this.snapToEdge();
      } else {
        this.handleAction();
      }
    }
  }
};
</script>

<style lang="scss">
.ai-chat-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9999;
  font-family: "Segoe UI", system-ui, sans-serif;
}

.ai-chat-fab {
  position: fixed;
  width: 56px;
  height: 56px;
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
}

.ai-chat-fab-label {
  font-size: 0.9rem;
  font-weight: 600;
}

.ai-chat-panel {
  position: fixed;
  width: 360px;
  height: 560px;
  background: #fff;
  border-radius: 20px;
  border: 1px solid #e2e8f0;
  box-shadow: 0 20px 40px rgba(15, 23, 42, 0.18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
}

.ai-chat-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #f1f5f9;
}

.ai-chat-title {
  display: flex;
  font-size: 1rem;
  font-weight: 600;
  color: #0f172a;
}

.ai-chat-status {
  font-size: 0.75rem;
  color: #64748b;
}

.ai-chat-status-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
}

.ai-chat-status-dot--on {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.4);
}

.ai-chat-status-dot--off {
  background: #cbd5f5;
}

.ai-chat-audio-alert {
  border: none;
  border-radius: 999px;
  background: #f97316;
  color: #fff;
  padding: 4px 10px;
  font-size: 0.7rem;
  cursor: pointer;
  margin-right: 8px;
}

.ai-chat-body {
  flex: 1;
  padding: 12px 16px;
  overflow-y: auto;
}

.ai-chat-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ai-chat-item {
  display: flex;
}

.ai-chat-item--user {
  justify-content: flex-end;
}

.ai-chat-item--ai {
  justify-content: flex-start;
}

.ai-chat-item--system {
  justify-content: center;
}

.ai-chat-bubble {
  max-width: 75%;
  border-radius: 16px;
  padding: 10px 12px;
  font-size: 0.875rem;
  line-height: 1.5;
  background: #f1f5f9;
  color: #0f172a;
}

.ai-chat-bubble--user {
  background: #0f172a;
  color: #fff;
}

.ai-chat-bubble--ai {
  background: #f1f5f9;
  color: #0f172a;
}

.ai-chat-bubble--tool {
  border: 1px dashed #fcd34d;
  background: #fffbeb;
  color: #92400e;
}

.ai-chat-bubble--wake {
  border: 1px solid #bae6fd;
  background: #ecfeff;
  color: #0e7490;
}

.ai-chat-meta {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  margin-bottom: 4px;
}

.ai-chat-meta--tool {
  color: #f59e0b;
}

.ai-chat-meta--wake {
  color: #0891b2;
}

.ai-chat-meta-text {
  white-space: pre-wrap;
  font-size: 0.75rem;
  color: #475569;
}

.ai-chat-wake-text {
  font-size: 0.85rem;
}

.ai-chat-image {
  width: 100%;
  max-height: 192px;
  object-fit: cover;
  border-radius: 12px;
}

.ai-chat-audio {
  width: 100%;
}

.ai-chat-footer {
  padding: 12px 16px;
  border-top: 1px solid #f1f5f9;
}

.ai-chat-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ai-chat-input {
  flex: 1;
  min-width: 140px;
  border-radius: 999px;
  border: 1px solid #e2e8f0;
  padding: 8px 12px;
  font-size: 0.875rem;
  outline: none;
}

.ai-chat-input:focus {
  border-color: #94a3b8;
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
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 0.75rem;
  color: #475569;
  cursor: pointer;
}

.ai-chat-upload-input {
  display: none;
}

.ai-chat-audio-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ai-chat-audio-btn {
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 0.75rem;
  color: #475569;
  background: #fff;
  cursor: pointer;
}

.ai-chat-audio-btn--stop {
  border-color: #fecaca;
  color: #dc2626;
}

.ai-chat-audio-btn--send {
  background: #0f172a;
  color: #fff;
  border-color: #0f172a;
}

.ai-chat-recording {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ai-chat-wave {
  width: 80px;
  height: 6px;
  background: #e2e8f0;
  border-radius: 999px;
  overflow: hidden;
}

.ai-chat-wave-bar {
  display: block;
  height: 100%;
  background: #22c55e;
  transition: width 0.1s ease;
}

.ai-chat-record-time {
  font-size: 0.75rem;
  color: #64748b;
}

.ai-chat-recorded {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
