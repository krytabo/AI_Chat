<template>
  <main class="app-shell">
    {{ wsUrl }}
    <AiChatWidget :url="wsUrl">
      <template #fab-label>
        <div style="display: flex; flex-direction: column; justify-content: center; gap: 1px; padding-bottom: 4px">
          <p>AI</p>
          <p style="writing-mode: vertical-rl">客服</p>
        </div>
      </template>
    </AiChatWidget>
  </main>
</template>

<script setup>
import { AiChatWidget } from "@krystalnaroo/ai-chat-vue3";
import { ref } from "vue";
const wsUrl = ref(import.meta.env.VITE_WS_URL2);
</script>

<style scoped>
.app-shell {
  font-family: Arial, sans-serif;
  padding: 2rem;
  box-sizing: border-box;
  overflow: hidden;
}
</style>
