"use client";
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';

interface AnimationPanelProps {
  character: GurilaiCharacterHandle;
}

export function AnimationPanel({ character }: AnimationPanelProps) {
  const { state } = character;
  const plan = state.activeMotionPlan;

  return (
    <div className="space-y-4 text-xs">
      {/* Playback Status & Transport */}
      <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-slate-400">Active State</div>
            <div className="text-sm font-medium text-slate-100 mt-0.5">
              {state.activeActionLabel}
            </div>
          </div>
          <span className="font-mono-tabular text-[11px] text-slate-400">
            {state.isPaused ? 'Paused' : 'Running'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => (state.isPaused ? character.resume() : character.pause())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md font-medium cursor-pointer"
          >
            {state.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{state.isPaused ? 'Resume' : 'Pause'}</span>
          </button>
          <button
            type="button"
            onClick={() => character.restart()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
          <button
            type="button"
            onClick={() => character.stop()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Idle</span>
          </button>
        </div>
      </div>

      {/* Quick Hand & Arm Gestures */}
      <div className="space-y-2">
        <span className="font-medium text-slate-300 block">Quick Hand & Arm Actions</span>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { label: 'Clap', action: 'clap', loop: true },
              { label: 'Natural Eat', action: 'eat', target: 'mouth_target', loop: true, expression: 'chewing' },
              { label: 'Hold Both Hands', action: 'hold', target: 'both', loop: true },
              { label: 'Thumbs Up', action: 'hand_gesture', target: 'right:thumbs_up', loop: true, expression: 'happy' },
              { label: 'Peace Sign', action: 'hand_gesture', target: 'right:peace', loop: true, expression: 'happy' },
              { label: 'Point Side', action: 'hand_gesture', target: 'right:point', loop: true },
              { label: 'Middle Finger', action: 'hand_gesture', target: 'right:middle_finger', loop: true, expression: 'angry' },
              { label: 'Pinch', action: 'hand_gesture', target: 'right:pinch', loop: true },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() =>
                character.playAnimation(item.action, {
                  target: 'target' in item ? item.target : undefined,
                  loop: item.loop,
                  expression: 'expression' in item ? item.expression : undefined,
                  durationMs: 2200,
                })
              }
              className="px-2.5 py-1.5 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-md text-left transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Motion Sequence Inspector */}
      <div className="space-y-2">
        <span className="font-medium text-slate-300 block">Motion Plan Timeline</span>
        {plan ? (
          <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2.5">
            <div className="text-slate-200 font-medium">{plan.summary}</div>
            {plan.sequence.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500">Sequential Steps</div>
                {plan.sequence.map((step, idx) => (
                  <div
                    key={step.id ?? idx}
                    className="flex items-center justify-between py-1 border-b border-slate-800/70 last:border-0"
                  >
                    <span className="text-slate-200">
                      {idx + 1}. {step.action}
                      {step.repetitions > 1 ? ` ×${step.repetitions}` : ''}
                      {step.loop ? ' (loop)' : ''}
                    </span>
                    <span className="font-mono-tabular text-slate-400">
                      {step.durationMs}ms
                    </span>
                  </div>
                ))}
              </div>
            )}
            {plan.parallel.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500">Parallel Simultaneous Tracks</div>
                {plan.parallel.map((step, idx) => (
                  <div
                    key={step.id ?? idx}
                    className="flex items-center justify-between py-1 border-b border-slate-800/70 last:border-0"
                  >
                    <span className="text-sky-300">
                      {step.action}
                      {step.target ? ` → ${step.target}` : ''}
                    </span>
                    <span className="font-mono-tabular text-slate-400">
                      {step.loop ? 'loop' : `${step.durationMs}ms`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="p-3 bg-[#0B0F17] border border-slate-800/70 rounded-lg text-slate-500 leading-relaxed">
            Base character idle active. Enter a prompt below to animate facial expressions, bones, outfits, or props.
          </div>
        )}
      </div>
    </div>
  );
}
