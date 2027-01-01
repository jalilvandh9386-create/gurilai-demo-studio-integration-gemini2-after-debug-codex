"use client";
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type { AssetCategory } from '@gurilai/shared-types';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';

interface AssetPanelProps {
  character: GurilaiCharacterHandle;
}

export function AssetPanel({ character }: AssetPanelProps) {
  const [activeTab, setActiveTab] = useState<'active' | AssetCategory>('active');
  const { state } = character;

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg overflow-x-auto">
        {(['active', 'outfit', 'accessory', 'object', 'environment'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {activeTab === 'active' && (
        <div className="space-y-4 text-xs">
          {/* Active Outfit */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-300">Equipped Outfit</span>
              {state.outfit && (
                <button
                  type="button"
                  onClick={() => character.setOutfit(null)}
                  className="text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            {state.outfit ? (
              <div className="p-3 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2">
                <div className="font-medium text-slate-100">{state.outfit.name}</div>
                <p className="text-slate-400 leading-relaxed">{state.outfit.description}</p>
                <div className="text-[11px] text-slate-500">
                  {state.outfit.layers.length} bone-bound layers · Style: {state.outfit.styleTag}
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[#0B0F17] border border-slate-800/70 rounded-lg text-slate-500">
                No outfit equipped
              </div>
            )}
          </div>

          {/* Active Accessories */}
          <div className="space-y-2">
            <span className="font-medium text-slate-300 block">
              Accessories <span className="text-[10px] text-slate-500 font-normal">(Drag on stage or adjust)</span>
            </span>
            {state.accessories.length > 0 ? (
              <div className="space-y-2">
                {state.accessories.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-200 truncate">{acc.name}</div>
                        <div className="text-[11px] text-slate-500">
                          Socket: {acc.socket} · Bone: {acc.boneId}
                          {acc.articulatedAsset ? ` · ${acc.articulatedAsset.parts.length} rigged pixel parts` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            character.updateAccessory(acc.id, { offsetX: 0, offsetY: 0, scale: 1 })
                          }
                          className="px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-slate-200 border border-slate-800 rounded cursor-pointer"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => character.removeAccessory(acc.id)}
                          className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                          aria-label={`Remove ${acc.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                      <label className="space-y-0.5">
                        <span className="flex justify-between">
                          <span>X</span>
                          <span className="font-mono-tabular text-slate-300">{acc.offsetX}</span>
                        </span>
                        <input
                          type="range"
                          min={-120}
                          max={120}
                          step={1}
                          value={acc.offsetX}
                          onChange={(e) =>
                            character.updateAccessory(acc.id, { offsetX: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between">
                          <span>Y</span>
                          <span className="font-mono-tabular text-slate-300">{acc.offsetY}</span>
                        </span>
                        <input
                          type="range"
                          min={-120}
                          max={120}
                          step={1}
                          value={acc.offsetY}
                          onChange={(e) =>
                            character.updateAccessory(acc.id, { offsetY: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between">
                          <span>Scale</span>
                          <span className="font-mono-tabular text-slate-300">{acc.scale.toFixed(2)}</span>
                        </span>
                        <input
                          type="range"
                          min={0.4}
                          max={2.0}
                          step={0.05}
                          value={acc.scale}
                          onChange={(e) =>
                            character.updateAccessory(acc.id, { scale: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-2.5 bg-[#0B0F17] border border-slate-800/70 rounded-lg text-slate-500">
                No accessories attached
              </div>
            )}
          </div>

          {/* Active Interactive Objects */}
          <div className="space-y-2">
            <span className="font-medium text-slate-300 block">
              Interactive Objects <span className="text-[10px] text-slate-500 font-normal">(Drag on stage or adjust)</span>
            </span>
            {state.objects.length > 0 ? (
              <div className="space-y-2">
                {state.objects.map((obj) => (
                  <div
                    key={obj.id}
                    className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-200 truncate">{obj.name}</div>
                        <div className="text-[11px] text-slate-500">
                          Socket: {obj.socket} · Mode: {obj.physicsMode}
                          {obj.articulatedAsset ? ` · ${obj.articulatedAsset.parts.length} rigged pixel parts` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            character.updateObject(obj.id, { offsetX: 0, offsetY: 0, scale: 1 })
                          }
                          className="px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-slate-200 border border-slate-800 rounded cursor-pointer"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => character.removeObject(obj.id)}
                          className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                          aria-label={`Remove ${obj.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <select
                        value={obj.socket}
                        onChange={(e) =>
                          character.updateObject(obj.id, {
                            socket: e.target.value as typeof obj.socket,
                          })
                        }
                        className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-slate-200 cursor-pointer"
                      >
                        <option value="ground_front">Ground Front</option>
                        <option value="ground_left">Ground Left</option>
                        <option value="ground_right">Ground Right</option>
                        <option value="right_hand_grip">Right Hand</option>
                        <option value="left_hand_grip">Left Hand</option>
                        <option value="head_top">Head Top</option>
                        <option value="chest_center">Chest</option>
                      </select>
                      <select
                        value={obj.physicsMode}
                        onChange={(e) =>
                          character.updateObject(obj.id, {
                            physicsMode: e.target.value as typeof obj.physicsMode,
                          })
                        }
                        className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-slate-200 cursor-pointer"
                      >
                        <option value="attached">Attached</option>
                        <option value="ground">Ground</option>
                        <option value="head_balance">Head Balance</option>
                        <option value="juggle">Juggle Sync</option>
                        <option value="floating">Floating</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                      <label className="space-y-0.5">
                        <span className="flex justify-between">
                          <span>X</span>
                          <span className="font-mono-tabular text-slate-300">{obj.offsetX}</span>
                        </span>
                        <input
                          type="range"
                          min={-160}
                          max={160}
                          step={1}
                          value={obj.offsetX}
                          onChange={(e) =>
                            character.updateObject(obj.id, { offsetX: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between">
                          <span>Y</span>
                          <span className="font-mono-tabular text-slate-300">{obj.offsetY}</span>
                        </span>
                        <input
                          type="range"
                          min={-160}
                          max={160}
                          step={1}
                          value={obj.offsetY}
                          onChange={(e) =>
                            character.updateObject(obj.id, { offsetY: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between">
                          <span>Scale</span>
                          <span className="font-mono-tabular text-slate-300">{obj.scale.toFixed(2)}</span>
                        </span>
                        <input
                          type="range"
                          min={0.4}
                          max={2.0}
                          step={0.05}
                          value={obj.scale}
                          onChange={(e) =>
                            character.updateObject(obj.id, { scale: Number(e.target.value) })
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-2.5 bg-[#0B0F17] border border-slate-800/70 rounded-lg text-slate-500">
                No objects in scene
              </div>
            )}
          </div>

          {/* Active Environment */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-300">Environment</span>
              {state.scene && (
                <button
                  type="button"
                  onClick={() => character.setScene(null)}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg">
              {state.scene ? (
                <>
                  <div className="font-medium text-slate-200">{state.scene.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Mood: {state.scene.mood} · Parallax: {state.scene.parallaxStrength}
                  </div>
                </>
              ) : (
                <span className="text-slate-500">None (base character stage)</span>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab !== 'active' && (
        <div className="space-y-2 text-xs">
          {activeTab === 'outfit' && state.outfit ? (
            <div className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg">
              <div className="font-medium text-slate-200">{state.outfit.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{state.outfit.description}</div>
            </div>
          ) : activeTab === 'accessory' && state.accessories.length > 0 ? (
            state.accessories.map((acc) => (
              <div key={acc.id} className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg">
                <div className="font-medium text-slate-200">{acc.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Socket: {acc.socket} · Bone: {acc.boneId}
                </div>
              </div>
            ))
          ) : activeTab === 'object' && state.objects.length > 0 ? (
            state.objects.map((obj) => (
              <div key={obj.id} className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg">
                <div className="font-medium text-slate-200">{obj.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Socket: {obj.socket} · Mode: {obj.physicsMode}
                </div>
              </div>
            ))
          ) : activeTab === 'environment' && state.scene ? (
            <div className="p-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg">
              <div className="font-medium text-slate-200">{state.scene.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{state.scene.description}</div>
            </div>
          ) : (
            <div className="p-4 text-center text-slate-500 bg-[#0B0F17] border border-slate-800/70 rounded-lg">
              No live {activeTab} currently on stage.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
