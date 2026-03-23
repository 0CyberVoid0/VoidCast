import { createSignal, onMount, onCleanup, For, Show } from 'solid-js';
import { getSchedule, addScheduleEntry, removeScheduleEntry } from '../api';

const ROOMS = [
  { id: 'live/stream', name: 'Main Stage' },
  { id: 'live/music', name: 'Music Lounge' },
  { id: 'live/ctf', name: 'CTF Arena' },
];

export default function ScheduleManager() {
  const [entries, setEntries] = createSignal<any[]>([]);
  const [title, setTitle] = createSignal('');
  const [desc, setDesc] = createSignal('');
  const [room, setRoom] = createSignal('live/stream');
  const [dateTime, setDateTime] = createSignal('');
  const [msg, setMsg] = createSignal('');
  const [adding, setAdding] = createSignal(false);

  const refresh = async () => {
    try {
      const s = await getSchedule();
      setEntries(s?.schedule ?? s?.entries ?? s ?? []);
    } catch { setEntries([]); }
  };

  onMount(refresh);
  const iv = setInterval(refresh, 5000);
  onCleanup(() => clearInterval(iv));

  const flash = (text: string) => { setMsg(text); setTimeout(() => setMsg(''), 3000); };

  const handleAdd = async () => {
    if (!title().trim()) return flash('Title required');
    if (!dateTime()) return flash('Date/time required');
    setAdding(true);
    try {
      const isoTime = new Date(dateTime()).toISOString();
      await addScheduleEntry(title().trim(), isoTime, room(), desc().trim());
      flash('Stream scheduled');
      setTitle(''); setDesc(''); setDateTime('');
      refresh();
    } catch (e: any) { flash('Error: ' + e.message); }
    setAdding(false);
  };

  const handleRemove = async (id: string) => {
    try {
      await removeScheduleEntry(id);
      flash('Entry removed');
      refresh();
    } catch (e: any) { flash('Error: ' + e.message); }
  };

  const formatDate = (ts: number | string) => {
    const d = new Date(ts);
    return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const timeUntil = (ts: number | string) => {
    const diff = (new Date(ts).getTime() - Date.now()) / 1000;
    if (diff < 0) return 'PAST';
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
    return `${Math.floor(diff / 86400)}d ${Math.floor((diff % 86400) / 3600)}h`;
  };

  const isPast = (ts: number | string) => new Date(ts).getTime() < Date.now();

  const roomName = (id: string) => ROOMS.find(r => r.id === id)?.name ?? id;

  return (
    <div class="space-y-4 max-w-4xl">
      {msg() && <div class="text-xs px-3 py-2 rounded" style="background: rgba(123,45,255,0.15); color: #9945ff;">{msg()}</div>}

      {/* Add Schedule */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">✚ SCHEDULE STREAM</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="text-xs opacity-50 block mb-1">TITLE</label>
            <input type="text" value={title()} onInput={e => setTitle(e.currentTarget.value)}
              placeholder="Stream title..."
              class="w-full px-3 py-2 bg-transparent rounded text-sm focus:outline-none"
              style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;" />
          </div>
          <div>
            <label class="text-xs opacity-50 block mb-1">DATE & TIME</label>
            <input type="datetime-local" value={dateTime()} onInput={e => setDateTime(e.currentTarget.value)}
              class="w-full px-3 py-2 bg-transparent rounded text-sm focus:outline-none"
              style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff; color-scheme: dark;" />
          </div>
          <div>
            <label class="text-xs opacity-50 block mb-1">ROOM</label>
            <div class="flex gap-2">
              {ROOMS.map(r => (
                <button onClick={() => setRoom(r.id)}
                  class="px-3 py-2 rounded text-xs cursor-pointer flex-1"
                  style={`font-family: 'Share Tech Mono', monospace; border: 1px solid ${room() === r.id ? '#9945ff' : 'rgba(123,45,255,0.2)'}; background: ${room() === r.id ? 'rgba(123,45,255,0.2)' : 'transparent'}; color: ${room() === r.id ? '#9945ff' : '#e0d0ff'};`}>
                  {r.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label class="text-xs opacity-50 block mb-1">DESCRIPTION (optional)</label>
            <input type="text" value={desc()} onInput={e => setDesc(e.currentTarget.value)}
              placeholder="What's the stream about..."
              class="w-full px-3 py-2 bg-transparent rounded text-sm focus:outline-none"
              style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;" />
          </div>
        </div>
        <button onClick={handleAdd} disabled={adding()}
          class="mt-4 px-6 py-2 rounded text-sm font-bold tracking-wider cursor-pointer"
          style={`font-family: 'Orbitron', sans-serif; background: ${adding() ? '#333' : '#7b2dff'}; color: white; border: none;`}>
          {adding() ? 'SCHEDULING...' : 'ADD TO SCHEDULE'}
        </button>
      </div>

      {/* Schedule List */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">📅 UPCOMING STREAMS</h3>
        <Show when={entries().length > 0} fallback={<div class="text-xs opacity-40 text-center py-8">No streams scheduled</div>}>
          <div class="space-y-2">
            <For each={entries()}>
              {(entry) => (
                <div class={`flex items-center justify-between p-3 rounded ${isPast(entry.startsAt) ? 'opacity-40' : ''}`}
                  style="background: rgba(123,45,255,0.05); border: 1px solid rgba(123,45,255,0.1);">
                  <div class="flex-1">
                    <div class="flex items-center gap-3">
                      <span class="text-sm font-bold" style="color: #e0d0ff;">{entry.title}</span>
                      <span class="text-[10px] px-2 py-0.5 rounded" style="background: rgba(123,45,255,0.15); color: #9945ff;">
                        {roomName(entry.room)}
                      </span>
                      <Show when={!isPast(entry.startsAt)}>
                        <span class="text-[10px] px-2 py-0.5 rounded" style="background: rgba(0,255,100,0.1); color: #00ff66;">
                          in {timeUntil(entry.startsAt)}
                        </span>
                      </Show>
                      <Show when={isPast(entry.startsAt)}>
                        <span class="text-[10px] px-2 py-0.5 rounded" style="background: rgba(255,0,100,0.1); color: #ff3366;">
                          PAST
                        </span>
                      </Show>
                    </div>
                    <div class="text-xs opacity-50 mt-1">
                      {formatDate(entry.startsAt)}
                      {entry.description && <span class="ml-2 opacity-70">— {entry.description}</span>}
                    </div>
                  </div>
                  <button onClick={() => handleRemove(entry.id)}
                    class="px-3 py-1 rounded cursor-pointer text-xs ml-3"
                    style="background: rgba(255,0,100,0.1); border: 1px solid rgba(255,0,100,0.3); color: #ff3366;">
                    ✕
                  </button>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
