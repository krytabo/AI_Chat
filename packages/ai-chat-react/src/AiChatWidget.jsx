import { useEffect, useMemo, useRef, useState } from "react";
import { VoiceAgentClient } from "@krystalnaroo/ai-chat-core";
import "./styles.scss";

const buttonSize = 56;
const panelSize = { width: 360, height: 520 };
const gap = 12;

export function AiChatWidget({
  basePath = "/ws",
  url = "",
  host = "",
  port = null,
  openMode = "panel",
  pageUrl = "/ai-chat",
  pageTarget = "_blank",
  imageBaseUrl = "https://ezdwg.ezplus.com.tw",
  mergeAgentResponses = true,
  maxRecordSeconds = 60
}) {
  const client = useMemo(
    () =>
      new VoiceAgentClient({
        basePath,
        url: url || undefined,
        host: host || undefined,
        port: port ?? undefined
      }),
    [basePath, url, host, port]
  );
  const [uiState, setUiState] = useState("IDLE");
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [snappedEdge, setSnappedEdge] = useState("right");
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [isRecording, setIsRecording] = useState(false);
  const [recordTime, setRecordTime] = useState(0);
  const [waveLevel, setWaveLevel] = useState(10);
  const [recordedUrl, setRecordedUrl] = useState("");
  const [recordedPcm, setRecordedPcm] = useState(null);
  const [needsAudioResume, setNeedsAudioResume] = useState(false);
  const objectUrls = useRef(new Set());
  const bodyRef = useRef(null);
  const positionRef = useRef(position);
  const viewportRef = useRef(viewport);
  const openModeRef = useRef(openMode);
  const pageUrlRef = useRef(pageUrl);
  const pageTargetRef = useRef(pageTarget);
  const audioContextRef = useRef(null);
  const nextPlayTimeRef = useRef(0);
  const activeLlmIdRef = useRef(null);
  const activeUserIdRef = useRef(null);
  const lastSentRef = useRef({ text: "", at: 0 });
  const pendingAgentRef = useRef({ text: "", artifacts: [] });
  const dragRef = useRef({
    dragging: false,
    moved: false,
    start: { x: 0, y: 0 },
    pos: { x: 0, y: 0 }
  });
  const recordStreamRef = useRef(null);
  const recordProcessorRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordTimerRef = useRef(null);

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const setPositionSafe = (next) => {
    positionRef.current = next;
    setPosition(next);
  };

  const updateViewport = () => {
    const next = { width: window.innerWidth, height: window.innerHeight };
    viewportRef.current = next;
    setViewport(next);
    setPositionSafe({
      x: clamp(positionRef.current.x, 0, next.width - buttonSize),
      y: clamp(positionRef.current.y, 0, next.height - buttonSize)
    });
  };

  const snapToEdge = (pos = positionRef.current, size = viewportRef.current) => {
    const leftDist = pos.x;
    const rightDist = size.width - (pos.x + buttonSize);
    const topDist = pos.y;
    const bottomDist = size.height - (pos.y + buttonSize);
    const minDist = Math.min(leftDist, rightDist, topDist, bottomDist);

    if (minDist === leftDist) {
      setPositionSafe({ x: 0, y: pos.y });
      setSnappedEdge("left");
      return;
    }
    if (minDist === rightDist) {
      setPositionSafe({ x: size.width - buttonSize, y: pos.y });
      setSnappedEdge("right");
      return;
    }
    if (minDist === topDist) {
      setPositionSafe({ x: pos.x, y: 0 });
      setSnappedEdge("top");
      return;
    }
    setPositionSafe({ x: pos.x, y: size.height - buttonSize });
    setSnappedEdge("bottom");
  };

  const pushMessage = (role, type, content) => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setMessages((prev) => [...prev, { id, role, type, content }]);
    return id;
  };

  const appendToMessage = (id, chunk) => {
    setMessages((prev) =>
      prev.map((message) =>
        message.id === id ? { ...message, content: `${message.content}${chunk}` } : message
      )
    );
  };

  const normalizeImageUrl = (inputUrl) => {
    if (!inputUrl) {
      return inputUrl;
    }
    if (inputUrl.startsWith("/static/")) {
      return `${imageBaseUrl}${inputUrl}`;
    }
    return inputUrl;
  };

  const ensureAudioContext = async () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioContextRef.current.state === "suspended") {
      try {
        await audioContextRef.current.resume();
      } catch (error) {
        setNeedsAudioResume(true);
        return false;
      }
    }
    if (audioContextRef.current.state !== "running") {
      setNeedsAudioResume(true);
      return false;
    }
    setNeedsAudioResume(false);
    return true;
  };

  const scheduleAudio = async (buffer) => {
    const ready = await ensureAudioContext();
    if (!ready) {
      return;
    }
    const decoded = await audioContextRef.current.decodeAudioData(buffer.slice(0));
    const now = audioContextRef.current.currentTime;
    if (nextPlayTimeRef.current < now) {
      nextPlayTimeRef.current = now + 0.01;
    }
    const source = audioContextRef.current.createBufferSource();
    source.buffer = decoded;
    source.connect(audioContextRef.current.destination);
    source.start(nextPlayTimeRef.current);
    nextPlayTimeRef.current += decoded.duration;
  };

  const stopTts = () => {
    nextPlayTimeRef.current = 0;
  };

  const activateAudio = async () => {
    await ensureAudioContext();
    setNeedsAudioResume(false);
  };

  const downsampleBuffer = (buffer, sampleRate, outRate) => {
    if (outRate === sampleRate) {
      return buffer;
    }
    const ratio = sampleRate / outRate;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Float32Array(newLength);
    let offset = 0;
    for (let i = 0; i < result.length; i += 1) {
      const nextOffset = Math.round((i + 1) * ratio);
      let sum = 0;
      let count = 0;
      for (let j = offset; j < nextOffset && j < buffer.length; j += 1) {
        sum += buffer[j];
        count += 1;
      }
      result[i] = sum / count;
      offset = nextOffset;
    }
    return result;
  };

  const floatTo16BitPCM = (input) => {
    const output = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const s = Math.max(-1, Math.min(1, input[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return output;
  };

  const buildWavBlob = (pcm16, sampleRate) => {
    const buffer = new ArrayBuffer(44 + pcm16.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset, text) => {
      for (let i = 0; i < text.length; i += 1) {
        view.setUint8(offset + i, text.charCodeAt(i));
      }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + pcm16.length * 2, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, pcm16.length * 2, true);

    let offset = 44;
    pcm16.forEach((sample) => {
      view.setInt16(offset, sample, true);
      offset += 2;
    });

    return new Blob([view], { type: "audio/wav" });
  };

  const resetRecording = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      objectUrls.current.delete(recordedUrl);
    }
    setRecordedUrl("");
    setRecordedPcm(null);
    recordChunksRef.current = [];
    setRecordTime(0);
    setWaveLevel(10);
  };

  const startRecording = async () => {
    if (isRecording) {
      return;
    }
    resetRecording();
    await ensureAudioContext();
    recordStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = audioContextRef.current.createMediaStreamSource(recordStreamRef.current);
    recordProcessorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
    source.connect(recordProcessorRef.current);
    recordProcessorRef.current.connect(audioContextRef.current.destination);
    recordChunksRef.current = [];
    setRecordTime(0);
    setWaveLevel(10);
    setIsRecording(true);

    recordProcessorRef.current.onaudioprocess = (event) => {
      if (!isRecording) {
        return;
      }
      const input = event.inputBuffer.getChannelData(0);
      const downsampled = downsampleBuffer(input, audioContextRef.current.sampleRate, 16000);
      const pcm = floatTo16BitPCM(downsampled);
      recordChunksRef.current.push(pcm);

      let sum = 0;
      for (let i = 0; i < input.length; i += 1) {
        sum += input[i] * input[i];
      }
      const rms = Math.sqrt(sum / input.length);
      setWaveLevel(Math.min(100, Math.max(10, rms * 220)));
    };

    recordTimerRef.current = setInterval(() => {
      setRecordTime((prev) => {
        const next = prev + 1;
        if (next >= maxRecordSeconds) {
          stopRecording();
        }
        return next;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (!isRecording) {
      return;
    }
    setIsRecording(false);
    if (recordProcessorRef.current) {
      recordProcessorRef.current.disconnect();
      recordProcessorRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((track) => track.stop());
      recordStreamRef.current = null;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }

    const totalLength = recordChunksRef.current.reduce((sum, chunk) => sum + chunk.length, 0);
    const pcm = new Int16Array(totalLength);
    let offset = 0;
    recordChunksRef.current.forEach((chunk) => {
      pcm.set(chunk, offset);
      offset += chunk.length;
    });

    setRecordedPcm(pcm);
    const wavBlob = buildWavBlob(pcm, 16000);
    const urlObject = URL.createObjectURL(wavBlob);
    objectUrls.current.add(urlObject);
    setRecordedUrl(urlObject);
  };

  const sendRecording = () => {
    if (!recordedPcm) {
      return;
    }
    client.sendAudio(recordedPcm.buffer);
    resetRecording();
  };

  useEffect(() => {
    openModeRef.current = openMode;
    pageUrlRef.current = pageUrl;
    pageTargetRef.current = pageTarget;
  }, [openMode, pageUrl, pageTarget]);

  useEffect(() => {
    updateViewport();
    setPositionSafe({
      x: Math.max(window.innerWidth - buttonSize - 24, 0),
      y: Math.max(window.innerHeight - buttonSize - 24, 0)
    });
    setSnappedEdge("right");
    snapToEdge();

    const handleResize = () => updateViewport();
    const handlePointerMove = (event) => {
      if (!dragRef.current.dragging) {
        return;
      }
      const dx = event.clientX - dragRef.current.start.x;
      const dy = event.clientY - dragRef.current.start.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        dragRef.current.moved = true;
      }
      setPositionSafe({
        x: clamp(dragRef.current.pos.x + dx, 0, viewportRef.current.width - buttonSize),
        y: clamp(dragRef.current.pos.y + dy, 0, viewportRef.current.height - buttonSize)
      });
    };

    const handlePointerUp = () => {
      if (!dragRef.current.dragging) {
        return;
      }
      dragRef.current.dragging = false;
      if (dragRef.current.moved) {
        snapToEdge();
      } else if (openModeRef.current === "page") {
        window.open(pageUrlRef.current, pageTargetRef.current);
      } else {
        ensureAudioContext().catch(() => {});
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  useEffect(() => {
    const flushAgentResponse = () => {
      if (pendingAgentRef.current.text) {
        pushMessage("ai", "text", pendingAgentRef.current.text);
      }
      if (pendingAgentRef.current.artifacts.length) {
        pendingAgentRef.current.artifacts.forEach((artifact) => {
          if (artifact.type === "image" && artifact.url) {
            pushMessage("ai", "image", normalizeImageUrl(artifact.url));
          }
        });
      }
      pendingAgentRef.current = { text: "", artifacts: [] };
    };

    const handleStateUpdate = (payload) => {
      if (payload?.state) {
        setUiState(payload.state);
        if (payload.state === "LISTENING" && mergeAgentResponses) {
          flushAgentResponse();
        }
      }
    };

    const handleText = (payload) => {
      if (!payload || typeof payload.text !== "string") {
        return;
      }

      if (payload.source === "wake") {
        pushMessage("system", "wake", payload.text);
        return;
      }

      if (payload.source === "stt" || payload.source === "text") {
        if (
          payload.source === "text" &&
          payload.role !== "partial" &&
          payload.text === lastSentRef.current.text &&
          Date.now() - lastSentRef.current.at < 8000
        ) {
          return;
        }
        if (payload.role === "partial") {
          if (!activeUserIdRef.current) {
            activeUserIdRef.current = pushMessage("user", "text", payload.text);
          } else {
            appendToMessage(activeUserIdRef.current, payload.text);
          }
          return;
        }
        activeUserIdRef.current = null;
        pushMessage("user", "text", payload.text);
        return;
      }

      if (payload.source === "llm") {
        if (payload.role === "partial") {
          if (!activeLlmIdRef.current) {
            activeLlmIdRef.current = pushMessage("ai", "text", payload.text);
          } else {
            appendToMessage(activeLlmIdRef.current, payload.text);
          }
          return;
        }
        activeLlmIdRef.current = null;
        pushMessage("ai", "text", payload.text);
      }
    };

    const handleTrace = (payload) => {
      const tool = payload?.tool || "tool";
      const args = payload?.args ? JSON.stringify(payload.args, null, 2) : "";
      const content = args ? `${tool}\n${args}` : tool;
      pushMessage("system", "tool", content);
    };

    const handleLlmDelta = (payload) => {
      const chunk = payload?.content;
      if (!chunk) {
        return;
      }
      if (!activeLlmIdRef.current) {
        activeLlmIdRef.current = pushMessage("ai", "text", chunk);
        return;
      }
      appendToMessage(activeLlmIdRef.current, chunk);
    };

    const handleAgentResponse = (payload) => {
      if (!mergeAgentResponses) {
        if (payload?.content) {
          pushMessage("ai", "text", payload.content);
        }
        if (Array.isArray(payload?.artifacts)) {
          payload.artifacts.forEach((artifact) => {
            if (artifact.type === "image" && artifact.url) {
              pushMessage("ai", "image", normalizeImageUrl(artifact.url));
            }
          });
        }
        return;
      }
      if (payload?.content) {
        pendingAgentRef.current.text += payload.content;
      }
      if (Array.isArray(payload?.artifacts)) {
        payload.artifacts.forEach((artifact) => {
          if (artifact.type === "image" && artifact.url) {
            pendingAgentRef.current.artifacts.push(artifact);
          }
        });
      }
    };

    const handleAudio = (buffer) => {
      scheduleAudio(buffer).catch(() => {});
    };

    const handleDisconnected = () => {
      setUiState("DISCONNECTED");
    };

    const handleConnected = () => {
      setUiState((prev) => (prev === "IDLE" ? "CONNECTED" : prev));
    };

    client.on("state_update", handleStateUpdate);
    client.on("text", handleText);
    client.on("trace", handleTrace);
    client.on("llm_delta", handleLlmDelta);
    client.on("agent_response", handleAgentResponse);
    client.on("audio", handleAudio);
    client.on("tts_stop", stopTts);
    client.on("disconnected", handleDisconnected);
    client.on("connected", handleConnected);
    client.connect();

    return () => {
      client.disconnect();
      client.off("state_update", handleStateUpdate);
      client.off("text", handleText);
      client.off("trace", handleTrace);
      client.off("llm_delta", handleLlmDelta);
      client.off("agent_response", handleAgentResponse);
      client.off("audio", handleAudio);
      client.off("tts_stop", stopTts);
      client.off("disconnected", handleDisconnected);
      client.off("connected", handleConnected);
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrls.current.clear();
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
      }
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [client, mergeAgentResponses, maxRecordSeconds]);

  useEffect(() => {
    if (!bodyRef.current || !isOpen) {
      return;
    }
    bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [messages, isOpen]);

  const statusLabelMap = {
    CONNECTED: "已連線",
    LISTENING: "聆聽中",
    THINKING: "思考中",
    SPEAKING: "播放中",
    AWAKE: "喚醒",
    DISCONNECTED: "未連線",
    IDLE: "待機"
  };

  const statusLabel = statusLabelMap[uiState] || "待機";

  const sendTextMessage = () => {
    const text = inputText.trim();
    if (!text) {
      return;
    }
    stopTts();
    client.sendText(text);
    pushMessage("user", "text", text);
    lastSentRef.current = { text, at: Date.now() };
    setInputText("");
  };

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl === "string") {
        client.sendImage(dataUrl);
        pushMessage("user", "image", dataUrl);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const bubbleClass = (message) => {
    if (message.type === "tool") {
      return "ai-chat-bubble--tool";
    }
    if (message.type === "wake") {
      return "ai-chat-bubble--wake";
    }
    return message.role === "user" ? "ai-chat-bubble--user" : "ai-chat-bubble--ai";
  };

  const fabStyle = {
    left: `${position.x}px`,
    top: `${position.y}px`
  };

  let panelLeft = position.x + buttonSize + gap;
  let panelTop = position.y + buttonSize + gap;

  if (snappedEdge === "left") {
    panelLeft = position.x + buttonSize + gap;
    panelTop = clamp(
      position.y - panelSize.height / 2 + buttonSize / 2,
      16,
      viewport.height - panelSize.height - 16
    );
  } else if (snappedEdge === "right") {
    panelLeft = position.x - panelSize.width - gap;
    panelTop = clamp(
      position.y - panelSize.height / 2 + buttonSize / 2,
      16,
      viewport.height - panelSize.height - 16
    );
  } else if (snappedEdge === "top") {
    panelTop = position.y + buttonSize + gap;
    panelLeft = clamp(
      position.x - panelSize.width / 2 + buttonSize / 2,
      16,
      viewport.width - panelSize.width - 16
    );
  } else if (snappedEdge === "bottom") {
    panelTop = position.y - panelSize.height - gap;
    panelLeft = clamp(
      position.x - panelSize.width / 2 + buttonSize / 2,
      16,
      viewport.width - panelSize.width - 16
    );
  }

  const panelStyle = {
    left: `${panelLeft}px`,
    top: `${panelTop}px`
  };

  const formattedRecordTime = `${String(Math.floor(recordTime / 60)).padStart(2, "0")}:${String(
    recordTime % 60
  ).padStart(2, "0")}`;

  return (
    <div className="ai-chat-root">
      <button
        className="ai-chat-fab"
        style={fabStyle}
        type="button"
        onPointerDown={(event) => {
          dragRef.current.dragging = true;
          dragRef.current.moved = false;
          dragRef.current.start = { x: event.clientX, y: event.clientY };
          dragRef.current.pos = { ...positionRef.current };
        }}
      >
        <span className="ai-chat-fab-label">AI</span>
      </button>

      {isOpen && (
        <section className="ai-chat-panel" style={panelStyle}>
          <header className="ai-chat-header">
            <div>
              <h2 className="ai-chat-title">AI Chat</h2>
              <p className="ai-chat-status">{statusLabel}</p>
            </div>
            {needsAudioResume && (
              <button type="button" className="ai-chat-audio-alert" onClick={activateAudio}>
                點擊啟用語音
              </button>
            )}
            <span
              className={`ai-chat-status-dot ${
                uiState !== "DISCONNECTED" ? "ai-chat-status-dot--on" : "ai-chat-status-dot--off"
              }`}
            ></span>
          </header>

          <main className="ai-chat-body" ref={bodyRef}>
            <div className="ai-chat-list">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`ai-chat-item ${
                    message.role === "user"
                      ? "ai-chat-item--user"
                      : message.role === "system"
                        ? "ai-chat-item--system"
                        : "ai-chat-item--ai"
                  }`}
                >
                  <div className={`ai-chat-bubble ${bubbleClass(message)}`}>
                    {message.type === "text" && message.content}
                    {message.type === "image" && (
                      <img src={message.content} alt="image" className="ai-chat-image" />
                    )}
                    {message.type === "audio" && <audio src={message.content} controls className="ai-chat-audio" />}
                    {message.type === "tool" && (
                      <div>
                        <div className="ai-chat-meta ai-chat-meta--tool">Tool</div>
                        <div className="ai-chat-meta-text">{message.content}</div>
                      </div>
                    )}
                    {message.type === "wake" && (
                      <div>
                        <div className="ai-chat-meta ai-chat-meta--wake">Wake Word</div>
                        <div className="ai-chat-wake-text">{message.content}</div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </main>

          <footer className="ai-chat-footer">
            <div className="ai-chat-controls">
              <input
                value={inputText}
                onChange={(event) => setInputText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    sendTextMessage();
                  }
                }}
                type="text"
                placeholder="輸入訊息..."
                className="ai-chat-input"
              />
              <button type="button" className="ai-chat-send" onClick={sendTextMessage}>
                送出
              </button>
              <label className="ai-chat-upload">
                圖片
                <input type="file" accept="image/*" className="ai-chat-upload-input" onChange={handleImageUpload} />
              </label>
              <div className="ai-chat-audio-controls">
                {!isRecording && !recordedUrl && (
                  <button type="button" className="ai-chat-audio-btn" onClick={startRecording}>
                    語音
                  </button>
                )}
                {isRecording && (
                  <div className="ai-chat-recording">
                    <div className="ai-chat-wave">
                      <span className="ai-chat-wave-bar" style={{ width: `${waveLevel}%` }}></span>
                    </div>
                    <span className="ai-chat-record-time">{formattedRecordTime}</span>
                    <button type="button" className="ai-chat-audio-btn ai-chat-audio-btn--stop" onClick={stopRecording}>
                      停止
                    </button>
                  </div>
                )}
                {recordedUrl && (
                  <div className="ai-chat-recorded">
                    <audio src={recordedUrl} controls className="ai-chat-audio" />
                    <button type="button" className="ai-chat-audio-btn" onClick={resetRecording}>
                      重新錄音
                    </button>
                    <button type="button" className="ai-chat-audio-btn ai-chat-audio-btn--send" onClick={sendRecording}>
                      送出
                    </button>
                  </div>
                )}
              </div>
            </div>
          </footer>
        </section>
      )}
    </div>
  );
}
