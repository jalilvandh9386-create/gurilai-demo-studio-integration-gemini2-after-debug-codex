"use client";
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import { BONE_IDS } from '@gurilai/shared-types';
import { useState } from 'react';

interface CharacterInspectorProps {
  character: GurilaiCharacterHandle;
}

export function CharacterInspector({ character }: CharacterInspectorProps) {
  const [section, setSection] = useState<'face' | 'bones' | 'identity'>('face');
  const { state } = character;
  const facial = state.facialParams;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
        {(['face', 'bones', 'identity'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSection(tab)}
            className={`flex-1 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
              section === tab
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab === 'face' ? 'Facial Engine' : tab === 'bones' ? `${BONE_IDS.length}-Bone Rig` : 'Identity Spec'}
          </button>
        ))}
      </div>

      {section === 'face' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-[#0B0F17] border border-slate-800 rounded-lg">
            <span className="text-slate-400">Active Expression</span>
            <span className="font-medium text-sky-300">{state.expression}</span>
          </div>

          <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2.5">
            <span className="font-medium text-slate-300 block">Live Facial Parameters</span>
            {(
              [
                { key: 'eyeOpenness', label: 'Eye Openness', min: 0, max: 1.2, step: 0.05 },
                { key: 'eyebrowPosition', label: 'Eyebrow Height', min: -1, max: 1, step: 0.05 },
                { key: 'eyebrowTilt', label: 'Eyebrow Tilt', min: -1, max: 1, step: 0.05 },
                { key: 'jawOpening', label: 'Jaw Opening', min: 0, max: 1, step: 0.05 },
                { key: 'smileIntensity', label: 'Smile Intensity', min: 0, max: 1, step: 0.05 },
                { key: 'tongueVisibility', label: 'Tongue Visibility', min: 0, max: 1, step: 0.05 },
                { key: 'tearIntensity', label: 'Tear Intensity', min: 0, max: 1, step: 0.05 },
                { key: 'headTilt', label: 'Head Tilt (rad)', min: -0.45, max: 0.45, step: 0.02 },
              ] as const
            ).map((ctrl) => (
              <div key={ctrl.key} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">{ctrl.label}</span>
                  <span className="font-mono-tabular text-slate-200">
                    {Number(facial[ctrl.key]).toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={Number(facial[ctrl.key])}
                  onChange={(e) =>
                    character.setFacialOverrides({ [ctrl.key]: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'bones' && (
        <div className="bg-[#0B0F17] border border-slate-800 rounded-lg overflow-hidden">
          <div className="grid grid-cols-4 px-3 py-2 border-b border-slate-800 text-[11px] font-medium text-slate-400">
            <span className="col-span-2">Bone</span>
            <span className="text-right">Rot</span>
            <span className="text-right">World Y</span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/60">
            {BONE_IDS.map((id) => {
              const t = state.bones[id];
              return (
                <div
                  key={id}
                  className="grid grid-cols-4 px-3 py-1.5 text-[11px] hover:bg-slate-800/40"
                >
                  <span className="col-span-2 font-mono-tabular text-slate-200 truncate">
                    {id}
                  </span>
                  <span className="text-right font-mono-tabular text-slate-400">
                    {t ? `${((t.localRotation * 180) / Math.PI).toFixed(0)}°` : '0°'}
                  </span>
                  <span className="text-right font-mono-tabular text-slate-400">
                    {t ? t.worldY.toFixed(0) : '0'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === 'identity' && (
        <div className="space-y-3">
          <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-3">
            <div className="flex items-start gap-3">
              <img
                src={state.identity.referenceImagePath}
                alt="Gurilai source identity sprite"
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-md object-contain bg-slate-900 border border-slate-800 shrink-0"
              />
              <div className="space-y-1">
                <div className="font-medium text-slate-100">{state.identity.name} Persistent Identity</div>
                <div className="text-[11px] text-slate-400">
                  Style: {state.identity.visualLanguage} · Base Height:{' '}
                  {state.identity.proportions.baseHeightPx}px
                </div>
                <div className="text-[11px] text-slate-500">
                  Head/Body Ratio: {state.identity.proportions.headToBodyRatio}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5 pt-1">
              {Object.entries(state.identity.palette).map(([k, hex]) => (
                <div key={k} className="space-y-1">
                  <div
                    className="h-5 rounded border border-white/15"
                    style={{ backgroundColor: hex }}
                    title={`${k}: ${hex}`}
                  />
                  <div className="text-[10px] text-slate-500 truncate">{k}</div>
                </div>
              ))}
            </div>
          </div>

          {character.validationReport && (
            <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-300">Rig & Layer Integrity</span>
                <span className={character.validationReport.valid ? 'text-emerald-400' : 'text-amber-400'}>
                  {character.validationReport.valid ? 'Verified' : 'Attention'}
                </span>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {character.validationReport.checks.map((chk, idx) => (
                  <div
                    key={`${chk.code}_${idx}`}
                    className={`text-[11px] ${
                      chk.passed
                        ? 'text-slate-400'
                        : chk.severity === 'error'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {chk.message}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
