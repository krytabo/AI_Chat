# 語音 AI 智能助理：前端通訊與界面設計規範 (V1.0)

本文件專為前端網頁設計師編寫，旨在將後端語音 AI 的複雜邏輯轉換為可視化的 UI 組件規範。

---

## 1. 系統核心流程
本系統是一個即時語音交互助理，通訊依賴 **WebSocket**。其核心生命週期如下：
1. **待機 (Idle)**：等待喚醒。
2. **喚醒 (Wake Word)**：系統聽候指令。
3. **辨識 (STT)**：將用戶語音轉為文字。
4. **工具執行 (Tool Calling)**：AI 正在查詢知識庫或控制設備。
5. **回應 (Agent Response)**：AI 生成文字與圖片，並同步語音輸出。

---

## 2. 對話框狀態與 UI 規範

### A. 用戶框 (User Bubble)
*   **顏色**：綠色系列 (例：`bg-green-100`)
*   **觸發訊號**：`stt_final`
*   **數據格式**：
    ```json
    { "type": "stt_final", "text": "查詢數位雙生的內容" }
    ```

### B. 工具框 (Tool/System Bubble) - **重要：Tool Calling**
*   **顏色**：橙色或黃色邊框 (例：`bg-orange-50`，邊框建議使用虛線 `border-dashed`)
*   **用途**：顯示 AI 正在執行的後台任務。
*   **數據格式**：
    ```json
    {
      "type": "trace",
      "step": "tool_execution",
      "status": "start",
      "tool": "query_knowledge_base",
      "args": { "query": "數位雙生" }
    }
    ```
*   **設計建議**：顯示「🔧 正在搜尋知識庫...」，讓用戶知道系統正在運作。

### C. AI 回應框 (Agent Bubble)
*   **顏色**：藍色系列 (例：`bg-blue-100`)
*   **用途**：顯示 AI 的回答，可能包含文字與圖片。
*   **關鍵數據**：
    *   **文字流 (LLM Delta)**：打字機效果。
        ```json
        { "type": "llm_delta", "content": "數位雙生..." }
        ```
    *   **附件 (Artifacts)**：渲染圖片組件。
        ```json
        {
          "type": "agent_response",
          "content": "這是相關圖片：",
          "artifacts": [
            { "type": "image", "url": "/static/images/xyz.jpeg", "caption": "說明" }
          ]
        }
        ```

---

## 3. 全域 UI 狀態機

| 狀態 | 觸發訊號 | 前端表現建議 |
| :--- | :--- | :--- |
| **聽取中** | `wake_word_detected` | 麥克風圖示發光、邊框呼吸燈、音量波形。 |
| **思考中** | `stt_final` 之後 | AI 對話框出現 `...` 跳動動畫。 |
| **播放中** | `tts_start` | 對話框顯示音頻播放圖示，文字同步滾動。 |

---

## 4. 技術細節與資源
*   **圖片 URL 補全**：後端回傳 `/static/images/...`。前端需自動拼接為 `https://ezdwg.ezplus.com.tw/static/images/...`。
*   **WebSocket 端點**：`wss://ezdwg.ezplus.com.tw/ws`。
*   **異常處理**：收到 `type: "error"` 時，請以紅色警示框或 Toast 提示。

---
*文件產生日期：2026-01-13*
