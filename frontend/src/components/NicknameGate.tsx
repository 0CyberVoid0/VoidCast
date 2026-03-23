import { createSignal, onMount, onCleanup, For, Show } from "solid-js";

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const apiBase = isDev ? "http://localhost:8080" : "";

interface Props { onEnter: (name: string) => void; }

const MATRIX_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%^&*(){}[]|;:,.<>?/~`\u25C8\u2588\u2593\u2591\u2580";

export default function NicknameGate(props: Props) {
  const [value, setValue] = createSignal("");
  const [discordEnabled, setDiscordEnabled] = createSignal(false);
  const [dataStreams, setDataStreams] = createSignal<Array<{ id: number; left: number; delay: number; speed: number; chars: string[] }>>([]);

  const isMobile = () => window.innerWidth < 768;

  onMount(() => {
    fetch(`${apiBase}/api/auth/status`)
      .then(r => r.json())
      .then(d => setDiscordEnabled(d.discord_enabled))
      .catch(() => {});

    // Reduce particle count on mobile
    const streamCount = isMobile() ? 8 : 20;
    const streams: typeof dataStreams extends () => infer T ? T : never = [];
    for (let i = 0; i < streamCount; i++) {
      const chars: string[] = [];
      for (let j = 0; j < 15 + Math.floor(Math.random() * 20); j++) {
        chars.push(MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)]);
      }
      streams.push({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 10,
        speed: 8 + Math.random() * 15,
        chars,
      });
    }
    setDataStreams(streams);
  });

  const submit = (e: Event) => {
    e.preventDefault();
    const name = value().trim();
    if (name.length > 0) props.onEnter(name);
  };

  const particleColors = ["var(--color-accent)", "var(--color-glow)", "var(--color-secondary)", "var(--color-accent)", "var(--color-glow)", "var(--color-primary)", "var(--color-secondary)", "var(--color-accent)"];
  const particleCount = isMobile() ? 25 : 60;

  return (
    <div class="h-full w-full flex items-center justify-center relative overflow-hidden nebula-bg"
         style={{ background: "radial-gradient(ellipse at center, var(--color-dark) 0%, var(--color-deep) 40%, var(--color-black) 80%)" }}>

      {/* Portal rings */}
      <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            class="absolute rounded-full border"
            style={{
              width: `${200 + i * 120}px`,
              height: `${200 + i * 120}px`,
              "border-color": `color-mix(in srgb, var(--color-accent) ${Math.max(2, 12 - i * 1.5)}%, transparent)`,
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              animation: `ring-pulse ${3 + i * 0.5}s ease-in-out ${i * 0.3}s infinite, portal-spin ${20 + i * 5}s linear ${i % 2 === 0 ? '' : 'reverse'} infinite`,
              "box-shadow": `0 0 ${15 + i * 5}px color-mix(in srgb, var(--color-accent) ${Math.max(1, 5 - i * 0.5)}%, transparent), inset 0 0 ${15 + i * 5}px color-mix(in srgb, var(--color-accent) ${Math.max(1, 3 - i * 0.3)}%, transparent)`,
            }}
          />
        ))}
      </div>

      {/* Data stream effect */}
      <div class="absolute inset-0 overflow-hidden pointer-events-none mobile-reduce-particles">
        <For each={dataStreams()}>
          {(stream) => (
            <div
              class="absolute text-[10px] leading-[1.2] font-mono"
              style={{
                left: `${stream.left}%`,
                top: "-20%",
                color: "color-mix(in srgb, var(--color-accent) 15%, transparent)",
                "text-shadow": "0 0 4px color-mix(in srgb, var(--color-accent) 30%, transparent)",
                animation: `data-fall ${stream.speed}s linear ${stream.delay}s infinite`,
                "writing-mode": "vertical-rl",
              }}
            >
              {stream.chars.join("\n")}
            </div>
          )}
        </For>
      </div>

      {/* Floating particles */}
      <div class="absolute inset-0 overflow-hidden pointer-events-none mobile-reduce-particles">
        {Array.from({ length: particleCount }).map((_, i) => {
          const color = particleColors[i % particleColors.length];
          const size = 1 + Math.random() * 5;
          const hasGlow = Math.random() > 0.6;
          return (
            <div
              class="absolute rounded-full"
              style={{
                width: `${size}px`,
                height: `${size}px`,
                left: `${Math.random() * 100}%`,
                background: color,
                opacity: 0.1 + Math.random() * 0.3,
                "box-shadow": hasGlow ? `0 0 ${size * 3}px ${color}` : "none",
                animation: `float-up ${6 + Math.random() * 16}s linear ${Math.random() * 12}s infinite`,
              }}
            />
          );
        })}
      </div>

      {/* Breathing vignette */}
      <div
        class="absolute inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at center, transparent 40%, color-mix(in srgb, var(--color-black) 80%, transparent) 100%)",
          animation: "vignette-breathe 4s ease-in-out infinite",
        }}
      />

      {/* Form */}
      <form onSubmit={submit} class="glass-panel p-6 md:p-8 w-full max-w-md mx-4 relative z-10 rounded-lg">
        <div class="text-center mb-6 md:mb-8">
          <div class="text-5xl md:text-6xl mb-4 text-void-violet font-display crt-glow" style={{ animation: "void-pulse 3s ease-in-out infinite" }}>{"\u25C8"}</div>
          <h1 class="font-display text-xl md:text-2xl tracking-widest text-void-violet mb-2 crt-glow">VOIDCAST</h1>
          <p class="text-void-gray/80 text-[10px] md:text-xs tracking-[0.3em] uppercase">Interdimensional Broadcast Network</p>
        </div>

        <div class="mb-6">
          <label class="block text-void-violet/90 text-xs tracking-[0.2em] mb-2 uppercase">Enter Callsign</label>
          <input
            type="text"
            value={value()}
            onInput={(e) => setValue(e.currentTarget.value)}
            maxLength={24}
            placeholder="ANON_VOID_LISTENER"
            class="input-glow w-full bg-void-black/60 border border-void-violet/30 text-void-cyan px-4 py-3 font-mono text-sm tracking-wider placeholder:text-void-gray/50 transition-all duration-300 rounded min-h-[48px]"
            autofocus
          />
        </div>

        <button
          type="submit"
          class="w-full py-3 font-mono text-sm tracking-[0.2em] uppercase transition-all duration-300 rounded relative overflow-hidden min-h-[48px]"
          style={{
            background: "linear-gradient(135deg, var(--color-primary), var(--color-accent))",
            color: "#e0e0e0",
            border: "1px solid color-mix(in srgb, var(--color-accent) 50%, transparent)",
            "box-shadow": "0 0 15px color-mix(in srgb, var(--color-accent) 20%, transparent)",
          }}
        >
          {"\u25C8"} CONNECT TO VOID
        </button>

        {/* Discord OAuth login */}
        <Show when={discordEnabled()}>
          <div class="mt-4 relative">
            <div class="flex items-center gap-3 mb-4">
              <div class="flex-1 h-px bg-void-violet/20" />
              <span class="text-[10px] text-void-gray/40 tracking-widest">OR</span>
              <div class="flex-1 h-px bg-void-violet/20" />
            </div>
            <a
              href={`${apiBase}/api/auth/discord`}
              class="flex items-center justify-center gap-2 w-full py-3 font-mono text-sm tracking-[0.15em] uppercase transition-all duration-300 rounded min-h-[48px]"
              style={{
                background: "linear-gradient(135deg, #5865F2, #4752C4)",
                color: "#ffffff",
                border: "1px solid rgba(88, 101, 242, 0.5)",
                "box-shadow": "0 0 15px rgba(88, 101, 242, 0.2)",
                "text-decoration": "none",
              }}
            >
              <svg width="20" height="15" viewBox="0 0 71 55" fill="white"><path d="M60.1 4.9A58.5 58.5 0 0045.4.2a.2.2 0 00-.2.1 40.8 40.8 0 00-1.8 3.7 54 54 0 00-16.2 0A37.3 37.3 0 0025.4.3a.2.2 0 00-.2-.1A58.4 58.4 0 0010.5 5 59.7 59.7 0 00.4 44.8a.3.3 0 00.1.2 58.9 58.9 0 0017.7 9 .2.2 0 00.3-.1 42 42 0 003.6-5.9.2.2 0 00-.1-.3 38.8 38.8 0 01-5.5-2.7.2.2 0 01 0-.4c.4-.3.7-.6 1.1-.8a.2.2 0 01.2 0 42 42 0 0035.8 0 .2.2 0 01.2 0l1.1.9a.2.2 0 010 .3 36.4 36.4 0 01-5.5 2.7.2.2 0 00-.1.4 47.2 47.2 0 003.6 5.8.2.2 0 00.3.1A58.7 58.7 0 0070 45a.3.3 0 00.1-.2A59.5 59.5 0 0060.1 5zM23.7 36.7c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 4-2.9 7.2-6.4 7.2zm23.7 0c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 4-2.8 7.2-6.4 7.2z"/></svg>
              Login with Discord
            </a>
          </div>
        </Show>

        <div class="mt-4 text-center text-[10px] text-void-gray/60 tracking-widest">
          SIGNAL ENCRYPTION: AES-VOID-256 {"\u25C8"} PROTOCOL: V.0.5
        </div>
      </form>
    </div>
  );
}

