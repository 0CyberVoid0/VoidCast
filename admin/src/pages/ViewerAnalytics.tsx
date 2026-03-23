import { createSignal, onMount, onCleanup, Show } from 'solid-js';
import { getViewerHistory, getStats } from '../api';
import { formatDuration } from '../utils';

export default function ViewerAnalytics() {
  const [history, setHistory] = createSignal<number[]>([]);
  const [stats, setStats] = createSignal<any>({});
  const [hoverIdx, setHoverIdx] = createSignal<number | null>(null);

  const refresh = async () => {
    try {
      const [h, s] = await Promise.all([getViewerHistory(), getStats()]);
      setHistory(h?.history ?? []);
      setStats(s);
    } catch {}
  };

  onMount(refresh);
  const iv = setInterval(refresh, 5000);
  onCleanup(() => clearInterval(iv));

  const maxVal = () => Math.max(...history(), 1);
  const avgVal = () => {
    const h = history();
    return h.length > 0 ? (h.reduce((a, b) => a + b, 0) / h.length).toFixed(1) : '0';
  };

  const chartWidth = 800;
  const chartHeight = 200;

  const polyline = () => {
    const data = history();
    if (data.length < 2) return '';
    return data.map((v, i) => `${(i / (data.length - 1)) * chartWidth},${chartHeight - 10 - (v / maxVal()) * (chartHeight - 20)}`).join(' ');
  };

  const areaPolygon = () => {
    const line = polyline();
    if (!line) return '';
    return line + ` ${chartWidth},${chartHeight - 10} 0,${chartHeight - 10}`;
  };

  // Time labels: history is 360 points at 30s intervals = 3hrs
  const timeLabel = (idx: number) => {
    const data = history();
    const secsAgo = (data.length - 1 - idx) * 30;
    const minsAgo = Math.floor(secsAgo / 60);
    if (minsAgo < 60) return `-${minsAgo}m`;
    return `-${Math.floor(minsAgo / 60)}h${minsAgo % 60}m`;
  };

  return (
    <div class="space-y-4 max-w-5xl">
      {/* Stat Cards */}
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'CURRENT', value: () => stats()?.listeners?.current ?? 0, color: '#00ff66' },
          { label: 'PEAK', value: () => stats()?.listeners?.peak ?? 0, color: '#9945ff' },
          { label: 'UNIQUE', value: () => stats()?.listeners?.unique ?? 0, color: '#ff00aa' },
          { label: 'AVERAGE', value: () => avgVal(), color: '#00f0ff' },
        ].map(s => (
          <div class="glass-panel p-4 text-center">
            <div class="text-xs tracking-widest opacity-50 mb-2" style="font-family: 'Orbitron', sans-serif;">{s.label}</div>
            <div class="text-3xl font-bold" style={`font-family: 'Orbitron', sans-serif; color: ${s.color};`}>{s.value()}</div>
          </div>
        ))}
      </div>

      {/* Big Chart */}
      <div class="glass-panel p-5">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-xs tracking-widest opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">◈ VIEWER TIMELINE (3HR)</h3>
          <div class="text-xs opacity-40">
            {history().length} data points · 30s intervals
          </div>
        </div>

        <Show when={history().length >= 2} fallback={
          <div class="text-center py-12 text-sm opacity-40">Collecting data... (need at least 2 samples)</div>
        }>
          <div class="relative"
            onMouseLeave={() => setHoverIdx(null)}>
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight + 30}`} class="w-full" style={`height: ${chartHeight + 30}px;`}
              onMouseMove={(e: MouseEvent) => {
                const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
                const x = (e.clientX - rect.left) / rect.width * chartWidth;
                const idx = Math.round(x / chartWidth * (history().length - 1));
                setHoverIdx(Math.max(0, Math.min(idx, history().length - 1)));
              }}>
              {/* Grid lines */}
              {[0.25, 0.5, 0.75, 1].map(pct => (
                <g>
                  <line x1="0" y1={chartHeight - 10 - pct * (chartHeight - 20)}
                    x2={chartWidth} y2={chartHeight - 10 - pct * (chartHeight - 20)}
                    stroke="rgba(123,45,255,0.08)" stroke-width="1" />
                  <text x="4" y={chartHeight - 14 - pct * (chartHeight - 20)}
                    fill="rgba(153,69,255,0.3)" font-size="10" font-family="Share Tech Mono">
                    {Math.round(maxVal() * pct)}
                  </text>
                </g>
              ))}
              {/* Baseline */}
              <line x1="0" y1={chartHeight - 10} x2={chartWidth} y2={chartHeight - 10}
                stroke="rgba(123,45,255,0.15)" stroke-width="1" />
              {/* Area */}
              <defs>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#7b2dff" stop-opacity="0.4" />
                  <stop offset="100%" stop-color="#7b2dff" stop-opacity="0" />
                </linearGradient>
              </defs>
              <polygon points={areaPolygon()} fill="url(#areaGrad)" />
              {/* Line */}
              <polyline points={polyline()} fill="none" stroke="#9945ff" stroke-width="2" />
              {/* Hover line */}
              <Show when={hoverIdx() !== null}>
                {(() => {
                  const idx = hoverIdx()!;
                  const x = (idx / (history().length - 1)) * chartWidth;
                  return (
                    <g>
                      <line x1={x} y1="0" x2={x} y2={chartHeight - 10}
                        stroke="rgba(153,69,255,0.5)" stroke-width="1" stroke-dasharray="4,4" />
                      <circle cx={x}
                        cy={chartHeight - 10 - (history()[idx] / maxVal()) * (chartHeight - 20)}
                        r="5" fill="#9945ff" stroke="#e0d0ff" stroke-width="2" />
                      <rect x={x - 40} y={chartHeight - 10 - (history()[idx] / maxVal()) * (chartHeight - 20) - 28}
                        width="80" height="22" rx="4" fill="rgba(15,0,30,0.9)" stroke="rgba(123,45,255,0.5)" />
                      <text x={x} y={chartHeight - 10 - (history()[idx] / maxVal()) * (chartHeight - 20) - 14}
                        text-anchor="middle" fill="#e0d0ff" font-size="11" font-family="Share Tech Mono">
                        {history()[idx]} · {timeLabel(idx)}
                      </text>
                    </g>
                  );
                })()}
              </Show>
              {/* Time labels */}
              {[0, 0.25, 0.5, 0.75, 1].map(pct => {
                const idx = Math.round(pct * (history().length - 1));
                return (
                  <text x={pct * chartWidth} y={chartHeight + 20}
                    text-anchor={pct === 0 ? 'start' : pct === 1 ? 'end' : 'middle'}
                    fill="rgba(153,69,255,0.3)" font-size="10" font-family="Share Tech Mono">
                    {timeLabel(idx)}
                  </text>
                );
              })}
            </svg>
          </div>
        </Show>
      </div>

      {/* Stream Session Stats */}
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="glass-panel p-5">
          <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">✦ CHAT ENGAGEMENT</h3>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between">
              <span class="opacity-50">Total Messages</span>
              <span>{stats()?.chat?.total_messages ?? 0}</span>
            </div>
            <div class="flex justify-between">
              <span class="opacity-50">Messages/Min</span>
              <span>{(stats()?.chat?.messages_per_min ?? 0).toFixed(1)}</span>
            </div>
            <div class="flex justify-between">
              <span class="opacity-50">Rate Limited</span>
              <span style="color: #ff3366;">{stats()?.chat?.rate_limited ?? 0}</span>
            </div>
          </div>
        </div>
        <div class="glass-panel p-5">
          <h3 class="text-xs tracking-widest mb-3 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">⏱ STREAM SESSION</h3>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between">
              <span class="opacity-50">Stream Uptime</span>
              <span>{formatDuration(stats()?.stream?.uptime ?? 0)}</span>
            </div>
            <div class="flex justify-between">
              <span class="opacity-50">Server Uptime</span>
              <span>{formatDuration(stats()?.server_uptime ?? 0)}</span>
            </div>
            <div class="flex justify-between">
              <span class="opacity-50">Mode</span>
              <span style={`color: ${stats()?.stream?.live ? '#00ff66' : '#ff3366'};`}>{stats()?.stream?.mode ?? 'offline'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
