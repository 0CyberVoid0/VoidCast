import { createSignal, onMount, For, Show } from "solid-js";

interface ScheduleEntry {
  id: string;
  title: string;
  description?: string;
  room: string;
  startsAt: number;
  duration: number;
  date: string;
  time: string;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const apiBase = isDev ? "http://localhost:8080" : "";

export default function Schedule() {
  const [schedule, setSchedule] = createSignal<ScheduleEntry[]>([]);
  const [loading, setLoading] = createSignal(true);

  const fetchSchedule = async () => {
    try {
      const res = await fetch(`${apiBase}/api/schedule`);
      const data = await res.json();
      setSchedule(data.schedule || []);
    } catch {
      setSchedule([]);
    }
    setLoading(false);
  };

  onMount(fetchSchedule);

  const isLive = (entry: ScheduleEntry) => {
    const now = Date.now();
    const end = entry.startsAt + entry.duration * 60 * 1000;
    return now >= entry.startsAt && now < end;
  };

  const isUpcoming = (entry: ScheduleEntry) => {
    return Date.now() < entry.startsAt;
  };

  const timeUntil = (ts: number) => {
    const diff = ts - Date.now();
    if (diff < 0) return "NOW";
    const hours = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (hours > 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleString("en-US", {
      weekday: "short", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit", hour12: true,
    });
  };

  return (
    <div class="glass-panel rounded-lg p-4 mx-4 mb-4">
      <div class="flex items-center justify-between mb-3">
        <span class="text-[10px] text-void-violet/60 tracking-[0.2em] uppercase">◈ Upcoming Broadcasts</span>
        <span class="text-[10px] text-void-gray/40">{schedule().length} scheduled</span>
      </div>

      <Show when={!loading()} fallback={
        <div class="text-center text-void-gray/40 py-4 text-[10px] tracking-wider">LOADING...</div>
      }>
        <Show when={schedule().length > 0} fallback={
          <div class="text-center text-void-gray/30 py-6 text-xs">
            No upcoming broadcasts scheduled
          </div>
        }>
          <div class="space-y-2">
            <For each={schedule()}>
              {(entry) => (
                <div
                  class="border rounded-lg p-3 transition-all duration-300"
                  classList={{
                    "border-green-500/40 bg-green-500/5": isLive(entry),
                    "border-void-violet/20 bg-void-violet/5 hover:border-void-violet/40": isUpcoming(entry),
                    "border-void-gray/10 opacity-60": !isLive(entry) && !isUpcoming(entry),
                  }}
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2 mb-1">
                        <Show when={isLive(entry)}>
                          <span class="text-[9px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded tracking-wider uppercase">LIVE NOW</span>
                        </Show>
                        <h4 class="text-sm text-void-cyan font-mono truncate">{entry.title}</h4>
                      </div>
                      <Show when={entry.description}>
                        <p class="text-[11px] text-void-gray/50 mb-1 line-clamp-2">{entry.description}</p>
                      </Show>
                      <div class="flex items-center gap-3 text-[10px] text-void-gray/40">
                        <span>{formatTime(entry.startsAt)}</span>
                        <span>·</span>
                        <span>{entry.duration}min</span>
                        <span>·</span>
                        <span class="text-void-violet/50">{entry.room}</span>
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      <Show when={isUpcoming(entry)}>
                        <div class="text-xs text-void-violet font-mono">{timeUntil(entry.startsAt)}</div>
                        <div class="text-[9px] text-void-gray/30 tracking-wider">UNTIL LIVE</div>
                      </Show>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
