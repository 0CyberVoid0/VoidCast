import { createSignal, onMount, onCleanup, For, Show } from "solid-js";

interface RoomInfo {
  name: string;
  path: string;
  live: boolean;
  viewers: number;
  title: string;
}

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const apiBase = isDev ? "http://localhost:8080" : "";

interface Props {
  currentRoom: string;
  onRoomChange: (room: string) => void;
}

export default function RoomSelector(props: Props) {
  const [rooms, setRooms] = createSignal<RoomInfo[]>([]);
  const [expanded, setExpanded] = createSignal(false);

  const fetchRooms = async () => {
    try {
      const res = await fetch(`${apiBase}/api/rooms`);
      const data = await res.json();
      setRooms(data.rooms || []);
    } catch {
      // silent
    }
  };

  onMount(() => {
    fetchRooms();
    const iv = setInterval(fetchRooms, 5000);
    onCleanup(() => clearInterval(iv));
  });

  const currentRoomInfo = () => rooms().find(r => r.path === props.currentRoom);
  const liveCount = () => rooms().filter(r => r.live).length;

  return (
    <div class="relative">
      {/* Compact room indicator */}
      <button
        class="flex items-center gap-2 text-xs px-3 py-1.5 rounded border border-void-violet/20 hover:border-void-violet/40 bg-void-black/40 transition-all"
        onClick={() => setExpanded(!expanded())}
      >
        <Show when={currentRoomInfo()?.live}>
          <span class="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
        </Show>
        <span class="text-void-gray/80 tracking-wider">{currentRoomInfo()?.name || "Main Stage"}</span>
        <Show when={liveCount() > 1}>
          <span class="text-[9px] bg-void-violet/20 text-void-violet px-1.5 py-0.5 rounded-full">{liveCount()} LIVE</span>
        </Show>
        <span class="text-void-gray/40 text-[10px]">{expanded() ? "▲" : "▼"}</span>
      </button>

      {/* Dropdown */}
      <Show when={expanded()}>
        <div class="absolute top-full left-0 mt-1 z-50 glass-panel rounded-lg overflow-hidden min-w-[200px] animate-fade-in">
          <For each={rooms()}>
            {(room) => (
              <button
                class="w-full text-left px-4 py-3 flex items-center justify-between hover:bg-void-violet/10 transition-colors border-b border-void-violet/5 last:border-0"
                classList={{ "bg-void-violet/5": room.path === props.currentRoom }}
                onClick={() => {
                  props.onRoomChange(room.path);
                  setExpanded(false);
                }}
              >
                <div class="flex items-center gap-2">
                  <span
                    class="w-2 h-2 rounded-full"
                    classList={{
                      "bg-red-500 animate-pulse": room.live,
                      "bg-void-gray/30": !room.live,
                    }}
                  />
                  <span class="text-xs text-void-cyan font-mono">{room.name}</span>
                </div>
                <div class="flex items-center gap-2">
                  <Show when={room.live}>
                    <span class="text-[9px] text-void-gray/50">{room.viewers} watching</span>
                  </Show>
                  <span class="text-[9px] text-void-gray/30">{room.live ? "LIVE" : "OFFLINE"}</span>
                </div>
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
