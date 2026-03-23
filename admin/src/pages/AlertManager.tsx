import { createSignal, For } from 'solid-js';
import { sendAlert } from '../api';

const PRESETS = [
  { label: '🔥 HYPE', message: 'GET HYPE! The void is vibrating!', type: 'hype' },
  { label: '🎵 MUSIC', message: 'New track incoming...', type: 'music' },
  { label: '💀 RAID', message: 'RAID INCOMING! Brace the void!', type: 'raid' },
  { label: '◈ EVENT', message: 'Something is happening in the void...', type: 'event' },
  { label: '🎯 CTF', message: 'CTF Challenge dropping NOW!', type: 'ctf' },
  { label: '👋 BRB', message: 'Stepping away from the void. Back shortly.', type: 'brb' },
];

const MILESTONES = [5, 10, 25, 50, 100, 250, 500];

export default function AlertManager() {
  const [customMsg, setCustomMsg] = createSignal('');
  const [customType, setCustomType] = createSignal('custom');
  const [msg, setMsg] = createSignal('');
  const [sending, setSending] = createSignal(false);
  const [history, setHistory] = createSignal<{text: string; time: string; type: string}[]>([]);

  const flash = (text: string) => { setMsg(text); setTimeout(() => setMsg(''), 3000); };

  const send = async (message: string, type: string) => {
    setSending(true);
    try {
      await sendAlert(message, type);
      setHistory(prev => [{ text: message, time: new Date().toLocaleTimeString('en-US', { hour12: false }), type }, ...prev.slice(0, 19)]);
      flash(`Alert sent: ${message.slice(0, 50)}`);
    } catch (e: any) { flash('Error: ' + e.message); }
    setSending(false);
  };

  const handleCustom = () => {
    if (!customMsg().trim()) return flash('Message required');
    send(customMsg().trim(), customType());
    setCustomMsg('');
  };

  return (
    <div class="space-y-4 max-w-4xl">
      {msg() && <div class="text-xs px-3 py-2 rounded" style="background: rgba(123,45,255,0.15); color: #9945ff;">{msg()}</div>}

      {/* Quick Presets */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">⚡ QUICK ALERTS</h3>
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
          {PRESETS.map(p => (
            <button onClick={() => send(p.message, p.type)} disabled={sending()}
              class="p-3 rounded text-sm cursor-pointer transition-all hover:scale-[1.02]"
              style="font-family: 'Share Tech Mono', monospace; background: rgba(123,45,255,0.08); border: 1px solid rgba(123,45,255,0.2); color: #e0d0ff; text-align: left;">
              <div class="text-lg mb-1">{p.label}</div>
              <div class="text-xs opacity-50 truncate">{p.message}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Custom Alert */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">✎ CUSTOM ALERT</h3>
        <div class="space-y-3">
          <input type="text" value={customMsg()} onInput={e => setCustomMsg(e.currentTarget.value)}
            placeholder="Type your alert message..."
            maxLength={200}
            class="w-full px-4 py-3 bg-transparent rounded text-sm focus:outline-none"
            style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;"
            onKeyDown={e => e.key === 'Enter' && handleCustom()} />
          <div class="flex items-center gap-3">
            <div class="flex gap-2">
              {['custom', 'milestone', 'hype', 'warning'].map(t => (
                <button onClick={() => setCustomType(t)}
                  class="px-3 py-1 rounded text-xs cursor-pointer"
                  style={`border: 1px solid ${customType() === t ? '#9945ff' : 'rgba(123,45,255,0.2)'}; background: ${customType() === t ? 'rgba(123,45,255,0.2)' : 'transparent'}; color: ${customType() === t ? '#9945ff' : '#e0d0ff'};`}>
                  {t.toUpperCase()}
                </button>
              ))}
            </div>
            <div class="flex-1" />
            <span class="text-xs opacity-30">{customMsg().length}/200</span>
            <button onClick={handleCustom} disabled={sending()}
              class="px-6 py-2 rounded text-sm font-bold tracking-wider cursor-pointer"
              style={`font-family: 'Orbitron', sans-serif; background: ${sending() ? '#333' : '#7b2dff'}; color: white; border: none;`}>
              {sending() ? '...' : 'SEND'}
            </button>
          </div>
        </div>
      </div>

      {/* Milestone Reference */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">🏆 MILESTONE TRIGGERS</h3>
        <p class="text-xs opacity-50 mb-3">Auto-fire when viewer count hits these thresholds:</p>
        <div class="flex gap-2 flex-wrap">
          {MILESTONES.map(m => (
            <div class="px-4 py-2 rounded text-sm" style="background: rgba(123,45,255,0.08); border: 1px solid rgba(123,45,255,0.15); color: #e0d0ff;">
              <span style="color: #9945ff; font-weight: bold;">{m}</span>
              <span class="text-xs opacity-40 ml-1">viewers</span>
            </div>
          ))}
        </div>
      </div>

      {/* Alert History */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">📜 ALERT HISTORY (this session)</h3>
        <div class="space-y-1 max-h-60 overflow-y-auto" style="scrollbar-width: thin;">
          <For each={history()} fallback={<div class="text-xs opacity-40 text-center py-4">No alerts sent yet</div>}>
            {(h) => (
              <div class="flex items-center gap-3 text-xs py-1" style="border-bottom: 1px solid rgba(123,45,255,0.05);">
                <span class="opacity-30 w-16">{h.time}</span>
                <span class="px-2 py-0.5 rounded text-[10px]" style="background: rgba(123,45,255,0.1); color: #9945ff;">{h.type}</span>
                <span class="opacity-70">{h.text}</span>
              </div>
            )}
          </For>
        </div>
      </div>
    </div>
  );
}
