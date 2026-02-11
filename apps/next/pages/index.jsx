import { AiChatWidget } from "@krystalnaroo/ai-chat-next";

export default function Home() {
  return (
    <main style={{ fontFamily: "Arial, sans-serif", padding: "2rem", height: "100vh" }}>
      <AiChatWidget url={wsUrl} />
    </main>
  );
}
