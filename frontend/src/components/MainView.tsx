import { createSignal, createEffect, onMount, onCleanup, Show } from "solid-js";
import StreamPlayer from "./StreamPlayer";
import ChatPanel from "./ChatPanel";
import ReactionOverlay, { reactionStore } from "./ReactionOverlay";
import AlertOverlay, { alertStore } from "./AlertOverlay";
import PollWidget, { type PollData } from "./PollWidget";
import RoomSelector from "./RoomSelector";
import Schedule from "./Schedule";
import AuthProfile from "./AuthProfile";
import VODArchive from "./VODArchive";
import type { AuthUser } from "../App";

interface Props {
  nickname: string;
  authUser?: AuthUser;
  token?: string;
  onLogout?: () => void;
}

export type StreamMode = "video" | "voice" | "offline";

export interface WSMessage {
  type: "chat" | "system" | "status" | "reaction" | "poll" | "poll_update" | "poll_end" | "alert" | "command";
  nickname?: string;
  text?: string;
  timestamp: number;
  mode?: string;
  listeners?: number;
  streamTitle?: string;
  action?: string;
  emoji?: string;
  pollId?: string;
  pollData?: PollData;
  voteOption?: string;
  alertLevel?: string;
  badge?: string;
  chatColor?: string;
  avatarUrl?: string;
  verified?: boolean;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const apiBase = isDev ? "http://localhost:8080" : "";

export default function MainView(props: Props) {
  const [mode, setMode] = createSignal<StreamMode>("offline");
  const [listeners, setListeners] = createSignal(0);
  const [title, setTitle] = createSignal("VoidCast Live");
  const [messages, setMessages] = createSignal<WSMessage[]>([]);
  const [wsConnected, setWsConnected] = createSignal(false);
  const [activePoll, setActivePoll] = createSignal<PollData | null>(null);
  const [votedOption, setVotedOption] = createSignal<string | null>(null);
  const [currentRoom, setCurrentRoom] = createSignal("live/stream");
  const [showSchedule, setShowSchedule] = createSignal(false);
  const [mobileChat, setMobileChat] = createSignal(true);
  const [mobileMenu, setMobileMenu] = createSignal(false);
  const [showVODs, setShowVODs] = createSignal(false);

  // When room changes, force stream player reconnect
  createEffect(() => {
    const room = currentRoom();
    fetch(`${apiBase}/api/rooms`)
      .then(r => r.json())
      .then(data => {
        const rooms = data.rooms || [];
        const selected = rooms.find((r: any) => r.path === room);
        if (selected) {
          setMode("offline");
          setTimeout(() => {
            setMode(selected.live ? "video" : "offline");
          }, 100);
        } else {
          setMode("offline");
        }
      })
      .catch(() => setMode("offline"));
  });
  let ws: WebSocket | null = null;
  let reconnectTimer: number | undefined;

  function connectWS() {
    const wsProto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    let wsUrl = isDev
      ? `ws://localhost:8080/ws?nickname=${encodeURIComponent(props.nickname)}`
      : `${wsProto}://${window.location.host}/ws?nickname=${encodeURIComponent(props.nickname)}`;

    if (props.token) {
      wsUrl += `&token=${encodeURIComponent(props.token)}`;
    }

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setWsConnected(true);
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };

    ws.onmessage = (event) => {
      try {
        const msg: WSMessage = JSON.parse(event.data);

        if (msg.type === "status") {
          if (msg.mode) setMode(msg.mode as StreamMode);
          if (msg.listeners !== undefined) setListeners(msg.listeners);
          if (msg.streamTitle) setTitle(msg.streamTitle);
        }

        if (msg.type === "reaction" && msg.emoji && msg.nickname !== props.nickname) {
          reactionStore.add(msg.emoji);
        }

        if (msg.type === "poll" && msg.pollData) {
          setActivePoll(msg.pollData);
          setVotedOption(null);
        }
        if (msg.type === "poll_update" && msg.pollData) {
          setActivePoll({ ...msg.pollData });
        }
        if (msg.type === "poll_end" && msg.pollData) {
          setActivePoll({ ...msg.pollData, active: false });
          setTimeout(() => setActivePoll(null), 10000);
        }

        if (msg.type === "alert" && msg.text) {
          alertStore.add(msg.text, msg.alertLevel || "info");
        }

        if (msg.type === "command" && msg.action === "clear_chat") {
          setMessages([]);
        }

        setMessages(prev => [...prev.slice(-200), msg]);
      } catch (e) {
        console.error("[WS] Parse error:", e);
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      reconnectTimer = window.setTimeout(connectWS, 3000);
    };

    ws.onerror = () => { ws?.close(); };
  }

  function sendMessage(text: string) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "chat", nickname: props.nickname, text }));
    }
  }

  function sendReaction(emoji: string) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "reaction", emoji }));
    }
  }

  function sendVote(option: string) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "vote", voteOption: option }));
      setVotedOption(option);
    }
  }

  async function createClip() {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (props.token) headers["Authorization"] = `Bearer ${props.token}`;

      await fetch(`${apiBase}/api/clips/create`, {
        method: "POST",
        headers,
        body: JSON.stringify({ room: currentRoom(), title: "" }),
      });
    } catch {
      // silent
    }
  }

  onMount(() => {
    fetch(`${apiBase}/api/status`)
      .then(r => r.json())
      .then(data => {
        setMode((data.mode || "offline") as StreamMode);
        setListeners(data.listeners || 0);
        if (data.streamTitle) setTitle(data.streamTitle);
      })
      .catch(() => setMode("offline"));

    connectWS();
  });

  onCleanup(() => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) ws.close();
  });

  return (
    <div class="h-full w-full flex flex-col nebula-bg">
      {/* Header */}
      <header class="flex items-center justify-between px-3 md:px-4 py-2 glass-panel shrink-0" style={{ "border-radius": "0", "border-left": "none", "border-right": "none", "border-top": "none" }}>
        <div class="flex items-center gap-2 md:gap-3">
          <span class="text-void-violet font-display text-base md:text-lg tracking-widest crt-glow">◈ VOIDCAST</span>
          <span class="text-[10px] text-void-gray/70 tracking-widest uppercase hidden md:inline">v0.5</span>
          {/* Desktop room selector */}
          <div class="hidden md:block">
            <RoomSelector currentRoom={currentRoom()} onRoomChange={setCurrentRoom} />
          </div>
          {/* Mobile hamburger */}
          <button
            class="md:hidden text-void-violet/70 hover:text-void-violet transition-colors p-1 min-w-[44px] min-h-[44px] flex items-center justify-center"
            onClick={() => setMobileMenu(!mobileMenu())}
          >
            {mobileMenu() ? "✕" : "☰"}
          </button>
        </div>
        <div class="flex items-center gap-2 md:gap-4 text-xs tracking-wider">
          <button
            class="text-void-gray/60 hover:text-void-violet transition-colors text-[10px] tracking-wider hidden md:inline-block"
            onClick={() => setShowSchedule(!showSchedule())}
          >
            {showSchedule() ? "⏹ HIDE" : "📅 SCHEDULE"}
          </button>
          <span class="text-void-gray/80 text-[10px] md:text-xs">
            <span class="text-void-cyan">{listeners()}</span> watching
          </span>

          <button
            class="text-void-gray/60 hover:text-void-violet transition-colors text-[10px] tracking-wider hidden md:inline-block"
            onClick={() => setShowVODs(!showVODs())}
          >
            {showVODs() ? "◂ BACK TO LIVE" : "▶ VOD ARCHIVE"}
          </button>

          {/* Auth profile */}
          <AuthProfile
            authUser={props.authUser}
            nickname={props.nickname}
            token={props.token}
            onLogout={props.onLogout}
          />

          <span classList={{ "text-green-500": wsConnected(), "text-red-500": !wsConnected() }}
                style={{ "text-shadow": wsConnected() ? "0 0 6px color-mix(in srgb, var(--void-violet) 50%, transparent)" : "none" }}>
            {wsConnected() ? "◉" : "◎"}
          </span>
        </div>
      </header>

      {/* Mobile menu dropdown */}
      <Show when={mobileMenu()}>
        <div class="md:hidden glass-panel border-b border-void-violet/15 px-4 py-3 space-y-3 z-40">
          <RoomSelector currentRoom={currentRoom()} onRoomChange={(r) => { setCurrentRoom(r); setMobileMenu(false); }} />
          <button
            class="w-full text-left text-void-gray/60 hover:text-void-violet transition-colors text-[10px] tracking-wider py-2 min-h-[44px]"
            onClick={() => { setShowSchedule(!showSchedule()); setMobileMenu(false); }}
          >
            {showSchedule() ? "⏹ HIDE SCHEDULE" : "📅 SCHEDULE"}
          </button>
        </div>
      </Show>

      <AlertOverlay />

      {/* Schedule: fullscreen overlay on mobile, inline on desktop */}
      <Show when={showSchedule()}>
        <div class="hidden md:block"><Schedule /></div>
        <div class="md:hidden fixed inset-0 z-50 bg-void-black/95 backdrop-blur-md overflow-auto">
          <div class="p-4">
            <button
              onClick={() => setShowSchedule(false)}
              class="text-void-gray/60 hover:text-void-violet text-xs tracking-wider mb-4 min-h-[44px] min-w-[44px]"
            >
              ✕ CLOSE
            </button>
            <Schedule />
          </div>
        </div>
      </Show>

      {/* Main content */}
      <div class="flex flex-1 overflow-hidden relative">
        <div class="flex-1 p-2 md:p-4 flex items-center justify-center relative">
          <Show when={showVODs()} fallback={<StreamPlayer mode={mode()} room={currentRoom()} />}>
            <VODArchive onBack={() => setShowVODs(false)} />
          </Show>
          {/* Reactions: bottom-left on mobile, default on desktop */}
          <div class="max-md:absolute max-md:bottom-2 max-md:left-2 max-md:scale-75 max-md:origin-bottom-left">
            <ReactionOverlay onReact={sendReaction} />
          </div>
        </div>
        {/* Desktop chat */}
        <div class="w-80 border-l border-void-violet/10 flex flex-col shrink-0 max-md:hidden">
          <PollWidget poll={activePoll()} voted={votedOption()} onVote={sendVote} />
          <ChatPanel
            nickname={props.nickname}
            messages={messages()}
            connected={wsConnected()}
            onSend={sendMessage}
            onClip={mode() !== "offline" ? createClip : undefined}
          />
        </div>
      </div>

      {/* Mobile: collapsible bottom chat drawer */}
      <div class="md:hidden flex flex-col border-t border-void-violet/10">
        <button
          onClick={() => setMobileChat(!mobileChat())}
          class="flex items-center justify-center gap-2 py-2 text-[10px] text-void-violet/60 tracking-widest hover:text-void-violet transition-colors min-h-[44px]"
        >
          {mobileChat() ? "▼ HIDE CHAT" : "▲ SHOW CHAT"}
        </button>
        <Show when={mobileChat()}>
          <div style={{ "max-height": "35vh" }} class="flex flex-col">
            <PollWidget poll={activePoll()} voted={votedOption()} onVote={sendVote} />
            <ChatPanel
              nickname={props.nickname}
              messages={messages()}
              connected={wsConnected()}
              onSend={sendMessage}
              onClip={mode() !== "offline" ? createClip : undefined}
            />
          </div>
        </Show>
      </div>
    </div>
  );
}




