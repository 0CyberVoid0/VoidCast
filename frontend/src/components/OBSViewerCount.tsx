import { createSignal, onMount, onCleanup } from "solid-js";

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

export default function OBSViewerCount() {
  const [count, setCount] = createSignal(0);
  let ws: WebSocket | null = null;

  // Position from URL params
  const params = new URLSearchParams(window.location.search);
  const position = params.get("position") || "top-left";

  const posStyle: Record<string, string> = (() => {
    switch (position) {
      case "top-right": return { top: "20px", right: "20px" };
      case "bottom-left": return { bottom: "20px", left: "20px" };
      case "bottom-right": return { bottom: "20px", right: "20px" };
      default: return { top: "20px", left: "20px" };
    }
  })();

  function connect() {
    const wsProto = window.location.protocol === "https:" ? "wss" : "ws";
    const wsUrl = isDev
      ? `ws://localhost:8080/ws?nickname=OBS_Viewers`
      : `${wsProto}://${window.location.host}/ws?nickname=OBS_Viewers`;

    ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "status" && msg.listeners !== undefined) {
          setCount(msg.listeners);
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
      position: "relative",
      "font-family": "'Share Tech Mono', monospace",
    }}>
      <div style={{
        position: "absolute",
        ...posStyle,
        color: "#9945ff",
        "font-size": "22px",
        "font-weight": "bold",
        "letter-spacing": "0.2em",
        "text-shadow": "0 0 15px rgba(153, 69, 255, 0.7), 0 0 30px rgba(153, 69, 255, 0.3)",
        padding: "8px 16px",
        "border-left": "2px solid rgba(153, 69, 255, 0.5)",
        background: "rgba(15, 0, 30, 0.3)",
        "backdrop-filter": "blur(4px)",
      }}>
        {"\u25C8"} {count()} WATCHING
      </div>
    </div>
  );
}
