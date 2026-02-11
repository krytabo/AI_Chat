import { EventEmitter } from "./events/EventEmitter.js";
import { createWebSocket } from "./ws/createWebSocket.js";
import { isNonEmptyBuffer, toArrayBuffer } from "./audio/audioProcessor.js";

export class VoiceAgentClient {
  constructor(options = {}) {
    this.options = options;
    this.ws = undefined;
    this.emitter = new EventEmitter();
    this.state = "idle";
    this.sessionId = null;
  }

  connect() {
    if (this.state === "connecting" || this.state === "connected") {
      return;
    }

    this.setState("connecting");
    this.ws = createWebSocket({
      url: this.options.url,
      basePath: this.options.basePath,
      host: this.options.host,
      port: this.options.port,
    });
    this.ws.binaryType = "arraybuffer";

    this.ws.addEventListener("open", () => {
      this.setState("connected");
      this.emitter.emit("connected", undefined);
    });

    this.ws.addEventListener("close", (event) => {
      this.setState("disconnected");
      this.emitter.emit("disconnected", event);
    });

    this.ws.addEventListener("message", (event) => {
      if (event.data instanceof ArrayBuffer) {
        this.emitter.emit("audio", event.data);
        return;
      }

      if (typeof event.data === "string") {
        this.handleJsonMessage(event.data);
        return;
      }

      if (event.data instanceof Blob) {
        event.data.arrayBuffer().then((buffer) => {
          this.emitter.emit("audio", buffer);
        });
      }
    });

    this.ws.addEventListener("error", (event) => {
      this.emitter.emit("error", event);
    });
  }

  disconnect() {
    if (!this.ws) {
      return;
    }
    this.ws.close();
    this.ws = undefined;
    this.setState("disconnected");
  }

  sendJSON(payload, attachSessionId = true) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    if (attachSessionId && this.sessionId && typeof payload === 'object') {
      payload.session_id = this.sessionId;
    }
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (error) {
      console.error("Failed to send JSON:", error);
      return false;
    }
  }

  sendText(text) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    if (!text || typeof text !== "string") {
      return;
    }

    const payload = {
      type: "text_input",
      text,
    };

    if (this.sessionId) {
      payload.session_id = this.sessionId;
    }

    this.ws.send(JSON.stringify(payload));
  }

  sendAudio(chunk) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    const buffer = toArrayBuffer(chunk);
    if (!isNonEmptyBuffer(buffer)) {
      return false;
    }
    try {
      this.ws.send(buffer);
      return true;
    } catch (error) {
      console.error("Failed to send audio:", error);
      return false;
    }
  }

  sendAudioFrameBase64(base64Payload, sampleRate = 16000) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    if (!base64Payload) {
      return false;
    }
    const payload = {
      type: "audio_frame",
      payload: base64Payload,
      sample_rate: sampleRate,
    };
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (error) {
      console.error("Failed to send audio frame:", error);
      return false;
    }
  }

  sendImage(dataUrl) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    if (typeof dataUrl !== "string" || dataUrl.length === 0) {
      return;
    }
    const payload = JSON.stringify({ type: "image", dataUrl });
    this.ws.send(payload);
  }

  on(event, handler) {
    this.emitter.on(event, handler);
  }

  off(event, handler) {
    this.emitter.off(event, handler);
  }

  getState() {
    return this.state;
  }

  setState(state) {
    this.state = state;
    this.emitter.emit("state", state);
  }

  handleJsonMessage(raw) {
    const payload = this.parseJsonMessage(raw);
    if (!payload || !payload.type) {
      this.emitter.emit("text", raw);
      return;
    }

    if (payload.session_id) {
      this.sessionId = payload.session_id;
    }
    if (payload.type === "session_config" && payload.session_id) {
      this.sessionId = payload.session_id;
      this.emitter.emit("session_config", payload);
      return;
    }

    switch (payload.type) {
      case "state_update":
        this.emitter.emit("state_update", payload.data ?? payload);
        break;
      case "state":
        this.emitter.emit("state_update", payload);
        break;
      case "final_text":
        this.emitter.emit("text", payload.data ?? payload);
        break;
      case "text":
        this.emitter.emit("text", payload);
        break;
      case "trace":
        this.emitter.emit("trace", payload);
        break;
      case "llm_delta":
        this.emitter.emit("llm_delta", payload);
        break;
      case "text_response":
        this.emitter.emit("agent_response", {
          content: payload.data?.text ?? payload.text ?? "",
          artifacts: payload.data?.artifacts ?? payload.artifacts ?? [],
        });
        break;
      case "agent_response":
        this.emitter.emit("agent_response", payload);
        break;
      case "tts_stop":
        this.emitter.emit("tts_stop", payload);
        break;
      case "vad_turn_start":
        this.emitter.emit("vad_turn_start", payload);
        break;
      case "agent_resumed":
        this.emitter.emit("agent_resumed", payload);
        break;
      case "queue_update":
        this.emitter.emit("queue_update", payload);
        break;
      case "session_created":
        this.emitter.emit("session_created", payload);
        break;
      case "text_response_end":
        this.emitter.emit("text_response_end", payload);
        break;
      case "error":
        this.emitter.emit("error", payload);
        break;
      default:
        this.emitter.emit("text", payload);
        break;
    }
  }

  parseJsonMessage(raw) {
    try {
      return JSON.parse(raw);
    } catch (error) {
      return null;
    }
  }
}
