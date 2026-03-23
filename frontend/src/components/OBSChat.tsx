import { createSignal, onMount, onCleanup, For, Show } from "solid-js";

interface WSMessage {
  type: string;
  nickname?: string;
  text?: string;
  timestamp: number;
  badge?: string;
  chatColor?: string;
  verified?: boolean;
  alertLevel?: string;
  emoji?: string;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

// OBS Browser Source overlay — transparent background, chat only
export default function OBSChat() {
  const [messages, setMessages] = createSignal<WSMessage[]>([]);
  let ws: WebSocket | null = null;

  function connect() {
    const wsProto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = isDev
      ? `ws://localhost:8080/ws?nickname=OBS_Overlay`
      : `${wsProto}://${window.location.host}/ws?nickname=OBS_Overlay`;

    ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg: WSMessage = JSON.parse(event.data);
        if (msg.type === "chat" || msg.type === "system" || msg.type === "alert") {
          setMessages(prev => [...prev.slice(-15), msg]);
        }
      } catch {}
    };

    ws.onclose = () => { setTimeout(connect, 3000); };
    ws.onerror = () => { ws?.close(); };
  }

  onMount(connect);
  onCleanup(() => ws?.close());

  return (
    <div style={{
      background: "transparent",
      width: "100vw",
      height: "100vh",
      display: "flex",
      "flex-direction": "column",
      "justify-content": "flex-end",
      padding: "20px",
      "font-family": "'Share Tech Mono', monospace",
      overflow: "hidden",
    }}>
      <For each={messages()}>
        {(msg) => (
          <div style={{
            "margin-bottom": "6px",
            "font-size": "14px",
            "text-shadow": "0 0 4px rgba(0,0,0,0.8), 1px 1px 2px rgba(0,0,0,0.9)",
            animation: "obs-fade 8s ease-in-out forwards",
          }}>
            <Show when={msg.type === "chat"}>
              <Show when={msg.verified}>
                <span style={{
                  "font-size": "10px",
                  background: "rgba(123, 45, 255, 0.3)",
                  color: "#9945ff",
                  padding: "1px 4px",
                  "border-radius": "3px",
                  "margin-right": "4px",
                }}>{msg.badge || "✓"}</span>
              </Show>
              <span style={{ color: msg.chatColor || "#ff00aa", "font-weight": "bold" }}>
                {msg.nickname}
              </span>
              <span style={{ color: "rgba(255,255,255,0.3)", margin: "0 4px" }}>&gt;</span>
              <span style={{ color: "rgba(255, 255, 255, 0.9)" }}>{msg.text}</span>
            </Show>
            <Show when={msg.type === "system"}>
              <span style={{ color: "rgba(123, 45, 255, 0.7)", "font-style": "italic" }}>{msg.text}</span>
            </Show>
            <Show when={msg.type === "alert"}>
              <span style={{
                color: msg.alertLevel === "milestone" ? "#9945ff" : "#00ffd5",
                "font-weight": "bold",
              }}>◈ {msg.text}</span>
            </Show>
          </div>
        )}
      </For>
      <style>{`
        @keyframes obs-fade {
          0% { opacity: 0; transform: translateY(10px); }
          5% { opacity: 1; transform: translateY(0); }
          80% { opacity: 1; }
          100% { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
