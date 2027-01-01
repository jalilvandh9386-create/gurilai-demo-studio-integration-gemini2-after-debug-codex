'use client';

import type { CharacterAppearanceConfig, CharacterState } from '@gurilai/shared-types';
import { useEffect, useRef } from 'react';
import {
  useGurilaiCharacter,
  type GurilaiCharacterHandle,
} from './useGurilaiCharacter';

export interface GurilaiCharacterProps {
  characterId?: string;
  role?: string;
  appearance?: CharacterAppearanceConfig;
  initialState?: Partial<CharacterState>;
  onStateChange?: (state: CharacterState) => void;
  /** Optional external handle from useGurilaiCharacter() for imperative control */
  controller?: GurilaiCharacterHandle;
  /** Hide built-in scene backdrop so character renders purely transparent */
  transparentOnly?: boolean;
  /** Disable 10fps React state polling when inspector telemetry is not needed */
  syncTelemetry?: boolean;
  className?: string;
}

/**
 * Portable <GurilaiCharacter /> component.
 * Can be mounted standalone in any React/Next.js host application without importing Studio UI.
 */
export function GurilaiCharacter({
  characterId = 'gurilai-default',
  role,
  appearance,
  initialState,
  onStateChange,
  controller,
  transparentOnly = false,
  syncTelemetry = true,
  className = '',
}: GurilaiCharacterProps) {
  const internalHandle = useGurilaiCharacter(
    controller
      ? {}
      : { characterId, role, appearance, initialState, onStateChange, showScene: !transparentOnly, syncTelemetry }
  );
  const handle = controller ?? internalHandle;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef(handle.mountRenderer);
  const unmountRef = useRef(handle.unmountRenderer);

  useEffect(() => {
    mountRef.current = handle.mountRenderer;
    unmountRef.current = handle.unmountRenderer;
  });

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    void mountRef.current(el);
    return () => {
      unmountRef.current();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      data-gurilai-character={characterId}
      className={`relative w-full h-full select-none ${transparentOnly ? 'overflow-visible' : 'overflow-hidden'} ${className}`}
    />
  );
}
