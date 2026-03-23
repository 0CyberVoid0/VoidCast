import { createSignal, onMount, onCleanup } from 'solid-js';
import { getStream, setMode, setTitle } from '../api';
import { formatBytes } from '../utils';

const MODES = ['video', 'voice', 'offline', 'auto'];

export default function StreamControl() {
  const [stream, setStreamData] = createSignal<any>({});
  const [currentMode, setCurrentMode] = createSignal('auto');
  const [title, setTitleVal] = createSignal('');
  const [saving, setSaving] = createSignal(false);
  const [msg, setMsg] = createSignal('');

  const poll = async () => {
    try {
      const s = await getStream();
      setStreamData(s);
      if (s?.mode) setCurrentMode(s.mode);
    } catch {}
  };

  onMount(poll);
  const iv = setInterval(poll, 3000);
  onCleanup(() => clearInterval(iv));

  const changeMode = async (m: string) => {
    try {
      await setMode(m);
      setCurrentMode(m);
      setMsg(`Mode set to ${m.toUpperCase()}`);
      setTimeout(() => setMsg(''), 2000);
    } catch (e: any) { setMsg('Error: ' + e.message); }
  };

  const saveTitle = async () => {
    setSaving(true);
    try {
      await setTitle(title());
      setMsg('Title updated');
      setTimeout(() => setMsg(''), 2000);
    } catch (e: any) { setMsg('Error: ' + e.message); }
    setSaving(false);
  };

  return (
    <div class="space-y-4 max-w-3xl">
      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">▶ STREAM MODE</h3>
        <div class="flex gap-3 flex-wrap">
          {MODES.map(m => (
            <button
              onClick={() => changeMode(m)}
              class="px-5 py-2 rounded text-sm tracking-wider cursor-pointer transition-all"
              style={`font-family: 'Share Tech Mono', monospace; border: 1px solid ${currentMode() === m ? '#9945ff' : 'rgba(123,45,255,0.3)'}; background: ${currentMode() === m ? 'rgba(123,45,255,0.3)' : 'transparent'}; color: ${currentMode() === m ? '#9945ff' : '#e0d0ff'}; box-shadow: ${currentMode() === m ? '0 0 15px rgba(123,45,255,0.3)' : 'none'};`}
            >
              {m.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">✎ STREAM TITLE</h3>
        <div class="flex gap-3">
          <input
            type="text"
            value={title()}
            onInput={e => setTitleVal(e.currentTarget.value)}
            placeholder="Enter stream title..."
            class="flex-1 px-4 py-2 bg-transparent rounded text-sm focus:outline-none"
            style="font-family: 'Share Tech Mono', monospace; border: 1px solid rgba(123,45,255,0.3); color: #e0d0ff;"
          />
          <button
            onClick={saveTitle}
            disabled={saving()}
            class="px-5 py-2 rounded text-sm font-bold cursor-pointer"
            style="font-family: 'Orbitron', sans-serif; background: #7b2dff; color: white; border: none;"
          >
            {saving() ? '...' : 'SAVE'}
          </button>
        </div>
      </div>

      {msg() && <div class="text-xs px-3 py-2 rounded" style="background: rgba(123,45,255,0.15); color: #9945ff;">{msg()}</div>}

      <div class="glass-panel p-5">
        <h3 class="text-xs tracking-widest mb-4 opacity-60" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">⚙ DIAGNOSTICS</h3>
        <div class="grid grid-cols-2 gap-3 text-sm">
          <div class="opacity-50">PATH</div><div>{stream()?.path ?? '—'}</div>
          <div class="opacity-50">SOURCE</div><div>{stream()?.source_type ?? '—'}</div>
          <div class="opacity-50">TRACKS</div><div>{stream()?.tracks ?? '—'}</div>
          <div class="opacity-50">BYTES IN</div><div>{formatBytes(stream()?.bytes_in ?? 0)}</div>
          <div class="opacity-50">BYTES OUT</div><div>{formatBytes(stream()?.bytes_out ?? 0)}</div>
          <div class="opacity-50">READERS</div><div>{stream()?.reader_count ?? 0}</div>
        </div>
      </div>
    </div>
  );
}
