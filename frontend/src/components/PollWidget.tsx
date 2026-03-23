import { Show, For, createMemo } from "solid-js";

export interface PollData {
  id: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  createdAt: number;
  endsAt?: number;
  active: boolean;
}

interface Props {
  poll: PollData | null;
  voted: string | null;
  onVote: (option: string) => void;
}

export default function PollWidget(props: Props) {
  const totalVotes = createMemo(() => {
    if (!props.poll) return 0;
    return Object.values(props.poll.votes).reduce((a, b) => a + b, 0);
  });

  const getPercent = (option: string) => {
    if (!props.poll || totalVotes() === 0) return 0;
    return Math.round((props.poll.votes[option] / totalVotes()) * 100);
  };

  return (
    <Show when={props.poll}>
      <div class="glass-panel rounded-lg p-3 mx-3 mb-2 animate-fade-in">
        {/* Header */}
        <div class="flex items-center justify-between mb-2">
          <span class="text-[10px] text-void-violet/60 tracking-[0.2em] uppercase">
            ◈ {props.poll!.active ? "LIVE POLL" : "POLL ENDED"}
          </span>
          <Show when={props.poll!.active}>
            <span class="text-[10px] text-green-500 animate-pulse">● VOTING</span>
          </Show>
        </div>

        {/* Question */}
        <p class="text-void-cyan text-sm font-mono mb-3">{props.poll!.question}</p>

        {/* Options */}
        <div class="space-y-2">
          <For each={props.poll!.options}>
            {(option) => (
              <button
                class="w-full text-left relative overflow-hidden rounded transition-all duration-300"
                classList={{
                  "cursor-pointer hover:border-void-violet/60": props.poll!.active && !props.voted,
                  "cursor-default": !props.poll!.active || !!props.voted,
                  "border-void-violet/40 border": props.voted === option,
                  "border-void-violet/15 border": props.voted !== option,
                }}
                onClick={() => {
                  if (props.poll!.active && !props.voted) {
                    props.onVote(option);
                  }
                }}
                disabled={!props.poll!.active || !!props.voted}
              >
                {/* Progress bar */}
                <div
                  class="absolute inset-0 transition-all duration-500"
                  style={{
                    width: `${props.voted || !props.poll!.active ? getPercent(option) : 0}%`,
                    background: props.voted === option
                      ? "rgba(123, 45, 255, 0.25)"
                      : "rgba(123, 45, 255, 0.1)",
                  }}
                />
                {/* Content */}
                <div class="relative px-3 py-2 flex justify-between items-center">
                  <span class="text-xs text-void-gray font-mono">{option}</span>
                  <Show when={props.voted || !props.poll!.active}>
                    <span class="text-[10px] text-void-violet/80 font-mono">
                      {getPercent(option)}% ({props.poll!.votes[option]})
                    </span>
                  </Show>
                </div>
              </button>
            )}
          </For>
        </div>

        {/* Footer */}
        <div class="mt-2 flex justify-between text-[10px] text-void-gray/50">
          <span>{totalVotes()} vote{totalVotes() !== 1 ? "s" : ""}</span>
          <Show when={props.voted}>
            <span class="text-void-violet/60">You voted: {props.voted}</span>
          </Show>
        </div>
      </div>
    </Show>
  );
}
