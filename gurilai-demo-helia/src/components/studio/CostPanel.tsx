"use client";
import type { TaskCostSummary } from '@gurilai/shared-types';
import { Clock, Trash2 } from 'lucide-react';

interface CostPanelProps {
  tasks: TaskCostSummary[];
  onClearHistory: () => void;
}

function formatUsd(val: number | null, basis: 'configured_table' | 'unavailable'): string {
  if (val === null || basis === 'unavailable') return 'Pricing unavailable';
  return `$${val.toFixed(5)}`;
}

function formatClockTime(ts?: number): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return '--:--:--';
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDuration(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function CostPanel({ tasks, onClearHistory }: CostPanelProps) {
  const validTasks = tasks.filter((t): t is TaskCostSummary => Boolean(t && typeof t.taskId === 'string'));
  const sessionInputTokens = validTasks.reduce((acc, t) => acc + (t.totalInputTokens ?? 0), 0);
  const sessionOutputTokens = validTasks.reduce((acc, t) => acc + (t.totalOutputTokens ?? 0), 0);
  const sessionCostUsd = validTasks.reduce((acc, t) => acc + (t.totalKnownCostUsd ?? 0), 0);
  const sessionDurationMs = validTasks.reduce((acc, t) => acc + (t.totalDurationMs ?? 0), 0);
  const lastCompletedTs = validTasks[0]?.completedAt ?? validTasks[0]?.createdAt;

  return (
    <div className="space-y-4 text-xs">
      {/* Session Totals */}
      <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-300">Session API Accounting</span>
          {validTasks.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <div className="text-[11px] text-slate-500">Input Tokens</div>
            <div className="font-mono-tabular text-sm font-semibold text-slate-100">
              {sessionInputTokens.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Output Tokens</div>
            <div className="font-mono-tabular text-sm font-semibold text-slate-100">
              {sessionOutputTokens.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Known Cost</div>
            <div className="font-mono-tabular text-sm font-semibold text-sky-400">
              ${sessionCostUsd.toFixed(5)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Gen Time / Clock</div>
            <div className="font-mono-tabular text-sm font-semibold text-emerald-300">
              {formatDuration(sessionDurationMs)}
              {lastCompletedTs ? (
                <span className="text-[11px] font-normal text-slate-400 ml-1.5">
                  {formatClockTime(lastCompletedTs)}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Per-Task Breakdown */}
      {validTasks.length === 0 ? (
        <div className="p-4 bg-[#0B0F17] border border-slate-800/70 rounded-lg text-slate-500 text-center leading-relaxed">
          No AI usage recorded yet. Idle animation runs locally at $0.00. Submit a prompt to inspect actual token, timing, and cost metrics per task.
        </div>
      ) : (
        <div className="space-y-3">
          {validTasks.map((task) => (
            <div
              key={task.taskId}
              className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-200 line-clamp-2">{task.prompt}</div>
                  <div className="font-mono-tabular text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                    <span>{task.taskId}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-tabular font-semibold text-sky-400">
                    ${task.totalKnownCostUsd.toFixed(5)}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-emerald-300/90 inline-flex items-center justify-end gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{formatClockTime(task.completedAt ?? task.createdAt)}</span>
                    <span className="text-slate-500">·</span>
                    <span>{formatDuration(task.totalDurationMs)}</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-800/80 pt-2 space-y-2">
                {task.operations.map((op) => (
                  <div key={op.id} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300 truncate">{op.label}</span>
                      <div className="font-mono-tabular shrink-0 flex items-center gap-2">
                        {typeof op.durationMs === 'number' && op.durationMs > 0 && (
                          <span className="text-[11px] text-emerald-300/80">
                            {formatDuration(op.durationMs)}
                          </span>
                        )}
                        <span
                          className={
                            op.status === 'failed'
                              ? 'text-rose-400'
                              : op.costBasis === 'unavailable'
                                ? 'text-amber-400'
                                : 'text-slate-200'
                          }
                        >
                          {op.status === 'failed'
                            ? 'Failed'
                            : formatUsd(op.costUsd, op.costBasis)}
                        </span>
                      </div>
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-500 flex flex-wrap gap-x-2">
                      <span className="text-sky-300/90">{op.provider} · {op.model}</span>
                      <span>{formatClockTime(op.timestamp)}</span>
                      {op.kind === 'text' ? (
                        <>
                          <span>{op.inputTokens.toLocaleString()} in</span>
                          <span>{op.outputTokens.toLocaleString()} out</span>
                        </>
                      ) : (
                        <span>
                          {op.imageCount} image ({op.imageSize} · {op.imageQuality})
                        </span>
                      )}
                      {op.errorMessage && (
                        <span className="text-rose-400">{op.errorMessage}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {task.hasUnavailablePricing && (
                <div className="text-[11px] text-amber-400">
                  Note: One or more operations used a model without configured pricing in the pricing table.
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
