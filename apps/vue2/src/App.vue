<template>
  <main class="app-shell">
    <AiChatWidget :url="wsUrl" />
  </main>
</template>

<script>
import { AiChatWidget } from "@krystalnaroo/ai-chat-vue2";

export default {
  components: { AiChatWidget }

</script>

<style scoped>
.app-shell {
  font-family: Arial, sans-serif;
  padding: 2rem;
  height: 100vh;
  box-sizing: border-box;
}
</style>
