import { createSignal, onMount, For, Show } from "solid-js";

interface VODEntry {
  id: string;
  room: string;
  title: string;
  filename: string;
  path: string;
  size: number;
  createdAt: number;
  date: string;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const apiBase = isDev ? "http://localhost:8080" : "";

export default function VODArchive(props: { onBack: () => void }) {
  const [vods, setVods] = createSignal<VODEntry[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [filter, setFilter] = createSignal("all");
  const [playing, setPlaying] = createSignal<string | null>(null);

  onMount(async () => {
    try {
      const res = await fetch(`${apiBase}/api/vods`);
      const data = await res.json();
      setVods(data.vods || []);
    } catch {
      setVods([]);
    }
    setLoading(false);
  });

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  const formatDate = (ts: number) => {
    return new Date(ts).toLocaleString("en-US", {
      month: "short", day: "numeric", year: "numeric",
      hour: "numeric", minute: "2-digit", hour12: true,
    });
  };

  const filtered = () => {
    if (filter() === "all") return vods();
    return vods().filter(v => v.room === filter());
  };

  const rooms = () => {
    const r = new Set(vods().map(v => v.room));
    return Array.from(r);
  };

  return (
    <div class="h-full w-full flex flex-col nebula-bg">
      {/* Header */}
      <header class="flex items-center justify-between px-4 py-2 glass-panel shrink-0" style={{ "border-radius": "0", "border-left": "none", "border-right": "none", "border-top": "none" }}>
        <div class="flex items-center gap-3">
          <button onClick={props.onBack} class="text-void-violet hover:text-void-glow transition-colors text-sm">
            ◂ BACK
          </button>
          <span class="text-void-violet font-display text-lg tracking-widest crt-glow">◈ VOD ARCHIVE</span>
        </div>
        <div class="flex items-center gap-2 text-xs">
          <span class="text-void-gray/60">{vods().length} recordings</span>
        </div>
      </header>

      {/* Filter bar */}
      <div class="px-4 py-3 flex gap-2 border-b border-void-violet/10">
        <button
          class="text-[10px] tracking-wider px-3 py-1 rounded transition-colors"
          classList={{
            "bg-void-violet/20 text-void-violet border border-void-violet/40": filter() === "all",
            "text-void-gray/60 border border-void-violet/10 hover:border-void-violet/30": filter() !== "all",
          }}
          onClick={() => setFilter("all")}
        >
          ALL
        </button>
        <For each={rooms()}>
          {(room) => (
            <button
              class="text-[10px] tracking-wider px-3 py-1 rounded transition-colors"
              classList={{
                "bg-void-violet/20 text-void-violet border border-void-violet/40": filter() === room,
                "text-void-gray/60 border border-void-violet/10 hover:border-void-violet/30": filter() !== room,
              }}
              onClick={() => setFilter(room)}
            >
              {room.toUpperCase().replace("/", " / ")}
            </button>
          )}
        </For>
      </div>

      {/* Content */}
      <div class="flex-1 overflow-y-auto p-4">
        <Show when={!loading()} fallback={
          <div class="text-center text-void-gray/50 py-20 text-sm tracking-wider">SCANNING ARCHIVE...</div>
        }>
          <Show when={filtered().length > 0} fallback={
            <div class="text-center text-void-gray/40 py-20">
              <div class="text-4xl mb-4 opacity-30">◈</div>
              <div class="text-sm tracking-wider">NO RECORDINGS FOUND</div>
              <div class="text-[10px] mt-2 text-void-gray/30">Recordings appear after a stream ends</div>
            </div>
          }>
            {/* Playing VOD */}
            <Show when={playing()}>
              <div class="mb-6 glass-panel rounded-lg overflow-hidden">
                <video
                  src={playing()!}
                  controls
                  autoplay
                  class="w-full max-h-[60vh] bg-black"
                />
                <div class="p-3 flex justify-between items-center">
                  <span class="text-xs text-void-gray/60">Playing VOD</span>
                  <button
                    onClick={() => setPlaying(null)}
                    class="text-xs text-void-violet hover:text-void-glow transition-colors"
                  >
                    ✕ CLOSE PLAYER
                  </button>
                </div>
              </div>
            </Show>

            {/* VOD grid */}
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <For each={filtered()}>
                {(vod) => (
                  <div
                    class="glass-panel rounded-lg overflow-hidden hover:border-void-violet/40 transition-all duration-300 cursor-pointer group"
                    onClick={() => setPlaying(vod.path)}
                  >
                    {/* Thumbnail placeholder */}
                    <div class="h-32 bg-void-deep flex items-center justify-center relative">
                      <span class="text-3xl text-void-violet/30 group-hover:text-void-violet/60 transition-colors">▶</span>
                      <div class="absolute bottom-2 right-2 text-[10px] bg-void-black/80 px-2 py-0.5 rounded text-void-gray/60">
                        {formatSize(vod.size)}
                      </div>
                    </div>
                    {/* Info */}
                    <div class="p-3">
                      <h3 class="text-xs text-void-cyan font-mono truncate mb-1">{vod.title}</h3>
                      <div class="flex justify-between text-[10px] text-void-gray/50">
                        <span>{vod.room}</span>
                        <span>{formatDate(vod.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
