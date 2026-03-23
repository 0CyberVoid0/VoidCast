import { createSignal, createEffect, onMount, onCleanup, Show, For } from "solid-js";
import type { StreamMode } from "./MainView";

interface Props {
  mode: StreamMode;
  room?: string;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

export default function StreamPlayer(props: Props) {
  const bars = Array.from({ length: 32 });
  let videoRef!: HTMLVideoElement;
  const [playerState, setPlayerState] = createSignal<"loading" | "playing" | "error" | "offline">("offline");
  const [isMuted, setIsMuted] = createSignal(true);
  let hlsInstance: any = null;
  let whepPc: RTCPeerConnection | null = null;

  const roomPath = () => props.room || "live/stream";
  const hlsUrl = () => isDev ? `http://localhost:8888/${roomPath()}/index.m3u8` : `/stream/${roomPath()}/index.m3u8`;
  const whepUrl = () => isDev ? `http://localhost:8889/${roomPath()}/whep` : `/stream/whep/${roomPath()}/whep`;

  onCleanup(() => {
    destroyPlayers();
  });

  function destroyPlayers() {
    if (hlsInstance) {
      hlsInstance.destroy();
      hlsInstance = null;
    }
    if (whepPc) {
      whepPc.close();
      whepPc = null;
    }
  }

  createEffect(() => {
    const mode = props.mode;
    if (mode === "offline") {
      destroyPlayers();
      setPlayerState("offline");
      return;
    }
    if (mode === "video" || mode === "voice") {
      connectStream();
    }
  });

  async function connectStream() {
    destroyPlayers();
    setPlayerState("loading");

    const whepOk = await tryWHEP();
    if (whepOk) return;

    const hlsOk = await tryHLS();
    if (!hlsOk) {
      setPlayerState("error");
    }
  }

  async function tryWHEP(): Promise<boolean> {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      whepPc = pc;

      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });

      const mediaStream = new MediaStream();
      videoRef.srcObject = mediaStream;

      pc.ontrack = (event) => {
        console.log("[WHEP] ontrack:", event.track.kind, event.track.id);
        mediaStream.addTrack(event.track);
        if (mediaStream.getVideoTracks().length > 0) {
          videoRef.muted = true;
          videoRef.play().then(() => {
            console.log("[WHEP] playing (muted â€” autoplay policy)");
            setPlayerState("playing");
          }).catch((e) => {
            console.warn("[WHEP] autoplay failed even muted:", e);
            setPlayerState("playing");
          });
        }
      };

      pc.onconnectionstatechange = () => {
        console.log("[WHEP] connection state:", pc.connectionState);
        if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
          setPlayerState("error");
        }
      };

      pc.oniceconnectionstatechange = () => {
        console.log("[WHEP] ICE state:", pc.iceConnectionState);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const resp = await fetch(whepUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: offer.sdp,
      });

      console.log("[WHEP] response status:", resp.status);
      if (resp.status !== 200 && resp.status !== 201) {
        console.error("[WHEP] failed:", await resp.text());
        pc.close();
        whepPc = null;
        return false;
      }

      const answerSdp = await resp.text();
      console.log("[WHEP] got SDP answer, length:", answerSdp.length);
      await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
      return true;
    } catch {
      if (whepPc) {
        whepPc.close();
        whepPc = null;
      }
      return false;
    }
  }

  async function tryHLS(): Promise<boolean> {
    try {
      const Hls = (await import("hls.js")).default;

      if (!Hls.isSupported()) {
        if (videoRef.canPlayType("application/vnd.apple.mpegurl")) {
          videoRef.src = hlsUrl();
          videoRef.addEventListener("loadeddata", () => setPlayerState("playing"), { once: true });
          videoRef.addEventListener("error", () => setPlayerState("error"), { once: true });
          return true;
        }
        return false;
      }

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        liveSyncDurationCount: 3,
      });

      hlsInstance = hls;

      return new Promise<boolean>((resolve) => {
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          videoRef.play().catch(() => {});
          setPlayerState("playing");
          resolve(true);
        });

        hls.on(Hls.Events.ERROR, (_: any, data: any) => {
          if (data.fatal) {
            hls.destroy();
            hlsInstance = null;
            setPlayerState("error");
            resolve(false);
          }
        });

        hls.loadSource(hlsUrl());
        hls.attachMedia(videoRef);

        setTimeout(() => {
          if (playerState() === "loading") {
            resolve(false);
          }
        }, 10000);
      });
    } catch {
      return false;
    }
  }

  return (
    <div class="relative w-full max-w-4xl aspect-video bg-void-black/80 border border-void-violet/15 overflow-hidden" style={{ "box-shadow": "0 0 30px color-mix(in srgb, var(--void-violet) 5%, transparent)" }}>
      {/* HUD corners */}
      <div class="hud-corner tl" /><div class="hud-corner tr" />
      <div class="hud-corner bl" /><div class="hud-corner br" />

      {/* Hidden video element */}
      <video
        ref={videoRef}
        class="absolute inset-0 w-full h-full object-cover"
        classList={{ "invisible": props.mode === "offline" && playerState() !== "playing" }}
        autoplay
        playsinline
        muted
      />

      {/* Unmute button - purple styled */}
      <Show when={playerState() === "playing" && isMuted()}>
        <button
          class="absolute top-3 right-3 z-10 flex items-center gap-2 px-3 py-1.5 text-xs tracking-widest uppercase font-mono transition-colors cursor-pointer rounded"
          style={{
            background: "color-mix(in srgb, var(--void-violet) 20%, transparent)",
            border: "1px solid color-mix(in srgb, var(--void-violet) 50%, transparent)",
            color: "var(--void-glow)",
          }}
          onClick={() => {
            videoRef.muted = false;
            setIsMuted(false);
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "color-mix(in srgb, var(--void-violet) 35%, transparent)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "color-mix(in srgb, var(--void-violet) 20%, transparent)"; }}
        >
          <span>ðŸ”‡</span> UNMUTE
        </button>
      </Show>

      {/* LOADING state - purple spinner */}
      <Show when={playerState() === "loading"}>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <div class="w-8 h-8 border-2 border-void-violet/30 border-t-void-violet rounded-full animate-spin mb-4" />
          <div class="text-xs text-void-violet/70 tracking-[0.3em] uppercase font-mono">
            Establishing uplink...
          </div>
        </div>
      </Show>

      {/* VIDEO mode - live indicator */}
      <Show when={props.mode === "video" && playerState() === "playing"}>
        <div class="absolute top-3 left-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-red-500 animate-pulse" style={{ "box-shadow": "0 0 8px color-mix(in srgb, var(--void-violet) 50%, transparent), 0 0 4px rgba(255, 0, 0, 0.5)" }} />
          <span class="text-xs tracking-widest text-red-400 font-mono">LIVE</span>
        </div>
        <div class="absolute bottom-3 left-3 text-[10px] text-void-cyan/60 tracking-widest">
          STREAM_MODE: VIDEO â—ˆ CODEC: H.264
        </div>
      </Show>

      {/* VOICE mode - purple/violet waveform */}
      <Show when={props.mode === "voice"}>
        <div class="absolute inset-0 flex flex-col items-center justify-center gap-6">
          <div class="flex items-end justify-center gap-1 h-24">
            <For each={bars}>
              {(_, i) => (
                <div
                  class="w-1.5 rounded-full"
                  style={{
                    background: `linear-gradient(to top, var(--void-violet), var(--void-glow))`,
                    animation: `waveform 1.2s ease-in-out ${i() * 0.05}s infinite`,
                    "min-height": "4px",
                  }}
                />
              )}
            </For>
          </div>
          <div class="animate-pulse-purple border border-void-violet/40 px-4 py-2 text-void-violet text-xs tracking-[0.3em] uppercase">
            Voice Channel Active
          </div>
        </div>
        <div class="absolute top-3 left-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span class="text-xs tracking-widest text-green-400 font-mono">AUDIO</span>
        </div>
        <div class="absolute bottom-3 left-3 text-[10px] text-void-cyan/60 tracking-widest">
          CAM_STATUS: OFF â—ˆ AUDIO: STREAMING
        </div>
      </Show>

      {/* OFFLINE mode - purple tint */}
      <Show when={props.mode === "offline" || playerState() === "error"}>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <div class="text-6xl text-void-violet/30 animate-glitch mb-4">â—ˆ</div>
          <div class="text-sm text-void-violet/50 tracking-[0.4em] uppercase font-mono">
            Signal_Status: NO_CARRIER
          </div>
          <div class="mt-2 text-[10px] text-void-gray/60 tracking-widest">
            Awaiting interdimensional uplink...
          </div>
        </div>
        <div class="absolute inset-0 overflow-hidden pointer-events-none">
          <div class="w-full h-[2px] bg-void-violet/10 animate-scanline" />
        </div>
      </Show>
    </div>
  );
}

