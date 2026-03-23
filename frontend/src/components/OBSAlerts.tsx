import { createSignal, onMount, onCleanup, For } from "solid-js";

interface AlertItem {
  id: number;
  text: string;
  level: string;
  visible: boolean;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
let alertId = 0;

export default function OBSAlerts() {
  const [alerts, setAlerts] = createSignal<AlertItem[]>([]);
  let ws: WebSocket | null = null;

  function connect() {
    const wsProto = window.location.protocol === "https:" ? "wss" : "ws";
    const wsUrl = isDev
      ? `ws://localhost:8080/ws?nickname=OBS_Alerts`
      : `${wsProto}://${window.location.host}/ws?nickname=OBS_Alerts`;

    ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "alert" && msg.text) {
          const id = ++alertId;
          setAlerts(prev => [...prev, { id, text: msg.text, level: msg.alertLevel || "info", visible: true }]);
          // Auto-dismiss after 5s
          setTimeout(() => {
            setAlerts(prev => prev.map(a => a.id === id ? { ...a, visible: false } : a));
            setTimeout(() => setAlerts(prev => prev.filter(a => a.id !== id)), 600);
          }, 5000);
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
      "align-items": "center",
      "justify-content": "flex-start",
      "padding-top": "40px",
      "font-family": "'Share Tech Mono', monospace",
      overflow: "hidden",
    }}>
      <For each={alerts()}>
        {(alert) => (
          <div
            class={alert.visible ? "obs-alert-enter" : "obs-alert-exit"}
            style={{
              color: alert.level === "milestone" ? "#9945ff" : "#7b2dff",
              "font-size": "28px",
              "font-weight": "bold",
              "letter-spacing": "0.15em",
              "text-transform": "uppercase",
              "text-shadow": `0 0 20px ${alert.level === "milestone" ? "rgba(153, 69, 255, 0.8)" : "rgba(123, 45, 255, 0.8)"}, 0 0 40px ${alert.level === "milestone" ? "rgba(153, 69, 255, 0.4)" : "rgba(123, 45, 255, 0.4)"}`,
              "margin-bottom": "12px",
              padding: "12px 32px",
              "border-left": `3px solid ${alert.level === "milestone" ? "#9945ff" : "#7b2dff"}`,
              background: "rgba(15, 0, 30, 0.4)",
              "backdrop-filter": "blur(4px)",
            }}
          >
            {"\u25C8"} {alert.text}
          </div>
        )}
      </For>
      <style>{`
        .obs-alert-enter {
          animation: obs-alert-in 0.4s ease-out forwards, obs-glitch 0.15s ease-in-out 0s 2;
        }
        .obs-alert-exit {
          animation: obs-alert-out 0.5s ease-in forwards;
        }
        @keyframes obs-alert-in {
          0% { opacity: 0; transform: translateY(-30px) scaleY(0.3); }
          50% { opacity: 1; transform: translateY(5px) scaleY(1.05); }
          100% { opacity: 1; transform: translateY(0) scaleY(1); }
        }
        @keyframes obs-alert-out {
          0% { opacity: 1; transform: translateX(0); }
          100% { opacity: 0; transform: translateX(50px); filter: blur(4px); }
        }
        @keyframes obs-glitch {
          0%, 100% { transform: translate(0); }
          25% { transform: translate(-3px, 1px); }
          50% { transform: translate(2px, -1px); }
          75% { transform: translate(-1px, 2px); }
        }
      `}</style>
    </div>
  );
}
