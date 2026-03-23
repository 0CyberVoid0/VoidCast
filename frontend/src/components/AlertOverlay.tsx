import { For, createSignal, onCleanup } from "solid-js";

interface Alert {
  id: number;
  text: string;
  level: string;
  timestamp: number;
}

let alertIdCounter = 0;

export const alertStore = {
  _alerts: [] as Alert[],
  _listeners: new Set<() => void>(),
  add(text: string, level: string) {
    const a: Alert = {
      id: alertIdCounter++,
      text,
      level,
      timestamp: Date.now(),
    };
    this._alerts = [...this._alerts, a];
    this._notify();
    setTimeout(() => {
      this._alerts = this._alerts.filter(ax => ax.id !== a.id);
      this._notify();
    }, 6000);
  },
  subscribe(fn: () => void) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  },
  _notify() {
    this._listeners.forEach(fn => fn());
  },
  get() {
    return this._alerts;
  }
};

export default function AlertOverlay() {
  const [alerts, setAlerts] = createSignal<Alert[]>([]);

  const unsub = alertStore.subscribe(() => {
    setAlerts([...alertStore.get()]);
  });
  onCleanup(unsub);

  const levelStyles = (level: string) => {
    switch (level) {
      case "milestone":
        return "border-void-violet/60 bg-void-violet/15 text-void-glow";
      case "admin":
        return "border-void-magenta/60 bg-void-magenta/15 text-void-magenta";
      default:
        return "border-void-cyan/40 bg-void-cyan/10 text-void-cyan";
    }
  };

  return (
    <div class="absolute top-16 left-1/2 -translate-x-1/2 z-40 flex flex-col gap-2 pointer-events-none">
      <For each={alerts()}>
        {(alert) => (
          <div
            class={`px-6 py-3 rounded-lg border backdrop-blur-md font-mono text-sm tracking-wider text-center animate-alert-slide ${levelStyles(alert.level)}`}
            style={{
              "box-shadow": alert.level === "milestone"
                ? "0 0 30px rgba(123, 45, 255, 0.3), 0 0 60px rgba(123, 45, 255, 0.1)"
                : "0 0 20px rgba(123, 45, 255, 0.15)",
              "text-shadow": "0 0 10px currentColor",
            }}
          >
            {alert.text}
          </div>
        )}
      </For>
    </div>
  );
}
