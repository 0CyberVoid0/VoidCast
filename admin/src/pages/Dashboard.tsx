import { createSignal, onMount, onCleanup, For, Show } from 'solid-js';
import { getStats, getRooms, getPollStatus, getSchedule } from '../api';
import { formatBytes, formatDuration } from '../utils';

function StatCard(props: { title: string; children: any; span?: number }) {
  return (
    <div class={`glass-panel p-5 ${props.span ? `md:col-span-${props.span}` : ''}`}>
      <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">{props.title}</h3>
      {props.children}
    </div>
  );
}

function BigNum(props: { label: string; value: () => string | number; color?: string }) {
  return (
    <div class="text-center">
      <div class="text-3xl font-bold animate-in" style={`font-family: 'Orbitron', sans-serif; color: ${props.color ?? '#e0d0ff'};`}>{props.value()}</div>
      <div class="text-xs mt-1 opacity-50">{props.label}</div>
    </div>
  );
}

function MiniBar(props: { label: string; value: () => string; pct: () => number }) {
  return (
    <div class="mb-2">
      <div class="flex justify-between text-xs mb-1">
        <span class="opacity-60">{props.label}</span>
        <span>{props.value()}</span>
      </div>
      <div class="w-full h-1.5 rounded" style="background: rgba(123,45,255,0.15);">
        <div class="h-full rounded transition-all duration-500" style={`width: ${Math.min(props.pct(), 100)}%; background: linear-gradient(90deg, #7b2dff, #9945ff);`} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = createSignal<any>({});
  const [rooms, setRooms] = createSignal<any[]>([]);
  const [poll, setPoll] = createSignal<any>(null);
  const [nextStream, setNextStream] = createSignal<any>(null);
  const [timeline, setTimeline] = createSignal<number[]>([]);
  const [streamUptime, setStreamUptime] = createSignal(0);

  const pollData = async () => {
    try {
      const [s, r, p, sched] = await Promise.all([
        getStats(),
        getRooms().catch(() => ({ rooms: [] })),
        getPollStatus().catch(() => null),
        getSchedule().catch(() => []),
      ]);
      setStats(s);
      setRooms(r?.rooms ?? []);
      setPoll(p?.poll ?? null);
      setTimeline(prev => [...prev.slice(-59), s.listeners?.current ?? 0]);
      if (s.stream?.uptime != null) setStreamUptime(s.stream.uptime);

      // Find next upcoming stream
      const entries = sched?.entries ?? sched ?? [];
      const upcoming = entries
        .filter((e: any) => new Date(e.time).getTime() > Date.now())
        .sort((a: any, b: any) => new Date(a.time).getTime() - new Date(b.time).getTime());
      setNextStream(upcoming[0] ?? null);
    } catch {}
  };

  onMount(pollData);
  const iv = setInterval(pollData, 2000);
  const uptimeIv = setInterval(() => {
    if (stats()?.stream?.live) setStreamUptime(v => v + 1);
  }, 1000);
  onCleanup(() => { clearInterval(iv); clearInterval(uptimeIv); });

  const s = stats;
  const liveRooms = () => rooms().filter(r => r.live);

  const timeUntil = (iso: string) => {
    const diff = (new Date(iso).getTime() - Date.now()) / 1000;
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
    return `${Math.floor(diff / 86400)}d`;
  };

  return (
    <div class="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
      {/* Row 1: Core Stats */}
      <StatCard title="◈ LISTENERS">
        <div class="flex justify-around">
          <BigNum label="CURRENT" value={() => s()?.listeners?.current ?? 0} color="#00ff66" />
          <BigNum label="PEAK" value={() => s()?.listeners?.peak ?? 0} color="#9945ff" />
          <BigNum label="UNIQUE" value={() => s()?.listeners?.unique ?? 0} color="#ff00aa" />
        </div>
      </StatCard>

      <StatCard title="▶ STREAM STATUS">
        <div class="flex items-center gap-2 mb-3">
          <div
            class={`w-3 h-3 rounded-full ${s()?.stream?.live ? 'pulse-live' : ''}`}
            style={`background: ${s()?.stream?.live ? '#00ff66' : '#ff3366'};`}
          />
          <span class="text-sm font-bold" style={`color: ${s()?.stream?.live ? '#00ff66' : '#ff3366'};`}>
            {s()?.stream?.live ? 'LIVE' : 'OFFLINE'}
          </span>
        </div>
        <div class="text-xs space-y-1 opacity-70">
          <div>UPTIME: {formatDuration(streamUptime())}</div>
          <div>MODE: {s()?.stream?.mode ?? '—'}</div>
          <div>BITRATE: {s()?.stream?.bitrate ? formatBytes(s().stream.bitrate) + '/s' : '—'}</div>
        </div>
      </StatCard>

      <StatCard title="✦ CHAT STATS">
        <div class="flex justify-around">
          <BigNum label="TOTAL" value={() => s()?.chat?.total_messages ?? 0} />
          <BigNum label="MSG/MIN" value={() => (s()?.chat?.messages_per_min ?? 0).toFixed(1)} />
          <BigNum label="RATE LTD" value={() => s()?.chat?.rate_limited ?? 0} color="#ff3366" />
        </div>
      </StatCard>

      <StatCard title="⚙ SERVER HEALTH">
        <MiniBar label="UPTIME" value={() => formatDuration(s()?.server_uptime ?? 0)} pct={() => 100} />
        <MiniBar label="GOROUTINES" value={() => String(s()?.goroutines ?? 0)} pct={() => Math.min((s()?.goroutines ?? 0) / 200 * 100, 100)} />
        <MiniBar label="MEMORY" value={() => formatBytes(s()?.memory ?? 0)} pct={() => Math.min((s()?.memory ?? 0) / (512 * 1024 * 1024) * 100, 100)} />
      </StatCard>

      {/* Row 2: Rooms + Poll + Schedule */}
      <div class="glass-panel p-5 md:col-span-2">
        <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">📡 ROOMS</h3>
        <div class="space-y-2">
          <For each={rooms()} fallback={<div class="text-xs opacity-40">No rooms</div>}>
            {(room) => (
              <div class="flex items-center justify-between py-2" style="border-bottom: 1px solid rgba(123,45,255,0.08);">
                <div class="flex items-center gap-3">
                  <div class={`w-2 h-2 rounded-full ${room.live ? 'pulse-live' : ''}`}
                    style={`background: ${room.live ? '#00ff66' : '#ff3366'};`} />
                  <span class="text-sm" style="color: #e0d0ff;">{room.name}</span>
                </div>
                <div class="flex items-center gap-4 text-xs">
                  <span class="opacity-50">{room.viewers ?? 0} viewers</span>
                  <span class={room.live ? '' : 'opacity-30'} style={`color: ${room.live ? '#00ff66' : '#ff3366'};`}>
                    {room.live ? 'LIVE' : 'OFF'}
                  </span>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">📊 ACTIVE POLL</h3>
        <Show when={poll()} fallback={<div class="text-xs opacity-40 text-center py-4">No active poll</div>}>
          <p class="text-sm mb-2 truncate" style="color: #e0d0ff;">{poll()?.question}</p>
          <div class="flex items-center gap-2 text-xs">
            <span style="color: #9945ff;">{Object.values((poll()?.votes as Record<string, number>) ?? {}).reduce((a: number, b: number) => a + b, 0)} votes</span>
            <Show when={poll()?.remaining_seconds > 0}>
              <span class="opacity-40">·</span>
              <span style="color: #00ff66;">{Math.floor(poll().remaining_seconds / 60)}:{String(poll().remaining_seconds % 60).padStart(2, '0')}</span>
            </Show>
          </div>
        </Show>
      </div>

      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">📅 NEXT STREAM</h3>
        <Show when={nextStream()} fallback={<div class="text-xs opacity-40 text-center py-4">Nothing scheduled</div>}>
          <p class="text-sm mb-1 truncate" style="color: #e0d0ff;">{nextStream()?.title}</p>
          <div class="flex items-center gap-2 text-xs">
            <span style="color: #00ff66;">in {timeUntil(nextStream()?.time)}</span>
            <span class="opacity-30">·</span>
            <span class="opacity-50">{new Date(nextStream()?.time).toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}</span>
          </div>
        </Show>
      </div>

      {/* Row 3: Timeline */}
      <div class="md:col-span-2 xl:col-span-4 glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">◈ LISTENER TIMELINE</h3>
        <svg viewBox="0 0 600 120" class="w-full" style="height: 120px;">
          <defs>
            <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#7b2dff" stop-opacity="0.3" />
              <stop offset="100%" stop-color="#7b2dff" stop-opacity="0" />
            </linearGradient>
          </defs>
          {(() => {
            const data = timeline();
            if (data.length < 2) return null;
            const max = Math.max(...data, 1);
            const points = data.map((v, i) => `${(i / (data.length - 1)) * 600},${110 - (v / max) * 100}`).join(' ');
            const areaPoints = points + ` 600,110 0,110`;
            return (
              <>
                <polygon points={areaPoints} fill="url(#tg)" />
                <polyline points={points} fill="none" stroke="#9945ff" stroke-width="2" />
              </>
            );
          })()}
          <line x1="0" y1="110" x2="600" y2="110" stroke="rgba(123,45,255,0.2)" stroke-width="1" />
        </svg>
      </div>
    </div>
  );
}
