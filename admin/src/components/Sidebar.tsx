import { Show } from 'solid-js';
import ThemeSwitcher from './ThemeSwitcher';
import { clearAdminKey } from '../api';

const NAV = [
  { id: 'dashboard', label: 'DASHBOARD', icon: '◈' },
  { id: 'stream', label: 'STREAM', icon: '▶' },
  { id: 'chat', label: 'CHAT', icon: '✦' },
  { id: 'polls', label: 'POLLS', icon: '📊' },
  { id: 'schedule', label: 'SCHEDULE', icon: '📅' },
  { id: 'alerts', label: 'ALERTS', icon: '⚡' },
  { id: 'analytics', label: 'ANALYTICS', icon: '📈' },
  { id: 'rooms', label: 'ROOMS', icon: '📡' },
];

export default function Sidebar(props: { page: string; onNav: (p: string) => void; collapsed: boolean; onToggle: () => void }) {
  const handleLogout = () => {
    clearAdminKey();
    window.location.reload();
  };

  return (
    <nav
      class="h-full flex flex-col glass-panel transition-all duration-300 border-r border-violet/20"
      style={`width: ${props.collapsed ? '60px' : '220px'}; min-height: 100vh;`}
    >
      <button
        onClick={props.onToggle}
        class="p-3 text-center text-lg opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
        style="background: none; border: none; color: #9945ff;"
      >
        {props.collapsed ? '▸' : '◂'}
      </button>
      <div class="flex-1 flex flex-col gap-1 px-2 mt-2">
        {NAV.map(n => (
          <button
            onClick={() => props.onNav(n.id)}
            class="flex items-center gap-3 px-3 py-2.5 rounded text-sm transition-all cursor-pointer"
            style={`background: ${props.page === n.id ? 'rgba(123,45,255,0.2)' : 'transparent'}; border: 1px solid ${props.page === n.id ? 'rgba(123,45,255,0.5)' : 'transparent'}; color: ${props.page === n.id ? '#9945ff' : '#e0d0ff'}; box-shadow: ${props.page === n.id ? '0 0 15px rgba(123,45,255,0.2)' : 'none'}; font-family: 'Share Tech Mono', monospace;`}
          >
            <span class="text-lg w-6 text-center">{n.icon}</span>
            <Show when={!props.collapsed}>
              <span>{n.label}</span>
            </Show>
          </button>
        ))}
      </div>
      <div class="px-2 pb-4">
        <div class="border-t border-violet/20 my-3" />
        <div class="flex items-center gap-3 px-3 py-2">
          <ThemeSwitcher />
          <Show when={!props.collapsed}><span style="color: #e0d0ff; font-family: 'Share Tech Mono', monospace; font-size: 12px; opacity: 0.5;">THEME</span></Show>
        </div>
        <a
          href="/"
          class="flex items-center gap-3 px-3 py-2 rounded text-xs opacity-50 hover:opacity-100 transition-opacity no-underline"
          style="color: #e0d0ff; font-family: 'Share Tech Mono', monospace;"
        >
          <span>◁</span>
          <Show when={!props.collapsed}><span>BACK TO VOIDCAST</span></Show>
        </a>
        <button
          onClick={handleLogout}
          class="flex items-center gap-3 px-3 py-2 rounded text-xs opacity-50 hover:opacity-100 transition-opacity cursor-pointer w-full"
          style="color: #ff3366; font-family: 'Share Tech Mono', monospace; background: none; border: none; text-align: left;"
        >
          <span>⏻</span>
          <Show when={!props.collapsed}><span>LOGOUT</span></Show>
        </button>
      </div>
    </nav>
  );
}
