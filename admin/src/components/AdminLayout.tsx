import { createSignal, createEffect, onCleanup, Switch, Match, lazy } from 'solid-js';
import Sidebar from './Sidebar';
import Dashboard from '../pages/Dashboard';
import StreamControl from '../pages/StreamControl';
import ChatManager from '../pages/ChatManager';
import PollManager from '../pages/PollManager';
import ScheduleManager from '../pages/ScheduleManager';
import AlertManager from '../pages/AlertManager';
import ViewerAnalytics from '../pages/ViewerAnalytics';
import RoomManager from '../pages/RoomManager';
import { getStats } from '../api';
import { formatDuration } from '../utils';

export default function AdminLayout() {
  const [page, setPage] = createSignal('dashboard');
  const [collapsed, setCollapsed] = createSignal(false);
  const [uptime, setUptime] = createSignal(0);
  const [live, setLive] = createSignal(false);

  const pollUptime = setInterval(async () => {
    try {
      const s = await getStats();
      if (s?.server_uptime != null) setUptime(s.server_uptime);
      setLive(!!s?.stream?.live);
    } catch {}
  }, 5000);
  onCleanup(() => clearInterval(pollUptime));

  return (
    <div class="flex min-h-screen" style="background: linear-gradient(135deg, #05000a 0%, #0a0012 50%, #0d0018 100%);">
      <Sidebar page={page()} onNav={setPage} collapsed={collapsed()} onToggle={() => setCollapsed(!collapsed())} />
      <div class="flex-1 flex flex-col min-h-screen">
        <header class="flex items-center justify-between px-6 py-4 border-b" style="border-color: rgba(123,45,255,0.2);">
          <h1 class="text-xl font-bold glow-text tracking-widest" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">
            VOIDCAST COMMAND CENTER
          </h1>
          <div class="flex items-center gap-4">
            <div class="flex items-center gap-2">
              <div class={`w-2 h-2 rounded-full ${live() ? 'pulse-live' : ''}`}
                style={`background: ${live() ? '#00ff66' : '#ff3366'};`} />
              <span class="text-xs" style={`color: ${live() ? '#00ff66' : '#ff3366'}; font-family: 'Share Tech Mono', monospace;`}>
                {live() ? 'LIVE' : 'OFFLINE'}
              </span>
            </div>
            <span class="text-xs opacity-40" style="font-family: 'Share Tech Mono', monospace;">
              v0.4-alpha
            </span>
          </div>
        </header>
        <main class="flex-1 p-6 overflow-auto">
          <Switch>
            <Match when={page() === 'dashboard'}><Dashboard /></Match>
            <Match when={page() === 'stream'}><StreamControl /></Match>
            <Match when={page() === 'chat'}><ChatManager /></Match>
            <Match when={page() === 'polls'}><PollManager /></Match>
            <Match when={page() === 'schedule'}><ScheduleManager /></Match>
            <Match when={page() === 'alerts'}><AlertManager /></Match>
            <Match when={page() === 'analytics'}><ViewerAnalytics /></Match>
            <Match when={page() === 'rooms'}><RoomManager /></Match>
          </Switch>
        </main>
        <footer class="px-6 py-3 text-xs opacity-40 flex justify-between border-t" style="border-color: rgba(123,45,255,0.15); font-family: 'Share Tech Mono', monospace;">
          <span>UPTIME: {formatDuration(uptime())}</span>
          <span>VOIDCAST COMMAND CENTER</span>
        </footer>
      </div>
    </div>
  );
}
