import { createSignal, onMount, onCleanup, For, Show } from 'solid-js';
import { getHistory, getListeners, clearChat, setSlowMode, banUser, unbanUser, getBans } from '../api';

export default function ChatManager() {
  const [messages, setMessages] = createSignal<any[]>([]);
  const [listeners, setListeners] = createSignal<any[]>([]);
  const [bans, setBans] = createSignal<any[]>([]);
  const [slowEnabled, setSlowEnabled] = createSignal(false);
  const [slowSecs, setSlowSecs] = createSignal(5);
  const [msg, setMsg] = createSignal('');
  const [banTarget, setBanTarget] = createSignal<string | null>(null);
  const [banMinutes, setBanMinutes] = createSignal(30);

  const poll = async () => {
    try {
      const [h, l, b] = await Promise.all([getHistory(50), getListeners(), getBans()]);
      setMessages(h?.messages ?? []);
      setListeners(l?.listeners ?? []);
      setBans(b?.bans ?? []);
    } catch {}
  };

  onMount(poll);
  const iv = setInterval(poll, 2000);
  onCleanup(() => clearInterval(iv));

  const flash = (text: string) => { setMsg(text); setTimeout(() => setMsg(''), 3000); };

  const handleClear = async () => {
    await clearChat();
    flash('Chat cleared');
    poll();
  };

  const handleSlowMode = async () => {
    const next = !slowEnabled();
    await setSlowMode(next, slowSecs());
    setSlowEnabled(next);
    flash(next ? `Slow mode ON (${slowSecs()}s)` : 'Slow mode OFF');
  };

  const handleBan = async (nickname: string) => {
    try {
      const result = await banUser(nickname, banMinutes());
      setBanTarget(null);
      flash(`Banned ${nickname} for ${banMinutes()} minutes (IP: ${result.ip_hash})`);
      poll();
    } catch (e: any) {
      flash('Error: ' + e.message);
    }
  };

  const handleUnban = async (ipHash: string) => {
    try {
      await unbanUser(ipHash);
      flash(`Unbanned ${ipHash}`);
      poll();
    } catch (e: any) {
      flash('Error: ' + e.message);
    }
  };

  const formatTime = (ts: number) => new Date(ts).toLocaleTimeString('en-US', { hour12: false });

  return (
    <div class="space-y-4 max-w-5xl">
      {msg() && <div class="text-xs px-3 py-2 rounded" style="background: rgba(123,45,255,0.15); color: #9945ff;">{msg()}</div>}

      {/* Controls */}
      <div class="flex gap-3 flex-wrap items-center">
        <button onClick={handleClear}
          class="px-5 py-2 rounded text-sm tracking-wider cursor-pointer"
          style="font-family: 'Orbitron', sans-serif; background: rgba(255,0,100,0.2); border: 1px solid rgba(255,0,100,0.4); color: #ff3366;">
          ✕ CLEAR CHAT
        </button>
        <div class="flex items-center gap-2">
          <button onClick={handleSlowMode}
            class="px-5 py-2 rounded text-sm tracking-wider cursor-pointer"
            style={`font-family: 'Orbitron', sans-serif; border: 1px solid ${slowEnabled() ? '#9945ff' : 'rgba(123,45,255,0.3)'}; background: ${slowEnabled() ? 'rgba(123,45,255,0.3)' : 'transparent'}; color: ${slowEnabled() ? '#9945ff' : '#e0d0ff'};`}>
            {slowEnabled() ? '⏸ SLOW MODE ON' : '▶ SLOW MODE OFF'}
          </button>
          <input type="number" min="1" max="60" value={slowSecs()}
            onInput={e => setSlowSecs(parseInt(e.currentTarget.value) || 5)}
            class="w-16 px-2 py-2 rounded text-sm text-center"
            style="font-family: 'Share Tech Mono', monospace; background: transparent; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;" />
          <span class="text-xs opacity-50">sec</span>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Chat Feed */}
        <div class="glass-panel p-4">
          <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">◈ LIVE CHAT FEED</h3>
          <div class="h-80 overflow-y-auto space-y-1 pr-2" style="scrollbar-width: thin;">
            <For each={messages()} fallback={<div class="text-xs opacity-40 text-center py-8">No messages</div>}>
              {(m) => (
                <div class="text-xs leading-relaxed">
                  <span class="opacity-40 mr-2">{formatTime(m.timestamp)}</span>
                  <Show when={m.type === 'system'}>
                    <span style="color: #9945ff;" class="italic opacity-60">{m.text}</span>
                  </Show>
                  <Show when={m.type === 'chat'}>
                    <span style="color: #ff00aa;">{m.nickname}</span>
                    <span class="opacity-30 mx-1">&gt;</span>
                    <span style="color: #e0d0ff;" class="opacity-80">{m.text}</span>
                  </Show>
                </div>
              )}
            </For>
          </div>
        </div>

        {/* Listeners */}
        <div class="glass-panel p-4">
          <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">◈ CONNECTED LISTENERS</h3>
          <div class="h-80 overflow-y-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="text-left opacity-50" style="border-bottom: 1px solid rgba(123,45,255,0.15);">
                  <th class="py-2 pr-3">CALLSIGN</th>
                  <th class="py-2 pr-3">CONNECTED</th>
                  <th class="py-2 pr-3">MSGS</th>
                  <th class="py-2 pr-3">IP</th>
                  <th class="py-2">ACTION</th>
                </tr>
              </thead>
              <tbody>
                <For each={listeners()} fallback={<tr><td colspan="5" class="text-center py-8 opacity-40">No listeners</td></tr>}>
                  {(l) => (
                    <tr style="border-bottom: 1px solid rgba(123,45,255,0.08);">
                      <td class="py-2 pr-3" style="color: #ff00aa;">{l.nickname}</td>
                      <td class="py-2 pr-3 opacity-60">{new Date(l.connected_at).toLocaleTimeString('en-US', { hour12: false })}</td>
                      <td class="py-2 pr-3">{l.messages_sent}</td>
                      <td class="py-2 pr-3 opacity-40 font-mono">{l.ip_hash}</td>
                      <td class="py-2">
                        <Show when={banTarget() === l.nickname} fallback={
                          <button onClick={() => setBanTarget(l.nickname)}
                            class="px-2 py-1 rounded cursor-pointer text-[10px]"
                            style="background: rgba(255,0,100,0.15); border: 1px solid rgba(255,0,100,0.3); color: #ff3366;">
                            BAN
                          </button>
                        }>
                          <div class="flex gap-1 items-center">
                            <input type="number" min="1" max="1440" value={banMinutes()}
                              onInput={e => setBanMinutes(parseInt(e.currentTarget.value) || 30)}
                              class="w-12 px-1 py-1 rounded text-[10px] text-center"
                              style="background: transparent; border: 1px solid rgba(255,0,100,0.3); color: #ff3366;" />
                            <span class="text-[10px] opacity-40">min</span>
                            <button onClick={() => handleBan(l.nickname)}
                              class="px-2 py-1 rounded cursor-pointer text-[10px]"
                              style="background: rgba(255,0,0,0.3); border: 1px solid rgba(255,0,0,0.5); color: #ff4444;">
                              CONFIRM
                            </button>
                            <button onClick={() => setBanTarget(null)}
                              class="px-2 py-1 rounded cursor-pointer text-[10px]"
                              style="border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;">
                              ✕
                            </button>
                          </div>
                        </Show>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Active Bans */}
      <div class="glass-panel p-4">
        <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #ff3366;">⛔ ACTIVE BANS</h3>
        <Show when={bans().length > 0} fallback={<div class="text-xs opacity-40 text-center py-4">No active bans</div>}>
          <table class="w-full text-xs">
            <thead>
              <tr class="text-left opacity-50" style="border-bottom: 1px solid rgba(255,0,100,0.15);">
                <th class="py-2 pr-3">IP HASH</th>
                <th class="py-2 pr-3">EXPIRES</th>
                <th class="py-2 pr-3">REMAINING</th>
                <th class="py-2">ACTION</th>
              </tr>
            </thead>
            <tbody>
              <For each={bans()}>
                {(b) => (
                  <tr style="border-bottom: 1px solid rgba(255,0,100,0.08);">
                    <td class="py-2 pr-3 font-mono opacity-60">{b.ip_hash}</td>
                    <td class="py-2 pr-3 opacity-60">{new Date(b.expires).toLocaleTimeString('en-US', { hour12: false })}</td>
                    <td class="py-2 pr-3" style="color: #ff3366;">{b.remaining_minutes} min</td>
                    <td class="py-2">
                      <button onClick={() => handleUnban(b.ip_hash)}
                        class="px-2 py-1 rounded cursor-pointer text-[10px]"
                        style="background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.3); color: #00ff66;">
                        UNBAN
                      </button>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </div>
    </div>
  );
}
