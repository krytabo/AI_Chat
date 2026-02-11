# AI Chat SDK

AI Chat SDK 是一個可長期維護、framework-agnostic 的前端 SDK，提供「可直接使用」的 AI 聊天元件（UI + WebSocket + 音訊播放）。公司內各專案只要安裝對應框架的套件即可使用，不需重寫核心邏輯。

## 專案目標

- 單一核心（WebSocket / Audio / 協議邏輯）
- 各框架只提供薄 UI 包裝，API 行為一致
- 安裝即用

## 專案結構

- `packages/shared`：核心通訊與音訊處理邏輯 (`@krystalnaroo/ai-chat-core`)
- `packages/ai-chat-vue3`：Vue 3 元件
- `packages/ai-chat-vue2`：Vue 2 元件
- `packages/ai-chat-react`：React 元件
- `packages/ai-chat-next`：Next.js 元件（包裝 React）
- `apps/*`：本地 demo 專案

## 套件清單

- `@krystalnaroo/ai-chat-core`
- `@krystalnaroo/ai-chat-vue3`
- `@krystalnaroo/ai-chat-vue2`
- `@krystalnaroo/ai-chat-react`
- `@krystalnaroo/ai-chat-next`

## 目前已完成

- **UI 互動**：
  - 右下角浮動圓形按鈕，可拖曳、四邊磁吸，支援上下抖動動畫（可透過 `fabBounce` 開關）
  - 點擊開啟面板或開新頁
  - 新訊息自動捲到底
  - 不依賴 Tailwind，內建 SCSS
- **訊息功能**：
  - 文字 / 圖片 / 語音訊息 UI
  - 圖片 Lightbox：點擊圖片可放大檢視（支援 URL 與 Base64）
  - 內嵌音訊播放器：每則語音訊息（AI 或使用者）皆有獨立播放與進度顯示
- **通訊協議**：
  - WebSocket 協議對齊後端文件（`session_config` / `state_update` / `final_text` / `text_response` / `tts_stop`）
  - 支援多段 `text_response` 合併成一句（串流顯示）
- **音訊與 TTS**：
  - TTS 二進位播放與自動排隊
  - 智慧連續播放：支援串流音訊不中斷播放
  - 自動播放限制提示（需使用者互動啟用）
  - 關閉面板時即時中斷音訊播放與 WebSocket 連線
- **Live2D 虛擬角色**：
  - 即時嘴型同步（依音量驅動 `ParamMouthOpenY`）
  - 說話時頭部自動穩定（鎖定 `ParamAngleX/Y/Z`、`ParamBodyAngleX`），停止後平滑恢復搖擺
  - 眨眼動畫不受說話狀態影響，始終保持自然眨眼

---

## 📖 使用者操作手冊

### 元件行為
- **懸浮按鈕**：預設在右下角，可拖曳移動，放開後會自動吸附到最近的邊緣。
- **面板切換**：點擊按鈕可打開聊天面板；若設定為 `page` 模式則會開啟新分頁。
- **狀態燈號**：面板標題旁有燈號與文字顯示目前狀態（已連線 / 聆聽中 / 思考中 / 播放中 / 喚醒 / 未連線）。

### 錄音操作流程
1. 點擊「**語音**」按鈕 → 瀏覽器會請求麥克風權限（請允許）。
2. **錄音中**：介面會顯示即時音波圖與錄音時間計時。
3. 點擊「**停止**」→ 錄音結束，進入預覽狀態。
4. **預覽**：點擊播放器可試聽剛剛錄製的內容。
5. 點擊「**送出**」→ 將語音發送給 AI。
6. 或點擊「**重新錄音**」→ 放棄目前錄音，重新開始。

### 訊息互動
- **圖片放大**：點擊對話中的圖片，會開啟全螢幕 Lightbox 檢視。
- **語音重播**：每則語音訊息（包含 AI 回覆與您傳送的錄音）下方都有獨立的播放器，可隨時點擊重播，不會互相干擾。

---

## 🛠️ 開發者技術手冊 (重要！)
這邊是舊版的方式，新版的正確流程在  packages/ai-chat-vue3/src/VAD_WORKFLOW.md 請仔細閱讀，這邊的舊流程可以參考就好

### 1. WebSocket 協議說明

#### 下行訊息 (Server -> Client)
- `session_config`: 設定 Session ID。
- `state_update`: 更新 UI 狀態 (e.g., `LISTENING`, `THINKING`)。
- `final_text`: 顯示使用者的最終辨識文字。
- `text_response`: AI 的文字回覆（可能分段傳送）。
- `tts_stop`: 強制停止目前播放。
- **Binary Message**: AI 的語音包 (Raw PCM 或 WAV)。

#### 上行訊息 (Client -> Server)
- `text_input`: 發送文字訊息。
- **錄音發送 (三步驟協議)**：
  發送錄音時，**必須**嚴格遵守以下順序與格式：

  **Step 1: 開始傳輸**
  注意：此指令**不應**附帶 `session_id`。
  ```json
  { "type": "start_capture" }
  ```

  **Step 2: 傳輸音訊資料**
  發送 WebSocket Binary Message。
  - 格式：Raw PCM
  - 規格：16kHz, 16-bit, Mono (單聲道)

  **Step 3: 結束傳輸**
  注意：此指令**不應**附帶 `session_id`。
  ```json
  {
    "type": "stop_capture",
    "payload": "Base64_Encoded_PCM_Data...",
    "sample_rate": 16000
  }
  ```

### 2. 音訊播放邏輯

我們採用了**無狀態 AudioProcessor** 搭配 **UI 層級的佇列管理**，以解決並行與競態問題。

- **Raw PCM 支援**：`AudioProcessor.js` 已被修改以支援解碼 Raw PCM (16kHz)，這是瀏覽器原生 `decodeAudioData` 不支援的格式。
- **播放行為**：
  - **自動播放**：收到 AI 語音時會自動開始播放。
  - **連續播放**：當一段語音播完時，會自動檢查並播放下一段（如果有的話）。
  - **不打斷機制**：若 AI 正在說話（播放中），新收到的語音包會加入佇列，等待當前片段播完後自動續播，**不會**導致聲音中斷或重頭播放。
  - **手動重播**：使用者手動點擊播放按鈕時，會強制從頭開始播放該訊息的所有音訊。

### 3. Merge 模式與音訊分配

元件行為會根據 `mergeAgentResponses` props 而有顯著不同：

| 模式 | mergeAgentResponses = `false` | mergeAgentResponses = `true` |
| :--- | :--- | :--- |
| **文字顯示** | 每一句回覆建立一個獨立的對話框。 | 多句回覆會「串流」顯示在同一個對話框中（打字機效果）。 |
| **音訊分配** | **FIFO 佇列**：第一個語音包給第一則訊息，第二個給第二則，依此類推。 | **串流附加**：所有收到的語音包都會依序附加到當前正在串流的那則訊息上。 |
| **適用場景** | AI 回覆是多個獨立句子，且語音也是分句傳送時。 | AI 回覆是一整段長文，希望使用者有連續閱讀體驗時。 |

### 4. 圖片處理
- 支援 URL (`/static/...`) 與 Base64 Data URI (`data:image/...`)。
- 圖片點擊後會觸發 Lightbox 顯示，相關邏輯完全內建於 Vue 元件中，不依賴外部套件。

### 5. 面板開關與連線生命週期

#### 關閉面板

當使用者點擊關閉面板時，系統會依序執行以下清理：

1. **`stopAllPlayback()`**：立即停止 `AudioProcessor` 中所有正在播放的音源，並將所有訊息的 `isAudioPlaying` 設為 `false`。
2. **清空音訊佇列**：重置 `pendingAudioBuffers`、`messageAudioQueue`、`streamingMessageId`，避免殘留音訊包在重新開啟後被播放。
3. **重置 AI 狀態**：將 `isAgentSpeaking` 設為 `false`（面板已關閉，回合視為結束）。
4. **`client.disconnect()`**：最後才斷開 WebSocket 連線。

> **注意**：關閉面板時 `messages` 陣列**不會被清空**，歷史對話會保留。

#### 歡迎訊息發送邏輯

歡迎訊息透過 `hasConnectedBefore` 旗標與 `reconnectCount` 區分三種情境，確保不重複發送：

| 情境 | 由誰推送 | 說明 |
| :--- | :--- | :--- |
| **首次載入** | `onMounted` | 元件掛載時推送，面板開啟前就準備好。 |
| **關閉後重新開啟** | `handleConnected` | `hasConnectedBefore=true` 且 `reconnectCount=0` → 推送。 |
| **自動重連（斷線恢復）** | 不推送 | `reconnectCount > 0` → 跳過，對話還在不需重複。 |
| **排隊完成 `session_created`** | 不推送 | 避免與上述來源重複。 |

```javascript
// AiChatWidget.vue — watch(isOpen)
watch(isOpen, async (open) => {
  if (open) {
    client.connect();
  } else {
    stopAllPlayback();
    pendingAudioBuffers = [];
    messageAudioQueue = [];
    streamingMessageId = null;
    isAgentSpeaking = false;
    client.disconnect();
  }
});

// AiChatWidget.vue — handleConnected()
const isAutoReconnect = reconnectCount > 0;
if (hasConnectedBefore && !isAutoReconnect && props.welcomeMessage) {
  pushMessage({ role: 'ai', type: 'text', content: props.welcomeMessage, ... });
}
hasConnectedBefore = true;
```

### 6. Live2D 說話時頭部穩定機制

**問題**：Cubism SDK 內建的 `breath`（呼吸）系統會自動對頭部角度參數做正弦波擺動，導致角色頭部持續搖晃。在 AI 說話時這會分散注意力。

**解法**：使用 `beforeModelUpdate` 事件，在 breath 系統設定完參數之後、`coreModel.update()` 計算頂點之前，將頭部參數平滑鎖定到中心。

- **鎖定參數**：`ParamAngleX`、`ParamAngleY`、`ParamAngleZ`（頭部三軸旋轉）、`ParamBodyAngleX`（身體搖擺）
- **不影響**：`EyeBlink`（眨眼）為獨立系統，不受干涉
- **平滑過渡**：使用 `headLockWeight` 權重漸變，說話時快速鎖定（~0.12s），停止後緩慢釋放（~0.55s）

```
更新管線時序：
  Motion → Eye Blink → Breath (設定頭部搖擺值)
  → Physics → Pose
  → beforeModelUpdate (覆蓋頭部參數為 0)
  → coreModel.update() (用覆蓋後的值計算頂點)
```

> **注意**：不可使用 `app.ticker.add()` 來覆蓋頭部參數，因為 pixi-live2d-display 的模型更新發生在 `_render` 階段，ticker 設定的值會被 breath 系統覆蓋。必須使用 `model.internalModel.on('beforeModelUpdate')` 才能在正確的時機介入。

---

## 安裝與使用

### 安裝

```sh
yarn add @krystalnaroo/ai-chat-vue3
```

### 快速使用 (懸浮按鈕模式)

```vue
<template>
  <AiChatWidget url="wss://ezdwg.ezplus.com.tw/ws/audio" />
</template>

<script setup>
import { AiChatWidget } from "@krystalnaroo/ai-chat-vue3";
</script>
```

### 進階用法：獨立頁面模式 (openMode="page")

若您希望點擊按鈕後開啟一個**獨立的聊天頁面**，而不是展開面板：

1. **Host App 設定**：您需要在您的專案中建立一個路由（例如 `/ai-chat`），並在該頁面使用 `layout="fullscreen"` 的元件。

   ```vue
   <!-- views/AiChatPage.vue -->
   <template>
     <!-- layout="fullscreen" 會隱藏懸浮按鈕並全螢幕顯示面板 -->
     <AiChatWidget 
       url="wss://..." 
       layout="fullscreen" 
     />
   </template>
   ```

2. **首頁設定**：在首頁的懸浮按鈕中，設定 `openMode` 與 `pageUrl`。

   ```vue
   <!-- App.vue -->
   <template>
     <AiChatWidget 
       url="wss://..." 
       openMode="page" 
       pageUrl="/ai-chat" 
     />
   </template>
   ```

### 元件 Props

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `url` | String | - | 完整 WebSocket URL（推薦）。 |
| `basePath` | String | `/ws` | WebSocket path。 |
| `openMode` | String | `panel` | `panel` (展開面板) 或 `page` (開新頁)。 |
| `pageUrl` | String | `/ai-chat` | 當 `openMode="page"` 時要開啟的 URL。 |
| `pageTarget` | String | `_blank` | 開啟新頁的 target (e.g. `_self`, `_blank`)。 |
| `layout` | String | `floating` | `floating` (懸浮按鈕 + 面板) 或 `fullscreen` (僅全螢幕面板)。 |
| `imageBaseUrl` | String | ... | 圖片前綴 URL。 |
| `mergeAgentResponses` | Boolean | `true` | 是否開啟串流合併模式。 |
| `maxRecordSeconds` | Number | `60` | 錄音上限秒數。 |
| `fabBounce` | Boolean | `true` | 懸浮按鈕是否啟用上下抖動動畫。 |

### 元件 Slots

可透過 Vue Slots 自定義部分 UI 內容：

| Slot Name | 說明 | 預設內容 |
| :--- | :--- | :--- |
| `fab-label` | 懸浮按鈕上的文字 | `AI` |
| `header-title` | 聊天面板頂部的標題 | `AI Chat` |

範例：
```html
<AiChatWidget ...>
  <template #fab-label>
    <span>客服</span>
  </template>
  <template #header-title>
    智慧助理
  </template>
</AiChatWidget>
```

## 本地開發

Demo 透過 `.env` 指定 WS URL：

- `apps/vue3/.env` → `VITE_WS_URL=...`

執行：

```sh
yarn dev:vue3
```
