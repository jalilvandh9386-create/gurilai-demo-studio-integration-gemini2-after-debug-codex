# @gurilai/character-assets

Asset caching, background-removal/normalization pipeline, rig-compatible outfit layer builder, and deterministic demonstration presets.

## Exports
- `AssetCache`: LRU in-memory asset cache keyed by normalized category + descriptor + color hint.
- `prepareTransparentSpriteAsset`: Canvas pipeline for transparent background keying, bounding-box trimming, and anchor calculation.
- `buildRigCompatibleOutfit`, `buildAccessorySpec`, `buildPropObjectSpec`, `buildSceneSpec`: Normalized builders binding generated assets to `GorillaRig` bones and sockets.
- `DEMO_SCENARIO_PRESETS`: Local showcase presets for all 5 required demo scenarios.
