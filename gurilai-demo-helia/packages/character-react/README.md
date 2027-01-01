# @gurilai/character-react

Portable React integration package for the Gurilai Character Engine.

## Installation & Usage

```tsx
import { GurilaiCharacter, useGurilaiCharacter } from '@gurilai/character-react';

export function MyHostApp() {
  const character = useGurilaiCharacter({
    characterId: 'gurilai-default',
    role: 'football-player',
  });

  return (
    <div style={{ width: 640, height: 480 }}>
      <GurilaiCharacter controller={character} />
      <button onClick={() => character.playAnimation('dance', { loop: true })}>
        Dance
      </button>
    </div>
  );
}
```
