import { createSignal, onMount, onCleanup, Show } from "solid-js";

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

export default function OBSNowPlaying() {
  const [title, setTitle] = createSignal("");
  const [room, setRoom] = createSignal("");
  let ws: WebSocket | null = null;
  let titleRef!: HTMLDivElement;
  let containerRef!: HTMLDivElement;
  const [needsTicker, setNeedsTicker] = createSignal(false);

  function checkOverflow() {
    if (titleRef && containerRef) {
      setNeedsTicker(titleRef.scrollWidth > containerRef.clientWidth);
    }
  }

  function connect() {
    const wsProto = window.location.protocol === "https:" ? "wss" : "ws";
    const wsUrl = isDev
      ? `ws://localhost:8080/ws?nickname=OBS_NowPlaying`
      : `${wsProto}://${window.location.host}/ws?nickname=OBS_NowPlaying`;

    ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "status") {
          if (msg.streamTitle) { setTitle(msg.streamTitle); setTimeout(checkOverflow, 50); }
          if (msg.mode) setRoom(msg.mode);
        }
      } catch {}
    };

    ws.onclose = () => { setTimeout(connect, 3000); };
    ws.onerror = () => { ws?.close(); };
  }

  onMount(() => {
    // Fetch initial status
    const apiBase = isDev ? "http://localhost:8080" : "";
    fetch(`${apiBase}/api/status`)
      .then(r => r.json())
      .then(d => {
        if (d.streamTitle) { setTitle(d.streamTitle); setTimeout(checkOverflow, 50); }
      })
      .catch(() => {});
    connect();
  });
  onCleanup(() => ws?.close());

  return (
    <div style={{
      background: "transparent",
      width: "100vw",
      height: "100vh",
      position: "relative",
      "font-family": "'Share Tech Mono', monospace",
    }}>
      {/* Lower-third style */}
      <div style={{
        position: "absolute",
        bottom: "40px",
        left: "20px",
        right: "20px",
        "max-width": "600px",
      }}>
        {/* Room indicator */}
        <Show when={room()}>
          <div style={{
            color: "rgba(153, 69, 255, 0.6)",
            "font-size": "11px",
            "letter-spacing": "0.25em",
            "text-transform": "uppercase",
            "margin-bottom": "4px",
            "text-shadow": "0 0 6px rgba(153, 69, 255, 0.3)",
          }}>
            {"\u25C8"} VOIDCAST LIVE
          </div>
        </Show>

        {/* Title bar */}
        <div
          ref={containerRef}
          style={{
            overflow: "hidden",
            background: "linear-gradient(90deg, rgba(15, 0, 30, 0.7), rgba(15, 0, 30, 0.3), transparent)",
            "border-left": "3px solid #9945ff",
            padding: "10px 20px",
            "backdrop-filter": "blur(6px)",
          }}
        >
          <div
            ref={titleRef}
            style={{
              color: "#e0e0e0",
              "font-size": "20px",
              "letter-spacing": "0.12em",
              "white-space": "nowrap",
              "text-shadow": "0 0 10px rgba(153, 69, 255, 0.4)",
              ...(needsTicker() ? { animation: "obs-ticker 15s linear infinite" } : {}),
            }}
          >
            {title() || "VoidCast Live"}
          </div>
        </div>

        {/* Accent line */}
        <div style={{
          height: "1px",
          background: "linear-gradient(90deg, #9945ff, rgba(153, 69, 255, 0.2), transparent)",
          "margin-top": "2px",
        }} />
      </div>

      <style>{`
        @keyframes obs-ticker {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
