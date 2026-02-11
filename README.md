# AI Chat SDK

AI Chat SDK is a framework-agnostic, long-term maintainable frontend SDK that packages a ready-to-use AI chat widget (UI + WebSocket + audio) for multiple frameworks. It allows teams to install a single package per framework and immediately embed a floating, draggable chat widget without reimplementing core logic.

## Project Goals

- One shared core for WebSocket/audio/protocol logic
- Thin UI packages per framework, same behavior and API
- Install-and-use experience for internal projects

## Monorepo Structure

- `packages/shared`: core WebSocket/audio/protocol client
- `packages/ai-chat-vue3`: Vue 3 widget
- `packages/ai-chat-vue2`: Vue 2 widget
- `packages/ai-chat-react`: React widget
- `packages/ai-chat-next`: Next.js widget (wraps React widget)
- `apps/*`: demo apps for local verification

## Packages

- `@krystalnaroo/ai-chat-core`
- `@krystalnaroo/ai-chat-vue3`
- `@krystalnaroo/ai-chat-vue2`
- `@krystalnaroo/ai-chat-react`
- `@krystalnaroo/ai-chat-next`

## What Is Implemented (Up To Now)

- Floating draggable chat button that snaps to browser edges
- Click button to open panel or open a new page
- Full chat UI with text/image/audio messages
- WebSocket protocol aligned to backend docs (`session_config`, `state_update`, `final_text`, `text_response`, `tts_stop`)
- TTS binary playback queue with autoplay-resume prompt
- Voice recording flow (mic permission -> record -> stop -> replay -> send)
- Auto-scroll to bottom on new messages
- Optional merge of multiple `text_response` chunks into one message
- No Tailwind dependency; UI uses built-in SCSS
- Demo apps read WS URL from `.env`

## Install

```sh
yarn add @krystalnaroo/ai-chat-vue3
```

(Use the framework-specific package you need.)

## Quick Usage

Vue 3:

```vue
<template>
  <AiChatWidget url="wss://ezdwg.ezplus.com.tw/ws/audio" />
</template>

<script setup>
import { AiChatWidget } from "@krystalnaroo/ai-chat-vue3";
</script>
```

React:

```jsx
import { AiChatWidget } from "@krystalnaroo/ai-chat-react";

export function ChatPage() {
  return <AiChatWidget url="wss://ezdwg.ezplus.com.tw/ws/audio" />;
}
```

## Widget Behavior

- Floating round button at bottom-right by default
- Drag to move; release to snap to nearest edge
- Click to toggle chat panel (or open new page)
- Status label: `已連線 / 聆聽中 / 思考中 / 播放中 / 喚醒 / 未連線`

## Widget Props

- `url`: Full WebSocket URL (recommended in production)
- `basePath`: WebSocket path (default `/ws`)
- `host`: WebSocket host override
- `port`: WebSocket port override (default current host)
- `openMode`: `panel` or `page`
- `pageUrl`: URL for `page` mode
- `pageTarget`: target for `page` mode (default `_blank`)
- `imageBaseUrl`: prefix for `/static/...` image URLs
- `mergeAgentResponses`: merge multiple `text_response` into a single AI bubble (default `true`)
- `maxRecordSeconds`: max voice recording seconds (default `60`)

## Voice Recording Flow

- Click "語音" -> request mic permission
- Recording UI shows timer + waveform
- Click "停止" -> preview with audio player
- Click "送出" -> send raw PCM (16kHz, 16-bit, mono)
- Click "重新錄音" -> discard current recording

## Autoplay / TTS Playback

- Binary TTS audio is queued and played in order
- If browser blocks autoplay, a "點擊啟用語音" button appears in the header

## Local Dev (Demos)

The demo apps read WS URL from `.env`:

- `apps/vue3/.env` -> `VITE_WS_URL=...`
- `apps/vue2/.env` -> `VITE_WS_URL=...`
- `apps/react/.env` -> `VITE_WS_URL=...`
- `apps/next/.env.local` -> `NEXT_PUBLIC_WS_URL=...`

Run:

```sh
yarn dev:vue3
```

## Protocol Mapping (Implemented)

Incoming:
- `session_config` -> stores `session_id`
- `state_update` -> updates widget status
- `final_text` -> user text bubble
- `text_response` -> AI response bubble (merged if enabled)
- `tts_stop` -> stop queued TTS
- Binary -> TTS audio playback

Outgoing:
- `text_input` -> send user text
- Binary PCM -> send recorded audio

## Styling

The widget ships with built-in SCSS. No Tailwind is required. Ensure your app supports Sass.
