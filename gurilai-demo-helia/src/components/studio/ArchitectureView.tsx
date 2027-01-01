"use client";
export function ArchitectureView() {
  const packages = [
    {
      name: '@gurilai/shared-types',
      role: 'Canonical 50-bone skeleton IDs, attachment sockets, articulated pixel-rig schemas, Zod-validated MotionPlan contracts, and usage accounting types.',
    },
    {
      name: '@gurilai/character-core',
      role: 'Persistent GURILAI_IDENTITY_SPEC and incremental GorillaCore state manager.',
    },
    {
      name: '@gurilai/character-face',
      role: 'EmotionController, FacialController, 12 expression presets, autonomous blinking, micro eye darts, and chewing animation.',
    },
    {
      name: '@gurilai/character-animation',
      role: 'GorillaRig FK solver, joint limits, 2-bone analytical IKController, ProceduralMotion evaluators, MotionPlanner, and 60fps AnimationController.',
    },
    {
      name: '@gurilai/character-assets',
      role: 'LRU AssetCache, offscreen canvas transparency/crop pipeline, rig-bound outfit layer builder, and 5 local showcase presets.',
    },
    {
      name: '@gurilai/character-renderer',
      role: 'PixiJS v8 nearest-neighbor pixel sprite renderer, controllable face renderer, parallax SceneLayerRenderer, and debug rig overlay.',
    },
    {
      name: '@gurilai/character-ai',
      role: 'Provider-agnostic AIProvider interface, HttpAIProvider proxy, server-side OpenAIServerProvider, CostCalculator, and UsageTracker.',
    },
    {
      name: '@gurilai/character-react',
      role: 'Portable <GurilaiCharacter /> component and useGurilaiCharacter() imperative hook.',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6 text-sm">
      <div className="border-b border-slate-800 pb-4">
        <h1 className="text-xl font-semibold text-slate-100">
          Gurilai Engine Architecture & Configuration
        </h1>
        <p className="text-slate-400 mt-1">
          Modular package separation keeping rendering, skeletal IK, AI planning, and the Studio application cleanly decoupled.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {packages.map((pkg) => (
          <div
            key={pkg.name}
            className="p-4 bg-[#111827] border border-slate-800 rounded-xl space-y-1.5"
          >
            <div className="font-mono-tabular text-xs font-semibold text-sky-400">{pkg.name}</div>
            <p className="text-xs text-slate-300 leading-relaxed">{pkg.role}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-[#111827] border border-slate-800 rounded-xl space-y-2">
          <h2 className="font-semibold text-slate-100">Server-Side OpenAI Setup</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Configure these environment variables in AI Studio Secrets or your server environment. Keys are never sent to browser code.
          </p>
          <pre className="font-mono-tabular text-xs bg-[#0B0F17] border border-slate-800 rounded-lg p-3 text-slate-300">
{`OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini`}
          </pre>
        </div>

        <div className="p-4 bg-[#111827] border border-slate-800 rounded-xl space-y-2">
          <h2 className="font-semibold text-slate-100">Adding New Motion Capabilities</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            1. Add the verb to <code className="font-mono-tabular text-slate-200">MOTION_ACTION_VERBS</code> in <code className="font-mono-tabular text-slate-200">@gurilai/shared-types</code>.<br />
            2. Implement its procedural pose and optional IK targets in <code className="font-mono-tabular text-slate-200">evaluateActionStep</code> inside <code className="font-mono-tabular text-slate-200">ProceduralMotion.ts</code>.<br />
            3. All existing AI planners and React hooks gain the capability automatically after Zod validation.
          </p>
        </div>
      </div>
    </div>
  );
}
