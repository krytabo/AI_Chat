import { AiChatWidget } from "@krystalnaroo/ai-chat-react";

function App() {
  return (
    <main style={{ fontFamily: "Arial, sans-serif", padding: "2rem", height: "100vh" }}>
      <AiChatWidget url={wsUrl} />
    </main>
  );
}
