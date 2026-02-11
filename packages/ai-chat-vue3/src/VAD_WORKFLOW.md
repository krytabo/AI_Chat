# AI Chat SDK - 語音與對話流程規格書

本文件詳細描述 `AiChatWidget.vue` 支援的三種對話模式及其 WebSocket 通訊流程、狀態管理與異常處理邏輯。

---

## 1. 文字傳遞模式 (Text Mode)

最基礎的對話模式，使用者透過輸入框發送文字，接收 AI 的文字與語音回覆。

### 觸發流程
1.  **使用者輸入**：在輸入框打字並按下 Enter 或「送出」按鈕。
2.  **前端行為**：
    *   呼叫 `client.sendText(text)`。
    *   本地立即顯示使用者訊息（樂觀更新）。
    *   記錄 `lastSentText` 與 `lastSentTime` 用於去重。
    *   重置 `streamingMessageId = null`。

### WebSocket 協議
*   **發送**：`{ "type": "text_input", "text": "..." }`
*   **接收**：
    *   `text_response` / `llm_delta`：AI 的文字回覆（串流）。
    *   `audio` (Binary)：AI 的語音合成片段。
    *   `text` (final_text)：後端確認的使用者輸入內容（前端需做去重處理）。

### 去重邏輯 (Deduplication)
*   當收到後端的 `text` (final_text) 事件時，檢查內容是否與 `lastSentText` 相同且時間在 5 秒內。
*   若相同，則視為重複回傳，前端忽略不處理。

---

## 2. 手動錄音模式 (Manual Voice Mode)

類似通訊軟體的語音訊息功能，使用者手動控制錄音開始與結束，錄音完成後一次性發送。

### 觸發流程
1.  **開始錄音**：使用者點擊「語音」按鈕。
2.  **錄音中**：前端顯示波形，持續收集麥克風音訊（不發送）。
3.  **停止錄音**：使用者點擊「停止」或達到最大錄音時長。
4.  **發送**：使用者點擊「送出」。

### WebSocket 協議
遵循三步驟協議：
1.  **開始**：發送 `{ "type": "start_capture" }`。
2.  **傳輸**：發送完整的 PCM Binary Data。
3.  **結束**：發送 `{ "type": "stop_capture", "payload": "base64_audio...", "sample_rate": 16000 }`。

### 接收與回饋
*   後端處理完畢後，回傳行為同「文字模式」（`text_response` + `audio`）。
*   前端會在對話框中顯示一個 `[語音訊息]` 的氣泡，並可播放剛錄製的音訊。

---

## 3. 即時語音通話模式 (Real-time Streaming with VAD)

全雙工即時通話，具備打斷 (Barge-in) 與視覺回饋功能。

### 3.1 啟動與結束
*   **啟動**：點擊 Header 的耳機圖示 -> 點擊「開始通話」。
    *   發送 `{ "type": "start_vad" }`。
    *   前端進入 `isVoiceCallActive` 狀態。
    *   啟動麥克風，**持續**串流 PCM 數據（不依賴前端音量閾值）。
    *   啟動視覺特效 (`isListeningEffect = true`)。
*   **結束**：點擊「掛斷」或關閉視窗。
    *   發送 `{ "type": "stop_vad" }`。
    *   停止麥克風與音訊播放。

### 3.2 打斷機制 (Interruption)
當 AI 正在說話時，使用者可透過「說話」或「點擊按鈕」來打斷 AI。

#### 觸發條件
1.  **後端偵測 (VAD)**：後端偵測到使用者語音，發送狀態更新 `{ "state": "LISTENING" }` 或 `{ "state": "AWAKE" }`。
2.  **後端事件**：後端發送 `{ "type": "vad_turn_start" }`。
3.  **手動打斷**：使用者點擊介面上的「打斷」按鈕。

#### 前端行為
當偵測到打斷訊號，且 AI 正在播放音訊或有待播放緩衝時：
1.  **停止播放**：呼叫 `stopAllPlayback()`，立即停止 AudioContext。
2.  **清空緩衝**：清空 `pendingAudioBuffers` 與 `messageAudioQueue`，消除延遲音訊。
3.  **重置串流**：設定 `streamingMessageId = null`，確保下一句 AI 回覆建立新氣泡。
4.  **視覺回饋**：設定 `isListeningEffect = true`，顯示彩虹邊框音波，表示「正在聆聽」。

### 3.3 打斷恢復 (Recovery / Resume)
若後端判定剛才的打斷無效（例如只是噪音），會嘗試恢復對話。

*   **觸發**：收到 `{ "type": "agent_resumed" }` 或 AI 重新發送 `text_response`。
*   **前端行為**：
    *   設定 `isListeningEffect = false` (停止彩虹動畫)。
    *   **文字去重**：在 `handleAgentResponse` 中，檢查新收到的文字片段是否已存在於當前訊息末尾（`message.content.endsWith(...)`）。
        *   若存在：忽略該片段（視為重發）。
        *   若不存在：正常附加。

### 3.4 視覺特效 (Listening Effect)
*   **樣式**：`.ai-chat-panel--listening` (彩虹流動邊框)。
*   **顯示時機**：
    *   剛開始通話等待連線時。
    *   使用者打斷 AI 後，等待後端回應的緩衝期間 (Interrupt Recovery Timeout)。
*   **隱藏時機**：
    *   收到使用者的 `final_text` (表示話講完了)。
    *   收到 AI 的 `text_response` / `llm_delta` (表示 AI 開始回覆)。
    *   收到 `agent_resumed` (表示誤觸恢復)。

---

## 總結：WebSocket 事件清單

| 方向 | 事件類型 (type) | 描述 | 適用模式 |
| :--- | :--- | :--- | :--- |
| **C -> S** | `text_input` | 發送文字訊息 | 文字模式 |
| **C -> S** | `start_capture` | 開始錄音傳輸 | 手動錄音 |
| **C -> S** | `stop_capture` | 結束錄音傳輸 (含 Base64) | 手動錄音 |
| **C -> S** | `start_vad` | 開啟即時通話 (VAD) | 即時通話 |
| **C -> S** | `stop_vad` | 關閉即時通話 | 即時通話 |
| **C -> S** | `user_interrupt` | 手動打斷訊號 | 即時通話 |
| **C -> S** | `(Binary)` | PCM 音訊數據 (16kHz Mono) | 手動錄音 / 即時通話 |
| **S -> C** | `text_response` | AI 文字回覆 (完整/片段) | 所有模式 |
| **S -> C** | `llm_delta` | LLM 文字串流片段 | 所有模式 |
| **S -> C** | `text` | 使用者語音辨識結果 (Final Text) | 語音模式 |
| **S -> C** | `state_update` | 系統狀態更新 (Listening/Thinking...) | 所有模式 |
| **S -> C** | `vad_turn_start` | VAD 偵測到使用者開始說話 | 即時通話 |
| **S -> C** | `agent_resumed` | 打斷無效，AI 恢復說話 | 即時通話 |
| **S -> C** | `(Binary)` | AI 語音合成數據 | 所有模式 |

---

## 4. 會話生命週期管理 (Session Lifecycle)

本章節描述 2026/01/27 版本實作的會話管理機制，完全由前端計時器驅動，確保連線資源的合理分配。

### 4.1 前端自主限時 (Frontend Timers)
系統透過兩個核心計時器來管理會話生命週期：

1.  **會話總時長限時 (Session Timeout)**：預設 10 分鐘 (`sessionTimeout` prop)。
    *   **啟動**：連線成功並進入對話狀態後開始倒數。
    *   **視覺顯示**：在 Header 區域即時顯示剩餘時間 (`10:00` -> `00:00`)。
    *   **到期行為**：時間歸零時，前端主動斷開 WebSocket，並顯示「體驗時間已經到」遮罩。

2.  **閒置偵測限時 (Idle Timeout)**：預設 1 分鐘 (`idleTimeout` prop)。
    *   **偵測範圍**：使用者未進行任何互動（文字輸入、語音錄製、語音通話）。
    *   **智慧判定 (重點)**：系統會自動檢查 AI 狀態。若 AI 正處於「文字生成中」或「語音播放中」，閒置計時器會**自動暫停**。
    *   **重置機制**：任何使用者互動或 AI 結束發話/播放後，計時器會重新開始倒數 1 分鐘。
    *   **到期行為**：閒置滿 1 分鐘時，前端主動斷線並顯示「偵測到您已閒置」遮罩。

### 4.2 斷線處理與遮罩 UI
當觸發上述任一限時條件時：
*   **優雅斷線**：執行斷線時，不會強制切斷正在播放的音訊，確保使用者體驗的完整性。
*   **重連遮罩**：畫面上會浮現灰色半透明遮罩，並提供「重新連線」按鈕。
*   **重連邏輯**：點擊重連後，會清除所有過期狀態、重置計時器，並重新建立連線及發送歡迎訊息。

### 4.3 排隊機制 (Queue Logic) - [前端預留]
此版本已預留排隊介面結構：
*   **Loading 狀態**：當偵測到連線初始化（或未來對接排隊 API）時，可進入 `loading` 模式顯示排隊資訊。
*   **人數判定**：預留邏輯為排隊人數 < 4 人時直接進入，否則維持等待顯示。
