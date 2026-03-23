import { createSignal, onMount, onCleanup, For, Show } from 'solid-js';
import { getRooms } from '../api';

export default function RoomManager() {
  const [rooms, setRooms] = createSignal<any[]>([]);

  const refresh = async () => {
    try {
      const r = await getRooms();
      setRooms(r?.rooms ?? []);
    } catch { setRooms([]); }
  };

  onMount(refresh);
  const iv = setInterval(refresh, 3000);
  onCleanup(() => clearInterval(iv));

  const totalViewers = () => rooms().reduce((a, r) => a + (r.viewers ?? 0), 0);
  const liveCount = () => rooms().filter(r => r.live).length;

  const roomIcon = (name: string) => {
    if (name.includes('Music')) return '🎵';
    if (name.includes('CTF')) return '🎯';
    return '📡';
  };

  return (
    <div class="space-y-4 max-w-4xl">
      {/* Summary */}
      <div class="grid grid-cols-3 gap-3">
        <div class="glass-panel p-4 text-center">
          <div class="text-xs tracking-widest opacity-50 mb-2" style="font-family: 'Orbitron', sans-serif;">ROOMS</div>
          <div class="text-3xl font-bold" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">{rooms().length}</div>
        </div>
        <div class="glass-panel p-4 text-center">
          <div class="text-xs tracking-widest opacity-50 mb-2" style="font-family: 'Orbitron', sans-serif;">LIVE</div>
          <div class="text-3xl font-bold" style={`font-family: 'Orbitron', sans-serif; color: ${liveCount() > 0 ? '#00ff66' : '#ff3366'};`}>{liveCount()}</div>
        </div>
        <div class="glass-panel p-4 text-center">
          <div class="text-xs tracking-widest opacity-50 mb-2" style="font-family: 'Orbitron', sans-serif;">TOTAL VIEWERS</div>
          <div class="text-3xl font-bold" style="font-family: 'Orbitron', sans-serif; color: #00f0ff;">{totalViewers()}</div>
        </div>
      </div>

      {/* Room Cards */}
      <div class="space-y-3">
        <For each={rooms()} fallback={<div class="glass-panel p-8 text-center text-sm opacity-40">No rooms configured</div>}>
          {(room) => (
            <div class="glass-panel p-5">
              <div class="flex items-start justify-between">
                <div class="flex items-center gap-4">
                  <div class="text-3xl">{roomIcon(room.name)}</div>
                  <div>
                    <div class="flex items-center gap-3">
                      <h3 class="text-lg font-bold" style="font-family: 'Orbitron', sans-serif; color: #e0d0ff;">{room.name}</h3>
                      <div class="flex items-center gap-2">
                        <div class={`w-2.5 h-2.5 rounded-full ${room.live ? 'pulse-live' : ''}`}
                          style={`background: ${room.live ? '#00ff66' : '#ff3366'};`} />
                        <span class="text-xs font-bold" style={`color: ${room.live ? '#00ff66' : '#ff3366'};`}>
                          {room.live ? 'LIVE' : 'OFFLINE'}
                        </span>
                      </div>
                    </div>
                    <div class="text-xs opacity-40 mt-1 font-mono">{room.path}</div>
                  </div>
                </div>
                <div class="text-right">
                  <div class="text-2xl font-bold" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">{room.viewers ?? 0}</div>
                  <div class="text-xs opacity-40">viewers</div>
                </div>
              </div>

              <Show when={room.live}>
                <div class="mt-4 pt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs"
                  style="border-top: 1px solid rgba(123,45,255,0.1);">
                  <div>
                    <span class="opacity-40">SOURCE</span>
                    <div class="mt-1">{room.source_type ?? 'rtmp'}</div>
                  </div>
                  <div>
                    <span class="opacity-40">TRACKS</span>
                    <div class="mt-1">{room.tracks ?? '—'}</div>
                  </div>
                  <div>
                    <span class="opacity-40">READERS</span>
                    <div class="mt-1">{room.readers ?? 0}</div>
                  </div>
                  <div>
                    <span class="opacity-40">STREAM KEY</span>
                    <div class="mt-1 font-mono">{room.path?.split('/').pop() ?? '—'}</div>
                  </div>
                </div>
              </Show>
            </div>
          )}
        </For>
      </div>

      {/* Connection Info */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">📡 OBS CONNECTION</h3>
        <div class="space-y-2 text-sm">
          <div class="flex gap-4">
            <span class="opacity-40 w-28">RTMP URL</span>
            <code class="text-xs px-2 py-1 rounded" style="background: rgba(123,45,255,0.08); color: #e0d0ff;">rtmp://localhost:1935/live</code>
          </div>
          <div class="flex gap-4">
            <span class="opacity-40 w-28">Stream Keys</span>
            <div class="flex gap-2">
              {['stream', 'music', 'ctf'].map(k => (
                <code class="text-xs px-2 py-1 rounded" style="background: rgba(123,45,255,0.08); color: #9945ff;">{k}</code>
              ))}
            </div>
          </div>
          <div class="flex gap-4">
            <span class="opacity-40 w-28">Auth</span>
            <span class="text-xs" style="color: #00ff66;">Required (user + pass from .env)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
