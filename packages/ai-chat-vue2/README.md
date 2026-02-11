# @krystalnaroo/ai-chat-vue2

Vue 2 UI widget for AI Chat.

## Install

```sh
yarn add @krystalnaroo/ai-chat-vue2
```

## Usage

```vue
<template>
  <AiChatWidget openMode="panel" />
</template>

<script>
import { AiChatWidget } from "@krystalnaroo/ai-chat-vue2";

export default {
  components: { AiChatWidget }
};
</script>
```

## Props

- basePath: WebSocket path (default `/ws`)
- url: Full WebSocket URL override
- host: WebSocket host override
- port: WebSocket port (default current host)
- openMode: `panel` or `page`
- pageUrl: URL for `page` mode
- pageTarget: target for `page` mode
- imageBaseUrl: prefix for `/static/...` images

## Styles

This package ships with built-in SCSS styles (no Tailwind required). Ensure your app supports Sass.
