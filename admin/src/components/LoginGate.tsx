import { createSignal } from 'solid-js';

export default function LoginGate(props: { onLogin: (key: string) => Promise<void> }) {
  const [key, setKey] = createSignal('');
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await props.onLogin(key());
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="min-h-screen flex items-center justify-center" style="background: linear-gradient(135deg, #05000a, #0a0012)">
      <form onSubmit={submit} class="glass-panel p-8 w-full max-w-md text-center">
        <h1 class="text-2xl font-bold mb-2 glow-text" style="font-family: 'Orbitron', sans-serif; color: #9945ff;">
          VOIDCAST
        </h1>
        <p class="text-sm mb-6 opacity-60">COMMAND CENTER ACCESS</p>
        <div class="relative mb-4">
          <input
            type="password"
            value={key()}
            onInput={e => setKey(e.currentTarget.value)}
            placeholder="ENTER ADMIN KEY"
            class="w-full px-4 py-3 bg-transparent border border-violet/40 rounded text-center tracking-widest text-sm focus:outline-none focus:border-glow"
            style="font-family: 'Share Tech Mono', monospace; color: #e0d0ff; border-color: rgba(123,45,255,0.4);"
            autofocus
          />
        </div>
        {error() && <p class="text-sm mb-3" style="color: #ff00aa;">{error()}</p>}
        <button
          type="submit"
          disabled={loading()}
          class="w-full py-3 rounded font-bold text-sm tracking-widest transition-all"
          style={`font-family: 'Orbitron', sans-serif; background: ${loading() ? '#333' : '#7b2dff'}; color: white; border: none; cursor: pointer;`}
        >
          {loading() ? 'AUTHENTICATING...' : 'AUTHORIZE'}
        </button>
      </form>
    </div>
  );
}
