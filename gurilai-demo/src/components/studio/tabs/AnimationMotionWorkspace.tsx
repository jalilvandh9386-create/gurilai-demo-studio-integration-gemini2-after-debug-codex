"use client";
import type { HttpAIProvider } from '@gurilai/character-ai';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  AssetUsageMetrics,
  FacialExpressionName,
  FacialParameters,
  MotionHistoryRecord,
  MotionPlan,
  StudioTabId,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock,
  ExternalLink,
  Film,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { LiveVFXGeneratorBar } from '../LiveVFXGeneratorBar';
import { ModelSelector } from '../ModelSelector';
import { extractDomainItemUsage } from '../usageMetrics';

interface AnimationMotionWorkspaceProps {
  character: GurilaiCharacterHandle;
  aiProvider: HttpAIProvider;
  assets: WorkspaceAssetRecord[];
  pricing: TokenPricingSettings;
  selectedModel: string;
  defaultServerModel: string;
  onSelectModel: (model: string) => void;
  authToken?: string;
  motionHistory: MotionHistoryRecord[];
  onAddMotionRecord: (record: MotionHistoryRecord) => void;
  onNavigateTab: (tab: StudioTabId) => void;
}

const PRESET_MOTION_PROMPTS = [
  'بوس بفرست با افکت قلب (Blow a Kiss with Hearts)',
  'عینک آفتابی را با دست روی چشمت بگذار، برقص و زبانت را دربیاور (Put on Glasses, Dance & Stick Tongue)',
  'پشتک بزن و سپس خوشحال به دوربین دست تکان بده (Backflip then Wave)',
  'سوت بزن و هم‌زمان با دست چپ علامت صلح نشان بده (Whistle with Peace Sign)',
  'با اسلحه ۳ بار به سمت هدف شلیک کن با افکت شلیک (Shoot 3x with Muzzle Flash)',
  'توپ رو محکم به جلو پرتاب کن با قوس پرواز (Throw Ball along Arc)',
  'روی دوچرخه بشین و تند پدال بزن و با فرمان دور بزن (Ride Bicycle & Steer)',
  'پشت میز تایپ کن، فنجان قهوه را بردار و یک قلپ بخور (Type then Drink Coffee)',
];

export function AnimationMotionWorkspace({
  character,
  aiProvider,
  assets,
  pricing,
  selectedModel,
  defaultServerModel,
  onSelectModel,
  authToken,
  motionHistory,
  onAddMotionRecord,
  onNavigateTab,
}: AnimationMotionWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [isPlanning, setIsPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const effectiveModel = selectedModel || defaultServerModel;

  // Active motion plan being inspected / edited in the visual timeline
  const [motionPlan, setMotionPlan] = useState<MotionPlan | null>(
    () => character.state.activeMotionPlan
  );
  const [activeUsage, setActiveUsage] = useState<AssetUsageMetrics | undefined>(
    () => motionHistory[0]?.usage
  );

  const isPlaying = character.state.isPlaying;
  const isPaused = character.state.isPaused;

  // 1. Dependency Analysis: Check if plan actions require objects or accessories
  const checkDependencies = (plan: MotionPlan | null) => {
    if (!plan) return { missing: [], satisfied: [] };

    const allSteps = [...(plan.sequence ?? []), ...(plan.parallel ?? [])];
    const missing: Array<{ name: string; category: 'object' | 'accessory'; tab: StudioTabId }> = [];
    const satisfied: string[] = [];

    const existingNames = [
      ...character.state.objects.map((o) => o.name.toLowerCase()),
      ...character.state.accessories.map((a) => a.name.toLowerCase()),
      ...assets.filter((a) => a.approvalStatus === 'approved').map((a) => a.name.toLowerCase()),
    ];

    for (const step of allSteps) {
      if (step.action === 'shoot') {
        const hasGun = existingNames.some((n) => /تفنگ|gun|pistol|rifle|اسلحه/.test(n));
        if (!hasGun) missing.push({ name: 'Gun / Weapon', category: 'object', tab: 'objects' });
        else satisfied.push('Gun / Weapon');
      } else if (step.action === 'throw') {
        const hasBall = existingNames.some((n) => /توپ|ball|object/.test(n));
        if (!hasBall) missing.push({ name: 'Ball / Throw Object', category: 'object', tab: 'objects' });
        else satisfied.push('Ball / Throw Object');
      } else if (step.action === 'eat') {
        const hasEdible = existingNames.some((n) => /موز|banana|apple|burger|food/.test(n));
        if (!hasEdible) missing.push({ name: 'Edible Food / Banana', category: 'object', tab: 'objects' });
        else satisfied.push('Edible Food / Banana');
      } else if (step.action === 'steer') {
        const hasVehicle = existingNames.some((n) => /ماشین|کامیون|car|truck|bicycle|دوچرخه|train/.test(n));
        if (!hasVehicle) missing.push({ name: 'Vehicle (Car / Truck / Bike)', category: 'object', tab: 'objects' });
        else satisfied.push('Vehicle');
      } else if (step.action === 'type_laptop') {
        const hasDeskOrLaptop = existingNames.some((n) => /لپ|laptop|desk|میز|computer/.test(n));
        if (!hasDeskOrLaptop) missing.push({ name: 'Desk / Laptop', category: 'object', tab: 'objects' });
        else satisfied.push('Desk / Laptop');
      }
    }

    return { missing, satisfied };
  };

  const { missing: missingDeps, satisfied: satisfiedDeps } = checkDependencies(motionPlan);

  const playPlanWithFace = (
    plan: MotionPlan,
    expression?: FacialExpressionName,
    facialOverrides?: Partial<FacialParameters>
  ) => {
    const resolvedExpression = plan.expression ?? expression;
    const resolvedOverrides = plan.facialOverrides ?? facialOverrides;
    const enrichedPlan: MotionPlan = {
      ...plan,
      ...(resolvedExpression ? { expression: resolvedExpression } : {}),
      ...(resolvedOverrides ? { facialOverrides: resolvedOverrides } : {}),
    };
    if (resolvedExpression) {
      character.setExpression(resolvedExpression);
    }
    character.executeMotionPlan(enrichedPlan);
    return enrichedPlan;
  };

  const handlePlanMotion = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isPlanning) return;

    setIsPlanning(true);
    setError(null);

    const taskId = `motion_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const planStart = Date.now();

    try {
      const res = await aiProvider.planDomain('motion', {
        taskId,
        prompt: trimmed,
        model: effectiveModel || undefined,
        currentState: {
          role: character.state.role,
          expression: character.state.expression,
          objects: character.state.objects.map((o) => ({
            id: o.id,
            name: o.name,
            socket: o.socket,
            physicsMode: o.physicsMode,
            proceduralKind: o.proceduralKind,
            visible: o.visible,
          })),
          accessories: character.state.accessories.map((a) => ({
            id: a.id,
            name: a.name,
            socket: a.socket,
            proceduralKind: a.proceduralKind,
            visible: a.visible,
          })),
        },
      });

      const interp = res.interpretation;
      if (!interp.motionPlan) {
        throw new Error('AI could not generate a Motion Manifest for this prompt.');
      }

      const usage = extractDomainItemUsage(
        res.usageSummary,
        undefined,
        1,
        Date.now() - planStart
      );

      const resolvedExpression = interp.motionPlan.expression ?? interp.expression;
      const resolvedOverrides = interp.motionPlan.facialOverrides ?? interp.facialOverrides;
      const enrichedPlan = playPlanWithFace(
        interp.motionPlan,
        resolvedExpression,
        resolvedOverrides
      );

      setMotionPlan(enrichedPlan);
      setActiveUsage(usage);

      // Also trigger live custom AI VFX directly onto the stage whenever the prompt asks for one or more effects
      if (/افکت|بارش|بارون|باران|برف|برگ|پاییز|موز|سیب|گیلاس|آلبالو|الماس|توت|هندوانه|هندونه|پرتقال|ستاره|رعد|برق|سکه|حباب|گلبرگ|قلب|confetti|effect|rain|snow|leaf|leaves|autumn|banana|apple|cherry|diamond|strawberry|watermelon|orange|star|lightning|coin|bubble|petal/i.test(trimmed)) {
        void fetch('/api/ai/vfx', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({ prompt: trimmed, model: effectiveModel || undefined }),
        })
          .then((r) => r.json())
          .then((d: { manifests?: import('@gurilai/shared-types').VFXManifest[]; manifest?: import('@gurilai/shared-types').VFXManifest }) => {
            const list =
              Array.isArray(d?.manifests) && d.manifests.length > 0
                ? d.manifests
                : d?.manifest
                  ? [d.manifest]
                  : [];
            for (const fx of list) {
              character.spawnVFX(fx, false);
            }
          })
          .catch(() => {});
      }

      onAddMotionRecord({
        id: `motion_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        prompt: trimmed,
        preferredModel: effectiveModel || undefined,
        summary: enrichedPlan.summary || interp.intentSummary || trimmed,
        plan: enrichedPlan,
        ...(resolvedExpression ? { expression: resolvedExpression } : {}),
        ...(resolvedOverrides ? { facialOverrides: resolvedOverrides } : {}),
        usage,
        createdAt: Date.now(),
      });
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Motion planning failed.');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleExecute = () => {
    if (!motionPlan) return;
    playPlanWithFace(motionPlan, motionPlan.expression, motionPlan.facialOverrides);
  };

  const updateStepDuration = (index: number, isParallel: boolean, deltaMs: number) => {
    if (!motionPlan) return;
    const copy = { ...motionPlan };
    const list = isParallel ? [...(copy.parallel ?? [])] : [...(copy.sequence ?? [])];
    if (list[index]) {
      list[index] = {
        ...list[index],
        durationMs: Math.max(300, Math.min(10000, list[index].durationMs + deltaMs)),
      };
      if (isParallel) copy.parallel = list;
      else copy.sequence = list;
      setMotionPlan(copy);
    }
  };

  const toggleStepLoop = (index: number, isParallel: boolean) => {
    if (!motionPlan) return;
    const copy = { ...motionPlan };
    const list = isParallel ? [...(copy.parallel ?? [])] : [...(copy.sequence ?? [])];
    if (list[index]) {
      list[index] = {
        ...list[index],
        loop: !list[index].loop,
      };
      if (isParallel) copy.parallel = list;
      else copy.sequence = list;
      setMotionPlan(copy);
    }
  };

  const reorderStep = (index: number, dir: -1 | 1) => {
    if (!motionPlan?.sequence) return;
    const seq = [...motionPlan.sequence];
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= seq.length) return;
    const temp = seq[index];
    seq[index] = seq[targetIdx];
    seq[targetIdx] = temp;
    setMotionPlan({ ...motionPlan, sequence: seq });
  };

  const removeStep = (index: number, isParallel: boolean) => {
    if (!motionPlan) return;
    const copy = { ...motionPlan };
    if (isParallel && copy.parallel) {
      copy.parallel = copy.parallel.filter((_, i) => i !== index);
    } else if (copy.sequence) {
      copy.sequence = copy.sequence.filter((_, i) => i !== index);
    }
    setMotionPlan(copy);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-500/10 border border-indigo-500/30 rounded-lg text-indigo-400">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Animation &amp; Motion Studio</h2>
            <p className="text-xs text-slate-400">
              Choreograph multi-action sequences, parallel actions, visual timeline &amp; asset dependencies
            </p>
          </div>
        </div>

        {/* Playback Controls */}
        <div className="flex items-center gap-1.5">
          {isPlaying && !isPaused ? (
            <button
              type="button"
              onClick={() => character.pause()}
              className="p-2 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 rounded-lg transition-colors cursor-pointer"
              title="Pause"
            >
              <Pause className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isPaused) character.resume();
                else handleExecute();
              }}
              className="p-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg transition-colors cursor-pointer"
              title="Play Animation"
            >
              <Play className="w-4 h-4 fill-current" />
            </button>
          )}

          <button
            type="button"
            onClick={() => character.restart()}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 rounded-lg transition-colors cursor-pointer"
            title="Restart from beginning"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Preset Suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_MOTION_PROMPTS.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setPrompt(p)}
            className="text-[11px] px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded-md text-slate-300 transition-colors cursor-pointer"
          >
            {p.split('(')[0].trim()}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form onSubmit={handlePlanMotion} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            dir="auto"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe motion choreography (e.g. سوت بزن و علامت صلح نشان بده)..."
            className="flex-1 bg-[#0B0F17] border border-slate-700/80 focus:border-indigo-500 focus:outline-none rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <ModelSelector
            value={selectedModel}
            onChange={onSelectModel}
            defaultModel={defaultServerModel}
            accent="indigo"
          />
          <button
            type="submit"
            disabled={isPlanning || !prompt.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-100 font-semibold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {isPlanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Choreographing</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Plan Motion Manifest</span>
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
          {error}
        </div>
      )}

      {/* Live Custom AI VFX Bar */}
      <LiveVFXGeneratorBar character={character} selectedModel={effectiveModel || undefined} authToken={authToken} />

      {/* Asset Dependency Check Alert */}
      {missingDeps.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Missing Asset Dependencies Detected</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            This motion requires objects or accessories that have not been constructed yet. Construct them
            in their workspace before running:
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {missingDeps.map((dep, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onNavigateTab(dep.tab)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/50 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>Go create {dep.name} in {dep.tab}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Visual Timeline */}
      {motionPlan && (
        <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                <span>Visual Motion Timeline</span>
                <span className="text-[10px] px-2 py-0.5 bg-indigo-500/20 text-indigo-300 rounded font-mono">
                  {motionPlan.id}
                </span>
                {motionPlan.expression && (
                  <span className="text-[10px] px-2 py-0.5 bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
                    face: {motionPlan.expression}
                  </span>
                )}
                {motionPlan.facialOverrides && Object.keys(motionPlan.facialOverrides).length > 0 && (
                  <span className="text-[10px] px-2 py-0.5 bg-pink-500/15 text-pink-300 border border-pink-500/30 rounded">
                    live facial
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">{motionPlan.summary}</div>
            </div>

            <button
              type="button"
              onClick={handleExecute}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Execute Timeline</span>
            </button>
          </div>

          <ItemUsageBadge usage={activeUsage} pricing={pricing} />

          {/* Sequential Track */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <span>Track 1: Sequential Action Sequence</span>
              <span className="text-slate-500">({motionPlan.sequence?.length ?? 0} steps)</span>
            </div>

            <div className="space-y-1.5">
              {motionPlan.sequence?.map((step, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 bg-[#070B14] border border-slate-800 rounded-lg p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-slate-500 w-5 text-right">{idx + 1}.</span>
                    <span className="font-semibold text-indigo-300">{step.action}</span>
                    {step.target && (
                      <span className="text-[11px] text-slate-400">target: {step.target}</span>
                    )}
                    {step.effect && (
                      <span className="text-[10px] px-1.5 py-0.5 bg-purple-500/20 text-purple-300 rounded">
                        VFX: {step.effect}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Duration Adjuster */}
                    <div className="inline-flex items-center gap-1 bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-[11px]">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span className="font-mono text-slate-300 w-12 text-center">
                        {(step.durationMs / 1000).toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => updateStepDuration(idx, false, -200)}
                        className="px-1 text-slate-400 hover:text-slate-100 cursor-pointer"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStepDuration(idx, false, 200)}
                        className="px-1 text-slate-400 hover:text-slate-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    {/* Loop Toggle */}
                    <button
                      type="button"
                      onClick={() => toggleStepLoop(idx, false)}
                      className={`p-1.5 rounded transition-colors cursor-pointer ${
                        step.loop
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                          : 'bg-slate-900 text-slate-500 hover:text-slate-300'
                      }`}
                      title={step.loop ? 'Continuous Loop' : 'Play Once'}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>

                    {/* Reorder Buttons */}
                    <div className="flex flex-col">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => reorderStep(idx, -1)}
                        className="text-slate-500 hover:text-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === (motionPlan.sequence?.length ?? 1) - 1}
                        onClick={() => reorderStep(idx, 1)}
                        className="text-slate-500 hover:text-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeStep(idx, false)}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Remove Step"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Parallel Track */}
          {motionPlan.parallel && motionPlan.parallel.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <div className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                Track 2: Parallel Simultaneous Execution
              </div>
              <div className="space-y-1.5">
                {motionPlan.parallel.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 bg-[#070B14] border border-emerald-900/30 rounded-lg p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-emerald-300">{step.action}</span>
                      {step.target && (
                        <span className="text-[11px] text-slate-400">target: {step.target}</span>
                      )}
                      {step.effect && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-purple-500/20 text-purple-300 rounded">
                          VFX: {step.effect}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-400 text-xs">
                        {(step.durationMs / 1000).toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => removeStep(idx, true)}
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Planned Motion History List with Tokens, Cost & Build Duration */}
      {motionHistory.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Planned Motion Items ({motionHistory.length})
          </h3>
          <div className="grid gap-2">
            {motionHistory.map((item) => (
              <div
                key={item.id}
                className="bg-[#0B111E] border border-slate-800/90 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100 truncate">{item.summary}</div>
                    <div className="text-[11px] text-slate-400 truncate">{item.prompt}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const enriched = playPlanWithFace(
                        item.plan,
                        item.expression,
                        item.facialOverrides
                      );
                      setMotionPlan(enriched);
                      setActiveUsage(item.usage);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 rounded text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Load &amp; Play</span>
                  </button>
                </div>
                <ItemUsageBadge usage={item.usage} pricing={pricing} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
