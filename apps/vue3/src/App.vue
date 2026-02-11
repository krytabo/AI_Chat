<template>
  <main class="app-shell">
    {{ wsUrl }}
    <AiChatWidget url="wss://voice-agent-portal.ezplus.com.tw/ws/audio" />
  </main>
</template>

<script setup>
import { AiChatWidget } from "@krystalnaroo/ai-chat-vue3";
</script>

<style scoped>
.app-shell {
  font-family: Arial, sans-serif;
  padding: 2rem;
  //height: 100dvh;
  box-sizing: border-box;
  overflow: hidden;
}
</style>
