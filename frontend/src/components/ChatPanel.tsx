import { createEffect, For, Show } from "solid-js";
import type { WSMessage } from "./MainView";

interface Props {
  nickname: string;
  messages: WSMessage[];
  connected: boolean;
  onSend: (text: string) => void;
  onClip?: () => void;
}

export default function ChatPanel(props: Props) {
  let listRef!: HTMLDivElement;
  let inputRef!: HTMLInputElement;

  createEffect(() => {
    props.messages.length;
    setTimeout(() => { if (listRef) listRef.scrollTop = listRef.scrollHeight; }, 10);
  });

  const send = (e: Event) => {
    e.preventDefault();
    const text = inputRef.value.trim();
    if (!text) return;
    props.onSend(text);
    inputRef.value = "";
  };

  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleTimeString("en-US", { hour12: false });
  };

  const chatMessages = () => props.messages.filter(m => m.type === "chat" || m.type === "system");

  return (
    <div class="flex flex-col h-full glass-panel" style={{ "border-radius": "0", "border-top": "none", "border-right": "none", "border-bottom": "none" }}>
      {/* Header */}
      <div class="px-3 py-2 border-b border-void-violet/15 flex items-center justify-between">
        <span class="text-[10px] text-void-violet/60 tracking-[0.2em] uppercase">
          {"\u25C8"} Void Chat
        </span>
        <span
          class="text-[10px] tracking-wider"
          classList={{
            "text-green-500": props.connected,
            "text-red-400 animate-pulse": !props.connected,
          }}
          style={{ "text-shadow": props.connected ? "0 0 8px color-mix(in srgb, var(--void-violet) 40%, transparent)" : "none" }}
        >
          {props.connected ? "CONNECTED" : "RECONNECTING..."}
        </span>
      </div>

      {/* Messages */}
      <div ref={listRef} class="flex-1 overflow-y-auto p-3 space-y-2">
        <For each={chatMessages()}>
          {(msg) => (
            <div
              class="text-xs leading-relaxed msg-enter"
              classList={{ "verified-msg-glow": msg.type === "chat" && !!msg.verified }}
            >
              <span class="text-void-gray/60 mr-2">{formatTime(msg.timestamp)}</span>
              <Show when={msg.type === "system"}>
                <span class="text-void-violet/60 italic">{msg.text}</span>
              </Show>
              <Show when={msg.type === "chat"}>
                {/* Avatar for verified users */}
                <Show when={msg.verified && msg.avatarUrl}>
                  <img
                    src={msg.avatarUrl}
                    class="inline-block w-4 h-4 rounded-full border border-void-violet/40 mr-1 align-middle"
                    style={{ "vertical-align": "middle", "margin-top": "-2px" }}
                    alt=""
                  />
                </Show>
                <Show when={msg.verified}>
                  <span class="text-[9px] px-1 py-0 rounded mr-1 font-bold tracking-wider inline-block align-middle" style={{
                    background: "color-mix(in srgb, var(--void-violet) 20%, transparent)",
                    color: msg.badge ? "var(--void-glow)" : "var(--void-violet)",
                    border: "1px solid color-mix(in srgb, var(--void-violet) 30%, transparent)",
                  }}>
                    {msg.badge || "\u2713"}
                  </span>
                </Show>
                <span style={{
                  color: msg.chatColor || (msg.nickname === props.nickname ? "var(--void-violet)" : "var(--void-highlight)"),
                  "text-shadow": msg.verified
                    ? "0 0 8px color-mix(in srgb, var(--void-violet) 50%, transparent)"
                    : msg.nickname === props.nickname
                      ? "0 0 6px color-mix(in srgb, var(--void-violet) 40%, transparent)"
                      : "none",
                }}>
                  {msg.nickname}
                </span>
                <span class="text-void-gray/50 mx-1">&gt;</span>
                <span class="text-void-cyan/85">{msg.text}</span>
              </Show>
            </div>
          )}
        </For>
      </div>

      {/* Input */}
      <form onSubmit={send} class="p-2 border-t border-void-violet/15 flex gap-2">
        <input
          ref={inputRef}
          type="text"
          placeholder={props.connected ? "transmit..." : "disconnected..."}
          disabled={!props.connected}
          class="input-glow flex-1 bg-void-black/50 border border-void-violet/20 text-void-cyan text-xs px-3 py-2 font-mono placeholder:text-void-gray/50 transition-all duration-200 disabled:opacity-50 rounded min-h-[44px] md:min-h-0"
        />
        <button
          type="submit"
          disabled={!props.connected}
          class="border border-void-violet/30 bg-void-violet/15 text-void-violet px-3 py-2 text-xs hover:bg-void-violet/25 transition-colors disabled:opacity-50 rounded min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0"
        >
          {"\u27A4"}
        </button>
        <Show when={props.onClip}>
          <button
            type="button"
            onClick={() => props.onClip?.()}
            class="border border-void-violet/20 bg-void-violet/10 text-void-violet/60 hover:text-void-violet px-2 py-2 text-xs hover:bg-void-violet/20 transition-colors rounded min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0"
            title="Clip it!"
          >
            {"\uD83C\uDFAC"}
          </button>
        </Show>
      </form>
    </div>
  );
}


