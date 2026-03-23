import { For, createSignal, onCleanup } from "solid-js";

interface Reaction {
  id: number;
  emoji: string;
  x: number;
  createdAt: number;
}

interface Props {
  onReact: (emoji: string) => void;
}

const EMOJIS = ["🔥", "👀", "💀", "◈", "💜", "👏", "😂", "🎵"];
let reactionIdCounter = 0;

export const reactionStore = {
  _reactions: [] as Reaction[],
  _listeners: new Set<() => void>(),
  add(emoji: string) {
    const r: Reaction = {
      id: reactionIdCounter++,
      emoji,
      x: 10 + Math.random() * 80,
      createdAt: Date.now(),
    };
    this._reactions = [...this._reactions, r];
    this._notify();
    setTimeout(() => {
      this._reactions = this._reactions.filter(rx => rx.id !== r.id);
      this._notify();
    }, 3000);
  },
  subscribe(fn: () => void) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  },
  _notify() {
    this._listeners.forEach(fn => fn());
  },
  get() {
    return this._reactions;
  }
};

export default function ReactionOverlay(props: Props) {
  const [reactions, setReactions] = createSignal<Reaction[]>([]);
  const [showBar, setShowBar] = createSignal(false);

  const unsub = reactionStore.subscribe(() => {
    setReactions([...reactionStore.get()]);
  });
  onCleanup(unsub);

  return (
    <>
      {/* Floating reactions */}
      <div class="absolute inset-0 pointer-events-none overflow-hidden z-20">
        <For each={reactions()}>
          {(r) => (
            <div
              class="absolute text-3xl animate-reaction-float"
              style={{
                left: `${r.x}%`,
                bottom: "80px",
              }}
            >
              {r.emoji}
            </div>
          )}
        </For>
      </div>

      {/* Reaction bar toggle */}
      <div class="absolute bottom-4 left-4 z-30">
        <button
          class="text-void-violet/60 hover:text-void-violet text-xs tracking-wider transition-colors px-2 py-1 border border-void-violet/20 rounded hover:border-void-violet/40 bg-void-black/60 backdrop-blur-sm"
          onClick={() => setShowBar(!showBar())}
        >
          {showBar() ? "✕ CLOSE" : "◈ REACT"}
        </button>

        {showBar() && (
          <div class="absolute bottom-10 left-0 flex gap-1 p-2 glass-panel rounded-lg animate-fade-in">
            <For each={EMOJIS}>
              {(emoji) => (
                <button
                  class="text-2xl hover:scale-125 transition-transform duration-150 p-1 rounded hover:bg-void-violet/20"
                  onClick={() => { props.onReact(emoji); reactionStore.add(emoji); }}
                  title={emoji}
                >
                  {emoji}
                </button>
              )}
            </For>
          </div>
        )}
      </div>
    </>
  );
}
