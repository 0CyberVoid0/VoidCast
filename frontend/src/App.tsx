import { createSignal, onMount, Show } from "solid-js";
import { ThemeProvider } from "./lib/ThemeProvider";
import NicknameGate from "./components/NicknameGate";
import MainView from "./components/MainView";
import VODArchive from "./components/VODArchive";
import OBSChat from "./components/OBSChat";
import OBSAlerts from "./components/OBSAlerts";
import OBSViewerCount from "./components/OBSViewerCount";
import OBSNowPlaying from "./components/OBSNowPlaying";

type Page = "gate" | "live" | "vods" | "obs-chat" | "obs-alerts" | "obs-viewers" | "obs-nowplaying";

const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const apiBase = isDev ? "http://localhost:8080" : "";

export interface AuthUser {
  id: string;
  discordId: string;
  username: string;
  avatarUrl?: string;
  badge?: string;
  chatColor?: string;
  messageCount?: number;
}

export default function App() {
  const [nickname, setNickname] = createSignal(localStorage.getItem("voidcast-callsign") || "");
  const [page, setPage] = createSignal<Page>(nickname() ? "live" : "gate");
  const [authUser, setAuthUser] = createSignal<AuthUser | null>(null);
  const [token, setToken] = createSignal(localStorage.getItem("voidcast-token") || "");

  onMount(async () => {
    // OBS overlay routes
    const hash = window.location.hash;
    if (hash === "#obs-chat") { setPage("obs-chat"); return; }
    if (hash === "#obs-alerts") { setPage("obs-alerts"); return; }
    if (hash === "#obs-viewers") { setPage("obs-viewers"); return; }
    if (hash === "#obs-nowplaying") { setPage("obs-nowplaying"); return; }

    // Check for OAuth callback auth_code in URL
    const params = new URLSearchParams(window.location.search);
    const authCode = params.get("auth_code");
    if (authCode) {
      try {
        const res = await fetch(`${apiBase}/api/auth/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: authCode }),
        });
        if (res.ok) {
          const data = await res.json();
          localStorage.setItem("voidcast-token", data.token);
          setToken(data.token);
          setAuthUser(data.user);
          setNickname(data.user.username);
          localStorage.setItem("voidcast-callsign", data.user.username);
          setPage("live");
        }
      } catch {
        // Exchange failed
      }
      window.history.replaceState({}, "", "/");
    }

    // Validate existing token from localStorage
    const t = token();
    if (t && !authUser()) {
      try {
        const res = await fetch(`${apiBase}/api/auth/me`, {
          headers: { Authorization: `Bearer ${t}` },
        });
        if (res.ok) {
          const user: AuthUser = await res.json();
          setAuthUser(user);
          setNickname(user.username);
          localStorage.setItem("voidcast-callsign", user.username);
          setPage("live");
        } else {
          localStorage.removeItem("voidcast-token");
          setToken("");
        }
      } catch {
        // Silent fail
      }
    }
  });

  const handleEnter = (name: string) => {
    localStorage.setItem("voidcast-callsign", name);
    setNickname(name);
    setPage("live");
  };

  const handleLogout = async () => {
    const t = token();
    if (t) {
      try {
        await fetch(`${apiBase}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${t}` },
        });
      } catch {
        // Silent
      }
    }
    localStorage.removeItem("voidcast-token");
    localStorage.removeItem("voidcast-callsign");
    setToken("");
    setAuthUser(null);
    setNickname("");
    setPage("gate");
  };

  return (
    <ThemeProvider>
    <div class="relative h-full w-full bg-void-black">
      <div class="void-rift" />
      <div class="scanline-overlay" />
      <Show when={page() === "obs-chat"}><OBSChat /></Show>
      <Show when={page() === "obs-alerts"}><OBSAlerts /></Show>
      <Show when={page() === "obs-viewers"}><OBSViewerCount /></Show>
      <Show when={page() === "obs-nowplaying"}><OBSNowPlaying /></Show>
      <Show when={page() === "gate"}>
        <NicknameGate onEnter={handleEnter} />
      </Show>
      <Show when={page() === "live"}>
        <MainView
          nickname={nickname()}
          authUser={authUser() || undefined}
          token={token()}
          onLogout={handleLogout}
        />
      </Show>
      <Show when={page() === "vods"}>
        <VODArchive onBack={() => setPage("live")} />
      </Show>

      <Show when={page() !== "gate" && !page().startsWith("obs-")}>
        <button
          class="fixed bottom-4 right-4 z-50 text-[10px] text-void-gray/40 hover:text-void-violet tracking-wider transition-colors px-3 py-1.5 border border-void-violet/10 hover:border-void-violet/30 rounded bg-void-black/60 backdrop-blur-sm"
          onClick={() => setPage(page() === "vods" ? "live" : "vods")}
        >
          {page() === "vods" ? "\u25C8 BACK TO LIVE" : "\u25C8 VOD ARCHIVE"}
        </button>
      </Show>
    </div>
    </ThemeProvider>
  );
}


