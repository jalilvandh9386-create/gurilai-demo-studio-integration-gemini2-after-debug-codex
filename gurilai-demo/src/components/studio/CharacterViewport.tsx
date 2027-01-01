"use client";
import { GurilaiCharacter, type GurilaiCharacterHandle } from '@gurilai/character-react';
import {
  Bone,
  Eye,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useState } from 'react';

interface CharacterViewportProps {
  character: GurilaiCharacterHandle;
}

export function CharacterViewport({ character }: CharacterViewportProps) {
  const [showReferencePeek, setShowReferencePeek] = useState(false);
  const { state, zoom, debugBones } = character;

  return (
    <section className="flex flex-col h-full bg-[#111827] border border-slate-800/90 rounded-xl overflow-hidden">
      {/* Viewport Header Toolbar */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-800/80 bg-[#0F1522]">
        <div className="flex items-center gap-3 min-w-0 text-xs text-slate-400">
          <span className="font-medium text-slate-200 whitespace-nowrap">Character Stage</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{state.role === 'default' ? 'Base Identity' : state.role}</span>
          <span aria-hidden="true">·</span>
          <span className="text-sky-400 truncate">{state.activeActionLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">Expression: {state.expression}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => (state.isPaused ? character.resume() : character.pause())}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700/80 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={state.isPaused ? 'Resume animation' : 'Pause animation'}
          >
            {state.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{state.isPaused ? 'Play' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() => character.restart()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Replay act from beginning (پخش مجدد از ابتدا)"
            aria-label="Replay"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            onClick={() => character.stop()}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            title="Stop motion and return to natural idle"
            aria-label="Stop motion"
          >
            <Square className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-slate-800 mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={() => character.setZoom(zoom - 0.15)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono-tabular text-xs text-slate-400 w-11 text-center select-none">
            {Math.round(zoom * 100)}%
          </span>

          <button
            type="button"
            onClick={() => character.setZoom(zoom + 0.15)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => character.resetView()}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            title="Reset camera view"
            aria-label="Reset camera view"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-slate-800 mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={() => character.setDebugBones(!debugBones)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              debugBones
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
            title="Toggle rig overlay for skeleton, clothing, accessories, objects, and IK grips"
          >
            <Bone className="w-3.5 h-3.5" />
            <span>Rig</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReferencePeek((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showReferencePeek
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
            title="Compare against original Gurilai reference sprite"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Ref</span>
          </button>
        </div>
      </div>

      {/* Main PixiJS Render Stage */}
      <div className="relative flex-1 min-h-[380px] bg-[#0D131F]">
        <GurilaiCharacter controller={character} />

        {debugBones && (
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-2.5 py-1.5 bg-[#0B0F17]/90 border border-slate-700/80 rounded-md text-[11px] text-slate-300 shadow-sm">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#38BDF8] inline-block" />
              Skeleton
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#F472B6] inline-block" />
              Clothing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B] inline-block" />
              Accessories
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#10B981] inline-block" />
              Objects
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#E879F9] inline-block" />
              IK Grips
            </span>
          </div>
        )}

        {showReferencePeek && (
          <div className="absolute bottom-3 left-3 p-2.5 bg-[#0B0F17]/95 border border-slate-700/80 rounded-lg shadow-lg w-36">
            <div className="text-[11px] font-medium text-slate-300 mb-1.5">
              Identity Reference
            </div>
            <img
              src={state.identity.referenceImagePath}
              alt="Gurilai original pixel-art gorilla reference"
              referrerPolicy="no-referrer"
              className="w-full h-auto rounded border border-slate-800 bg-slate-900 object-contain"
            />
          </div>
        )}
      </div>
    </section>
  );
}
