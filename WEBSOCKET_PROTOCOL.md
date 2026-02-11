# 前後端通訊協議與欄位格式文件 (V1.0)

本文件整理了 `ORA+ollama+ADK` 系統中前端 (HTML/JS) 與後端 (FastAPI WebSocket) 之間的通訊邏輯與資料格式。

---

## 1. 連線端點 (Endpoints)

| 端點類型 | URL | 說明 |
| :--- | :--- | :--- |
| **主要語音通訊** | `ws://<host>:8000/ws/audio` | 負責音訊串流、對話狀態、文字與 TTS 傳輸。 |
| **監控儀表板** | `ws://<host>:8000/ws/monitor` | 單向廣播，用於顯示後端除錯資訊 (STT, LLM, Tool 使用狀況)。 |

---

## 2. 上行傳輸 (Client -> Server)

前端主要傳送 **原始音訊** 或 **控制指令**。

### 2.1 音訊串流 (Binary)
- **格式**: `Raw PCM Bytes`
- **參數**: 16kHz, 16-bit, Mono (單聲道)。
- **邏輯**: 後端持續接收並進行 VAD 偵測與喚醒詞識別。

### 2.2 控制與文字訊息 (JSON)
| 類型 | 結構範例 | 說明 |
| :--- | :--- | :--- |
| **文字輸入** | `{"type": "text_input", "text": "你好"}` | 模擬語音輸入，直接觸發 LLM 思考。 |
| **音訊封裝** | `{"type": "audio_frame", "payload": "Base64...", "sample_rate": 16000}` | (選用) 當無法傳送二進位資料時使用。 |

---

## 3. 下行傳輸 (Server -> Client)

### 3.1 狀態更新 (State Update)
用於控制 UI 互動邏輯（如燈號、動畫）。
```json
{
  "type": "state",
  "state": "LISTENING", 
  "session_id": "uuid-string"
}
```
- **`state` 類型**: `LISTENING`, `THINKING`, `SPEAKING`, `AWAKE`。

### 3.2 文字轉錄 (Text Transcript)
```json
{
  "type": "text",
  "role": "final",
  "source": "llm",
  "text": "你好，有什麼我可以幫你的？",
  "session_id": "uuid-string"
}
```
- **`source` 邏輯**:
  - `stt`: 使用者語音轉文字。
  - `text`: 使用者手動輸入文字。
  - `llm`: AI 生成的回應。
  - `wake`: 偵測到的喚醒詞。
- **`role` 邏輯**: `partial` (中間結果) 或 `final` (最終結果)。

### 3.3 音訊播放 (TTS Audio)
- **格式**: `Binary Message` (Raw WAV Bytes)
- **邏輯**: 前端收到後應立即解碼並放入播放佇列。

### 3.4 播放控制 (TTS Control)
- **停止指令**: `{"type": "tts_stop"}`
- **邏輯**: 當使用者插話時，通知前端立即中斷當前音訊播放。

---

## 4. 監控廣播 (Server -> Monitor)

專用 `/ws/monitor` 廣播格式，用於開發者除錯。
```json
{
  "type": "monitor_update",
  "timestamp": "HH:MM:SS",
  "session_id": "uuid-string",
  "source": "stt",
  "text": "..."
}
```
- **`source` 擴充**: 包含 `tool` 類型，顯示工具呼叫細節。

---

## 5. 異常處理 (Error Handling)
```json
{
  "type": "error",
  "code": "STT_ERROR",
  "message": "Detailed error description"
}
```
