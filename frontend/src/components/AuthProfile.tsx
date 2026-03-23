import { createSignal, Show } from "solid-js";
import type { AuthUser } from "../App";

interface Props {
  authUser?: AuthUser;
  nickname: string;
  token?: string;
  onLogout?: () => void;
}

export default function AuthProfile(props: Props) {
  const [open, setOpen] = createSignal(false);
  const [showProfile, setShowProfile] = createSignal(false);

  const toggle = () => {
    if (open()) { setOpen(false); setShowProfile(false); }
    else setOpen(true);
  };

  const handleLogout = () => {
    setOpen(false);
    setShowProfile(false);
    props.onLogout?.();
  };

  return (
    <Show when={props.authUser} fallback={
      <span class="text-void-gray/60 text-[10px] tracking-wider">{props.nickname}</span>
    }>
      <div class="relative">
        {/* Compact header button */}
        <button
          onClick={toggle}
          class="flex items-center gap-2 px-2 py-1 rounded transition-all duration-200 hover:bg-void-violet/10 border border-transparent hover:border-void-violet/20"
        >
          <Show when={props.authUser?.avatarUrl}>
            <img
              src={props.authUser!.avatarUrl}
              class="w-6 h-6 rounded-full border-2 border-void-violet/50"
              style={{ "box-shadow": "0 0 8px color-mix(in srgb, var(--color-accent) 30%, transparent)" }}
              alt=""
            />
          </Show>
          <span class="text-void-violet text-[10px] tracking-wider">{props.authUser!.username}</span>
          <Show when={props.authUser?.badge}>
            <span class="text-[8px] px-1 rounded bg-void-violet/20 text-void-glow border border-void-violet/30 tracking-wider">
              {props.authUser!.badge}
            </span>
          </Show>
          <span class="text-void-gray/40 text-[10px]">{open() ? "\u25B4" : "\u25BE"}</span>
        </button>

        {/* Dropdown */}
        <Show when={open()}>
          <div
            class="absolute right-0 top-full mt-1 z-50 w-56 glass-panel rounded-lg overflow-hidden"
            style={{ "box-shadow": "0 4px 30px color-mix(in srgb, var(--color-accent) 15%, transparent)" }}
          >
            {/* Profile section */}
            <Show when={showProfile()}>
              <div class="p-4 border-b border-void-violet/15">
                <div class="flex items-center gap-3 mb-3">
                  <Show when={props.authUser?.avatarUrl}>
                    <img
                      src={props.authUser!.avatarUrl}
                      class="w-12 h-12 rounded-full border-2 border-void-violet/60"
                      style={{ "box-shadow": "0 0 15px color-mix(in srgb, var(--color-accent) 40%, transparent)" }}
                      alt=""
                    />
                  </Show>
                  <div>
                    <div class="text-void-violet text-xs tracking-wider font-bold">{props.authUser!.username}</div>
                    <Show when={props.authUser?.badge}>
                      <span class="text-[8px] px-1.5 py-0.5 rounded bg-void-violet/20 text-void-glow border border-void-violet/30 tracking-wider inline-block mt-1">
                        {props.authUser!.badge}
                      </span>
                    </Show>
                  </div>
                </div>
                <div class="space-y-1.5 text-[10px] tracking-wider text-void-gray/70">
                  <Show when={props.authUser?.chatColor}>
                    <div class="flex items-center gap-2">
                      <span>CHAT COLOR</span>
                      <div
                        class="w-4 h-4 rounded border border-void-violet/30"
                        style={{ background: props.authUser!.chatColor }}
                      />
                    </div>
                  </Show>
                  <Show when={props.authUser?.messageCount !== undefined}>
                    <div>MESSAGES: <span class="text-void-violet">{props.authUser!.messageCount}</span></div>
                  </Show>
                </div>
              </div>
              <button
                onClick={() => setShowProfile(false)}
                class="w-full px-4 py-2 text-[10px] tracking-wider text-void-gray/60 hover:text-void-violet hover:bg-void-violet/5 transition-colors text-left"
              >
                \u25C0 BACK
              </button>
            </Show>

            <Show when={!showProfile()}>
              <button
                onClick={() => setShowProfile(true)}
                class="w-full px-4 py-2.5 text-[10px] tracking-wider text-void-gray/80 hover:text-void-violet hover:bg-void-violet/10 transition-colors text-left flex items-center gap-2"
              >
                <span>\u25C8</span> PROFILE
              </button>
              <button
                onClick={handleLogout}
                class="w-full px-4 py-2.5 text-[10px] tracking-wider text-void-gray/80 hover:text-red-400 hover:bg-red-400/5 transition-colors text-left flex items-center gap-2 border-t border-void-violet/10"
              >
                <span>\u23FB</span> LOGOUT
              </button>
            </Show>
          </div>
        </Show>
      </div>
    </Show>
  );
}

