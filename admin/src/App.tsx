import { createSignal, Show } from 'solid-js';
import { ThemeProvider } from './lib/ThemeProvider';
import { validateKey, storeAdminKey, getAdminKey } from './api';
import AdminLayout from './components/AdminLayout';
import LoginGate from './components/LoginGate';

export default function App() {
  const [authed, setAuthed] = createSignal(!!getAdminKey());

  const handleLogin = async (key: string) => {
    storeAdminKey(key);
    try {
      await validateKey();
      setAuthed(true);
    } catch {
      storeAdminKey('');
      throw new Error('Invalid admin key');
    }
  };

  // Auto-validate stored key
  if (getAdminKey()) {
    validateKey().catch(() => { storeAdminKey(''); setAuthed(false); });
  }

  return (
    <ThemeProvider>
    <Show when={authed()} fallback={<LoginGate onLogin={handleLogin} />}>
      <AdminLayout />
    </Show>
    </ThemeProvider>
  );
}
