import { createSignal, onMount, onCleanup, For, Show } from 'solid-js';
import { createPoll, closePoll, getPollStatus } from '../api';

export default function PollManager() {
  const [poll, setPoll] = createSignal<any>(null);
  const [question, setQuestion] = createSignal('');
  const [options, setOptions] = createSignal(['', '']);
  const [duration, setDuration] = createSignal(120);
  const [msg, setMsg] = createSignal('');
  const [creating, setCreating] = createSignal(false);

  const refresh = async () => {
    try {
      const p = await getPollStatus();
      setPoll(p?.poll ?? null);
    } catch { setPoll(null); }
  };

  onMount(refresh);
  const iv = setInterval(refresh, 2000);
  onCleanup(() => clearInterval(iv));

  const flash = (text: string) => { setMsg(text); setTimeout(() => setMsg(''), 3000); };

  const addOption = () => {
    if (options().length < 8) setOptions([...options(), '']);
  };

  const removeOption = (idx: number) => {
    if (options().length > 2) setOptions(options().filter((_, i) => i !== idx));
  };

  const updateOption = (idx: number, val: string) => {
    const copy = [...options()];
    copy[idx] = val;
    setOptions(copy);
  };

  const handleCreate = async () => {
    const q = question().trim();
    const opts = options().map(o => o.trim()).filter(Boolean);
    if (!q) return flash('Question required');
    if (opts.length < 2) return flash('Need at least 2 options');
    setCreating(true);
    try {
      await createPoll(q, opts, duration());
      flash('Poll created');
      setQuestion('');
      setOptions(['', '']);
      refresh();
    } catch (e: any) { flash('Error: ' + e.message); }
    setCreating(false);
  };

  const handleClose = async () => {
    try {
      await closePoll();
      flash('Poll closed');
      refresh();
    } catch (e: any) { flash('Error: ' + e.message); }
  };

  const totalVotes = () => {
    const p = poll();
    if (!p?.votes) return 0;
    return Object.values(p.votes as Record<string, number>).reduce((a: number, b: number) => a + b, 0);
  };

  const votePct = (count: number) => {
    const t = totalVotes();
    return t > 0 ? (count / t * 100).toFixed(1) : '0.0';
  };

  return (
    <div class="space-y-4 max-w-4xl">
      {msg() && <div class="text-xs px-3 py-2 rounded" style="background: rgba(123,45,255,0.15); color: #9945ff;">{msg()}</div>}

      {/* Active Poll */}
      <Show when={poll()}>
        <div class="glass-panel p-5">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-xs tracking-widest opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">◈ ACTIVE POLL</h3>
            <div class="flex items-center gap-3">
              <span class="text-xs opacity-50">{totalVotes()} votes</span>
              <Show when={poll()?.remaining_seconds > 0}>
                <span class="text-xs px-2 py-1 rounded" style="background: rgba(0,255,100,0.1); color: #00ff66;">
                  {Math.floor(poll().remaining_seconds / 60)}:{String(poll().remaining_seconds % 60).padStart(2, '0')}
                </span>
              </Show>
              <button onClick={handleClose}
                class="px-4 py-2 rounded text-xs tracking-wider cursor-pointer"
                style="font-family: 'Orbitron', sans-serif; background: rgba(255,0,100,0.2); border: 1px solid rgba(255,0,100,0.4); color: #ff3366;">
                CLOSE POLL
              </button>
            </div>
          </div>
          <p class="text-lg mb-4" style="color: #e0d0ff; font-family: 'Share Tech Mono', monospace;">{poll()?.question}</p>
          <div class="space-y-3">
            <For each={poll()?.options ?? []}>
              {(opt: string) => {
                const count = () => (poll()?.votes as any)?.[opt] ?? 0;
                return (
                  <div>
                    <div class="flex justify-between text-sm mb-1">
                      <span style="color: #e0d0ff;">{opt}</span>
                      <span class="opacity-60">{count()} ({votePct(count())}%)</span>
                    </div>
                    <div class="w-full h-3 rounded" style="background: rgba(123,45,255,0.1);">
                      <div class="h-full rounded transition-all duration-500"
                        style={`width: ${votePct(count())}%; background: linear-gradient(90deg, #7b2dff, #9945ff);`} />
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* Create Poll */}
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">✚ CREATE POLL</h3>

        <div class="space-y-3">
          <div>
            <label class="text-xs opacity-50 block mb-1">QUESTION</label>
            <input type="text" value={question()} onInput={e => setQuestion(e.currentTarget.value)}
              placeholder="Ask your audience..."
              class="w-full px-4 py-2 bg-transparent rounded text-sm focus:outline-none"
              style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;" />
          </div>

          <div>
            <label class="text-xs opacity-50 block mb-2">OPTIONS</label>
            <div class="space-y-2">
              <For each={options()}>
                {(opt, idx) => (
                  <div class="flex gap-2 items-center">
                    <span class="text-xs opacity-30 w-5">{idx() + 1}.</span>
                    <input type="text" value={opt} onInput={e => updateOption(idx(), e.currentTarget.value)}
                      placeholder={`Option ${idx() + 1}`}
                      class="flex-1 px-3 py-2 bg-transparent rounded text-sm focus:outline-none"
                      style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.2); color: #e0d0ff;" />
                    <Show when={options().length > 2}>
                      <button onClick={() => removeOption(idx())}
                        class="px-2 py-1 rounded cursor-pointer text-xs"
                        style="color: #ff3366; background: none; border: 1px solid rgba(255,0,100,0.3);">✕</button>
                    </Show>
                  </div>
                )}
              </For>
            </div>
            <Show when={options().length < 8}>
              <button onClick={addOption}
                class="mt-2 px-3 py-1 rounded text-xs cursor-pointer"
                style="background: none; border: 1px dashed rgba(123,45,255,0.3); color: #9945ff;">
                + ADD OPTION
              </button>
            </Show>
          </div>

          <div>
            <label class="text-xs opacity-50 block mb-1">DURATION (seconds)</label>
            <div class="flex gap-2 items-center">
              {[30, 60, 120, 300, 600].map(d => (
                <button onClick={() => setDuration(d)}
                  class="px-3 py-1 rounded text-xs cursor-pointer"
                  style={`font-family: 'Share Tech Mono', monospace; border: 1px solid ${duration() === d ? '#9945ff' : 'rgba(123,45,255,0.2)'}; background: ${duration() === d ? 'rgba(123,45,255,0.2)' : 'transparent'}; color: ${duration() === d ? '#9945ff' : '#e0d0ff'};`}>
                  {d < 60 ? `${d}s` : `${d / 60}m`}
                </button>
              ))}
              <input type="number" min="10" max="3600" value={duration()}
                onInput={e => setDuration(parseInt(e.currentTarget.value) || 120)}
                class="w-20 px-2 py-1 bg-transparent rounded text-xs text-center focus:outline-none"
                style="border: 1px solid rgba(123,45,255,0.2); color: #e0d0ff;" />
            </div>
          </div>

          <button onClick={handleCreate} disabled={creating()}
            class="px-6 py-2 rounded text-sm font-bold tracking-wider cursor-pointer"
            style={`font-family: 'Orbitron', sans-serif; background: ${creating() ? '#333' : '#7b2dff'}; color: white; border: none;`}>
            {creating() ? 'CREATING...' : 'LAUNCH POLL'}
          </button>
        </div>
      </div>
    </div>
  );
}
