/**
 * Browser-safe Web Audio API synthesizer for Gorilai.
 * Generates realistic ocean wave surf for page transitions and tropical
 * celebration music/chimes for dance & click interactions without external files.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Synthesizes a realistic rolling ocean wave surf + sea-foam splash (~1.25s).
 */
export function playOceanWaveSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 1.28;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);

    // Warm pink/brown-tinted noise buffer for deep ocean body + surf hiss
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.045 * white) / 1.045;
      data[i] = lastOut * 2.8 + white * 0.18;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    // Sweeping lowpass filter simulates wave rolling in, cresting, then receding
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = "lowpass";
    surfFilter.Q.setValueAtTime(1.4, now);
    surfFilter.frequency.setValueAtTime(160, now);
    surfFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.42);
    surfFilter.frequency.exponentialRampToValueAtTime(220, now + duration);

    const surfGain = ctx.createGain();
    surfGain.gain.setValueAtTime(0.001, now);
    surfGain.gain.linearRampToValueAtTime(0.28, now + 0.34);
    surfGain.gain.linearRampToValueAtTime(0.22, now + 0.56);
    surfGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    source.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(ctx.destination);

    // Secondary airy sea-foam crest hiss around the midpoint splash
    const foamBuffer = ctx.createBuffer(1, length, sampleRate);
    const foamData = foamBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      foamData[i] = Math.random() * 2 - 1;
    }
    const foamSource = ctx.createBufferSource();
    foamSource.buffer = foamBuffer;

    const foamFilter = ctx.createBiquadFilter();
    foamFilter.type = "bandpass";
    foamFilter.frequency.setValueAtTime(2200, now);
    foamFilter.Q.setValueAtTime(0.9, now);

    const foamGain = ctx.createGain();
    foamGain.gain.setValueAtTime(0.0001, now);
    foamGain.gain.linearRampToValueAtTime(0.08, now + 0.44);
    foamGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

    foamSource.connect(foamFilter);
    foamFilter.connect(foamGain);
    foamGain.connect(ctx.destination);

    source.start(now);
    source.stop(now + duration);
    foamSource.start(now);
    foamSource.stop(now + duration);
  } catch {
    // Audio playback can be restricted prior to user interaction; fail silently.
  }
}

/**
 * Synthesizes an upbeat tropical marimba/steel-drum celebration groove (~2.2s)
 * when clicking the dance button or clicking the Gorilla.
 */
export function playDanceCelebrationSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Bouncy tropical island melody (Hz): C5, E5, G5, A5, C6, G5, A5, C6, E6
    const melody: Array<{ time: number; freq: number; dur: number; vol: number }> = [
      { time: 0.0, freq: 523.25, dur: 0.2, vol: 0.16 },
      { time: 0.14, freq: 659.25, dur: 0.2, vol: 0.15 },
      { time: 0.28, freq: 783.99, dur: 0.22, vol: 0.17 },
      { time: 0.44, freq: 880.0, dur: 0.22, vol: 0.15 },
      { time: 0.62, freq: 1046.5, dur: 0.34, vol: 0.18 },
      { time: 0.88, freq: 783.99, dur: 0.18, vol: 0.14 },
      { time: 1.04, freq: 880.0, dur: 0.2, vol: 0.15 },
      { time: 1.22, freq: 1046.5, dur: 0.24, vol: 0.17 },
      { time: 1.44, freq: 1318.51, dur: 0.48, vol: 0.18 },
    ];

    // Warm island marimba bass groove
    const bass: Array<{ time: number; freq: number; dur: number }> = [
      { time: 0.0, freq: 130.81, dur: 0.28 },
      { time: 0.32, freq: 196.0, dur: 0.24 },
      { time: 0.62, freq: 174.61, dur: 0.28 },
      { time: 0.96, freq: 196.0, dur: 0.26 },
      { time: 1.28, freq: 130.81, dur: 0.45 },
    ];

    for (const note of melody) {
      const start = now + note.time;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, start);

      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(note.freq * 2, start);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.28, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(note.vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

      osc.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + note.dur + 0.02);
      harmonic.stop(start + note.dur + 0.02);
    }

    for (const beat of bass) {
      const start = now + beat.time;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(beat.freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + beat.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + beat.dur + 0.02);
    }
  } catch {
    // Ignore autoplay blocks gracefully
  }
}

function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("gorilai:sound") !== "false";
  } catch {
    return true;
  }
}

export function playLeafRustleSound(): void {
  try {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.25;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.6;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration);
  } catch {
    // ignore
  }
}

let foleyBusCache: { ctx: AudioContext; node: AudioNode } | null = null;

function getFoleyDestination(ctx: AudioContext): AudioNode {
  if (foleyBusCache && foleyBusCache.ctx === ctx) {
    return foleyBusCache.node;
  }
  const boost = ctx.createGain();
  boost.gain.value = 1.65;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 10;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.14;

  boost.connect(compressor);
  compressor.connect(ctx.destination);
  foleyBusCache = { ctx, node: boost };
  return boost;
}

function createWoodNoiseBuffer(
  ctx: AudioContext,
  duration: number,
  grainFreq = 0,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.14 * white) / 1.14;
    const grain =
      grainFreq > 0
        ? 0.62 + 0.38 * Math.sin((i / sampleRate) * Math.PI * 2 * grainFreq)
        : 1;
    data[i] = Math.max(-1, Math.min(1, (lastOut * 1.9 + white * 0.72) * grain));
  }
  return buffer;
}

function createStickSlipCreakBuffer(
  ctx: AudioContext,
  duration: number,
  baseRate: number,
  peakBoost: number,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    const u = i / length;
    const rate =
      baseRate +
      peakBoost * Math.sin(Math.PI * u) +
      11 * Math.sin(t * 25);
    phase += rate / sampleRate;
    if (phase >= 1) phase -= 1;
    const env = Math.pow(Math.sin(Math.PI * u), 0.65);
    const pulse =
      Math.exp(-phase * 8.5) *
      (Math.sin(phase * Math.PI * 4.5) + 0.55 * Math.sin(phase * Math.PI * 9.2));
    data[i] = Math.max(
      -1,
      Math.min(1, pulse * env * (0.95 + 0.2 * (Math.random() * 2 - 1))),
    );
  }
  return buffer;
}

/**
 * Realistic wooden wardrobe double-door opening:
 * crisp brass handle unlatch click-clack + warm oak air swing + soft cushioned stop.
 */
export function playWardrobeDoorOpenSound(): void {
  try {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const dest = getFoleyDestination(ctx);
    const now = ctx.currentTime + 0.015;

    // 1) Two-step crisp wood & brass latch release (no harsh buzzing)
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = "triangle";
    latchOsc.frequency.setValueAtTime(240, now);
    latchOsc.frequency.exponentialRampToValueAtTime(95, now + 0.042);
    latchGain.gain.setValueAtTime(0.001, now);
    latchGain.gain.linearRampToValueAtTime(0.56, now + 0.004);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    latchOsc.connect(latchGain);
    latchGain.connect(dest);
    latchOsc.start(now);
    latchOsc.stop(now + 0.056);

    const click1 = ctx.createBufferSource();
    click1.buffer = createWoodNoiseBuffer(ctx, 0.028);
    const click1Filter = ctx.createBiquadFilter();
    click1Filter.type = "bandpass";
    click1Filter.frequency.setValueAtTime(1620, now);
    click1Filter.Q.setValueAtTime(1.7, now);
    const click1Gain = ctx.createGain();
    click1Gain.gain.setValueAtTime(0.001, now);
    click1Gain.gain.linearRampToValueAtTime(0.48, now + 0.003);
    click1Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
    click1.connect(click1Filter);
    click1Filter.connect(click1Gain);
    click1Gain.connect(dest);
    click1.start(now);
    click1.stop(now + 0.03);

    const click2At = now + 0.038;
    const click2 = ctx.createBufferSource();
    click2.buffer = createWoodNoiseBuffer(ctx, 0.026);
    const click2Filter = ctx.createBiquadFilter();
    click2Filter.type = "bandpass";
    click2Filter.frequency.setValueAtTime(1180, click2At);
    click2Filter.Q.setValueAtTime(1.5, click2At);
    const click2Gain = ctx.createGain();
    click2Gain.gain.setValueAtTime(0.001, click2At);
    click2Gain.gain.linearRampToValueAtTime(0.36, click2At + 0.003);
    click2Gain.gain.exponentialRampToValueAtTime(0.001, click2At + 0.022);
    click2.connect(click2Filter);
    click2Filter.connect(click2Gain);
    click2Gain.connect(dest);
    click2.start(click2At);
    click2.stop(click2At + 0.028);

    // 2) Smooth satin oak door air swing + warm cabinet resonance
    const swingStart = now + 0.035;
    const swingDur = 0.28;
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = createWoodNoiseBuffer(ctx, swingDur);
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = "lowpass";
    airFilter.frequency.setValueAtTime(240, swingStart);
    airFilter.frequency.exponentialRampToValueAtTime(620, swingStart + 0.12);
    airFilter.frequency.exponentialRampToValueAtTime(280, swingStart + swingDur);
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.001, swingStart);
    airGain.gain.linearRampToValueAtTime(0.54, swingStart + 0.065);
    airGain.gain.exponentialRampToValueAtTime(0.001, swingStart + swingDur);
    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(dest);
    airSrc.start(swingStart);
    airSrc.stop(swingStart + swingDur + 0.015);

    const woodAirSrc = ctx.createBufferSource();
    woodAirSrc.buffer = createWoodNoiseBuffer(ctx, swingDur);
    const woodAirFilter = ctx.createBiquadFilter();
    woodAirFilter.type = "bandpass";
    woodAirFilter.frequency.setValueAtTime(440, swingStart);
    woodAirFilter.frequency.exponentialRampToValueAtTime(690, swingStart + 0.14);
    woodAirFilter.frequency.exponentialRampToValueAtTime(460, swingStart + swingDur);
    woodAirFilter.Q.setValueAtTime(1.15, swingStart);
    const woodAirGain = ctx.createGain();
    woodAirGain.gain.setValueAtTime(0.001, swingStart);
    woodAirGain.gain.linearRampToValueAtTime(0.46, swingStart + 0.07);
    woodAirGain.gain.exponentialRampToValueAtTime(0.001, swingStart + swingDur);
    woodAirSrc.connect(woodAirFilter);
    woodAirFilter.connect(woodAirGain);
    woodAirGain.connect(dest);
    woodAirSrc.start(swingStart);
    woodAirSrc.stop(swingStart + swingDur + 0.015);

    // 3) Soft cushioned wood hinge-limit settle
    const stopAt = swingStart + 0.21;
    const stopOsc = ctx.createOscillator();
    const stopGain = ctx.createGain();
    stopOsc.type = "triangle";
    stopOsc.frequency.setValueAtTime(170, stopAt);
    stopOsc.frequency.exponentialRampToValueAtTime(68, stopAt + 0.085);
    stopGain.gain.setValueAtTime(0.001, stopAt);
    stopGain.gain.linearRampToValueAtTime(0.44, stopAt + 0.005);
    stopGain.gain.exponentialRampToValueAtTime(0.001, stopAt + 0.095);
    stopOsc.connect(stopGain);
    stopGain.connect(dest);
    stopOsc.start(stopAt);
    stopOsc.stop(stopAt + 0.105);

    const stopClick = ctx.createBufferSource();
    stopClick.buffer = createWoodNoiseBuffer(ctx, 0.042);
    const stopFilter = ctx.createBiquadFilter();
    stopFilter.type = "bandpass";
    stopFilter.frequency.setValueAtTime(520, stopAt);
    stopFilter.Q.setValueAtTime(1.25, stopAt);
    const stopClickGain = ctx.createGain();
    stopClickGain.gain.setValueAtTime(0.001, stopAt);
    stopClickGain.gain.linearRampToValueAtTime(0.36, stopAt + 0.003);
    stopClickGain.gain.exponentialRampToValueAtTime(0.001, stopAt + 0.038);
    stopClick.connect(stopFilter);
    stopFilter.connect(stopClickGain);
    stopClickGain.connect(dest);
    stopClick.start(stopAt);
    stopClick.stop(stopAt + 0.045);
  } catch {
    // ignore
  }
}

/**
 * Realistic wooden wardrobe double-door closing:
 * soft air sweep + gentle hinge settle + warm solid oak thud & brass catch click.
 */
export function playWardrobeDoorCloseSound(): void {
  try {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const dest = getFoleyDestination(ctx);
    const now = ctx.currentTime + 0.015;

    // 1) Air sweep + brief closing hinge settle
    const sweepDur = 0.22;
    const sweepSrc = ctx.createBufferSource();
    sweepSrc.buffer = createWoodNoiseBuffer(ctx, sweepDur);
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = "lowpass";
    sweepFilter.frequency.setValueAtTime(580, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(200, now + sweepDur);
    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.001, now);
    sweepGain.gain.linearRampToValueAtTime(0.34, now + 0.05);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + sweepDur);
    sweepSrc.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(dest);
    sweepSrc.start(now);
    sweepSrc.stop(now + sweepDur + 0.015);

    const miniCreak = ctx.createBufferSource();
    miniCreak.buffer = createStickSlipCreakBuffer(ctx, 0.16, 86, -24);
    const miniFilter = ctx.createBiquadFilter();
    miniFilter.type = "bandpass";
    miniFilter.frequency.setValueAtTime(580, now);
    miniFilter.Q.setValueAtTime(1.6, now);
    const miniGain = ctx.createGain();
    miniGain.gain.setValueAtTime(0.001, now);
    miniGain.gain.linearRampToValueAtTime(0.44, now + 0.035);
    miniGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    miniCreak.connect(miniFilter);
    miniFilter.connect(miniGain);
    miniGain.connect(dest);
    miniCreak.start(now);
    miniCreak.stop(now + 0.17);

    // 2) Solid oak cabinet shut thud (mid-punch audible on all speakers)
    const shutAt = now + 0.18;
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = "triangle";
    thudOsc.frequency.setValueAtTime(235, shutAt);
    thudOsc.frequency.exponentialRampToValueAtTime(68, shutAt + 0.12);
    thudGain.gain.setValueAtTime(0.001, shutAt);
    thudGain.gain.linearRampToValueAtTime(0.78, shutAt + 0.005);
    thudGain.gain.exponentialRampToValueAtTime(0.001, shutAt + 0.14);
    thudOsc.connect(thudGain);
    thudGain.connect(dest);
    thudOsc.start(shutAt);
    thudOsc.stop(shutAt + 0.15);

    const impactSrc = ctx.createBufferSource();
    impactSrc.buffer = createWoodNoiseBuffer(ctx, 0.065);
    const impactFilter = ctx.createBiquadFilter();
    impactFilter.type = "bandpass";
    impactFilter.frequency.setValueAtTime(620, shutAt);
    impactFilter.Q.setValueAtTime(1.3, shutAt);
    const impactGain = ctx.createGain();
    impactGain.gain.setValueAtTime(0.001, shutAt);
    impactGain.gain.linearRampToValueAtTime(0.64, shutAt + 0.004);
    impactGain.gain.exponentialRampToValueAtTime(0.001, shutAt + 0.06);
    impactSrc.connect(impactFilter);
    impactFilter.connect(impactGain);
    impactGain.connect(dest);
    impactSrc.start(shutAt);
    impactSrc.stop(shutAt + 0.07);

    // 3) Crisp brass latch catch click
    const catchAt = shutAt + 0.026;
    const catchSrc = ctx.createBufferSource();
    catchSrc.buffer = createWoodNoiseBuffer(ctx, 0.036);
    const catchFilter = ctx.createBiquadFilter();
    catchFilter.type = "bandpass";
    catchFilter.frequency.setValueAtTime(1850, catchAt);
    catchFilter.Q.setValueAtTime(2.0, catchAt);
    const catchGain = ctx.createGain();
    catchGain.gain.setValueAtTime(0.001, catchAt);
    catchGain.gain.linearRampToValueAtTime(0.48, catchAt + 0.003);
    catchGain.gain.exponentialRampToValueAtTime(0.001, catchAt + 0.032);
    catchSrc.connect(catchFilter);
    catchFilter.connect(catchGain);
    catchGain.connect(dest);
    catchSrc.start(catchAt);
    catchSrc.stop(catchAt + 0.038);
  } catch {
    // ignore
  }
}

/**
 * Realistic wooden drawer opening:
 * warm wood unseat tuk + smooth waxed wooden runner glide + cushioned end-stop thock.
 */
export function playDrawerOpenSound(): void {
  try {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const dest = getFoleyDestination(ctx);
    const now = ctx.currentTime + 0.015;

    // 1) Warm wooden pull unseat tap (no synthetic ring beep)
    const tugOsc = ctx.createOscillator();
    const tugGain = ctx.createGain();
    tugOsc.type = "triangle";
    tugOsc.frequency.setValueAtTime(195, now);
    tugOsc.frequency.exponentialRampToValueAtTime(84, now + 0.044);
    tugGain.gain.setValueAtTime(0.001, now);
    tugGain.gain.linearRampToValueAtTime(0.46, now + 0.004);
    tugGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
    tugOsc.connect(tugGain);
    tugGain.connect(dest);
    tugOsc.start(now);
    tugOsc.stop(now + 0.058);

    const pullTap = ctx.createBufferSource();
    pullTap.buffer = createWoodNoiseBuffer(ctx, 0.032);
    const pullFilter = ctx.createBiquadFilter();
    pullFilter.type = "bandpass";
    pullFilter.frequency.setValueAtTime(760, now);
    pullFilter.Q.setValueAtTime(1.3, now);
    const pullTapGain = ctx.createGain();
    pullTapGain.gain.setValueAtTime(0.001, now);
    pullTapGain.gain.linearRampToValueAtTime(0.38, now + 0.003);
    pullTapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    pullTap.connect(pullFilter);
    pullFilter.connect(pullTapGain);
    pullTapGain.connect(dest);
    pullTap.start(now);
    pullTap.stop(now + 0.034);

    // 2) Smooth waxed wood-on-wood runner glide + hollow drawer resonance
    const slideStart = now + 0.02;
    const slideDur = 0.21;
    const railSrc = ctx.createBufferSource();
    railSrc.buffer = createWoodNoiseBuffer(ctx, slideDur);

    const railFilter = ctx.createBiquadFilter();
    railFilter.type = "bandpass";
    railFilter.frequency.setValueAtTime(450, slideStart);
    railFilter.frequency.exponentialRampToValueAtTime(840, slideStart + slideDur);
    railFilter.Q.setValueAtTime(1.15, slideStart);

    const boxFilter = ctx.createBiquadFilter();
    boxFilter.type = "lowpass";
    boxFilter.frequency.setValueAtTime(320, slideStart);

    const railGain = ctx.createGain();
    railGain.gain.setValueAtTime(0.001, slideStart);
    railGain.gain.linearRampToValueAtTime(0.7, slideStart + 0.038);
    railGain.gain.linearRampToValueAtTime(0.56, slideStart + 0.14);
    railGain.gain.exponentialRampToValueAtTime(0.001, slideStart + slideDur);

    const boxGain = ctx.createGain();
    boxGain.gain.setValueAtTime(0.65, slideStart);

    railSrc.connect(railFilter);
    railSrc.connect(boxFilter);
    railFilter.connect(railGain);
    boxFilter.connect(boxGain);
    boxGain.connect(railGain);
    railGain.connect(dest);
    railSrc.start(slideStart);
    railSrc.stop(slideStart + slideDur + 0.015);

    // 3) Warm solid wooden drawer end-stop thock
    const stopAt = slideStart + 0.175;
    const stopOsc = ctx.createOscillator();
    const stopGain = ctx.createGain();
    stopOsc.type = "triangle";
    stopOsc.frequency.setValueAtTime(190, stopAt);
    stopOsc.frequency.exponentialRampToValueAtTime(68, stopAt + 0.085);
    stopGain.gain.setValueAtTime(0.001, stopAt);
    stopGain.gain.linearRampToValueAtTime(0.68, stopAt + 0.005);
    stopGain.gain.exponentialRampToValueAtTime(0.001, stopAt + 0.095);
    stopOsc.connect(stopGain);
    stopGain.connect(dest);
    stopOsc.start(stopAt);
    stopOsc.stop(stopAt + 0.105);

    const stopTap = ctx.createBufferSource();
    stopTap.buffer = createWoodNoiseBuffer(ctx, 0.048);
    const stopFilter = ctx.createBiquadFilter();
    stopFilter.type = "bandpass";
    stopFilter.frequency.setValueAtTime(560, stopAt);
    stopFilter.Q.setValueAtTime(1.3, stopAt);
    const stopTapGain = ctx.createGain();
    stopTapGain.gain.setValueAtTime(0.001, stopAt);
    stopTapGain.gain.linearRampToValueAtTime(0.52, stopAt + 0.003);
    stopTapGain.gain.exponentialRampToValueAtTime(0.001, stopAt + 0.044);
    stopTap.connect(stopFilter);
    stopFilter.connect(stopTapGain);
    stopTapGain.connect(dest);
    stopTap.start(stopAt);
    stopTap.stop(stopAt + 0.052);
  } catch {
    // ignore
  }
}

/**
 * Realistic wooden drawer closing:
 * descending wood rail glide + flush cabinet frame seated thunk.
 */
export function playDrawerCloseSound(): void {
  try {
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const dest = getFoleyDestination(ctx);
    const now = ctx.currentTime + 0.015;

    // 1) Descending wood runner slide
    const slideDur = 0.2;
    const railSrc = ctx.createBufferSource();
    railSrc.buffer = createWoodNoiseBuffer(ctx, slideDur, 22);
    const railFilter = ctx.createBiquadFilter();
    railFilter.type = "bandpass";
    railFilter.frequency.setValueAtTime(1160, now);
    railFilter.frequency.exponentialRampToValueAtTime(540, now + slideDur);
    railFilter.Q.setValueAtTime(1.35, now);
    const railGain = ctx.createGain();
    railGain.gain.setValueAtTime(0.001, now);
    railGain.gain.linearRampToValueAtTime(0.76, now + 0.035);
    railGain.gain.exponentialRampToValueAtTime(0.001, now + slideDur);
    railSrc.connect(railFilter);
    railFilter.connect(railGain);
    railGain.connect(dest);
    railSrc.start(now);
    railSrc.stop(now + slideDur + 0.015);

    // 2) Flush seated wooden cabinet thunk
    const seatAt = now + 0.17;
    const seatOsc = ctx.createOscillator();
    const seatGain = ctx.createGain();
    seatOsc.type = "triangle";
    seatOsc.frequency.setValueAtTime(205, seatAt);
    seatOsc.frequency.exponentialRampToValueAtTime(64, seatAt + 0.09);
    seatGain.gain.setValueAtTime(0.001, seatAt);
    seatGain.gain.linearRampToValueAtTime(0.74, seatAt + 0.005);
    seatGain.gain.exponentialRampToValueAtTime(0.001, seatAt + 0.105);
    seatOsc.connect(seatGain);
    seatGain.connect(dest);
    seatOsc.start(seatAt);
    seatOsc.stop(seatAt + 0.115);

    const seatClick = ctx.createBufferSource();
    seatClick.buffer = createWoodNoiseBuffer(ctx, 0.05);
    const seatFilter = ctx.createBiquadFilter();
    seatFilter.type = "bandpass";
    seatFilter.frequency.setValueAtTime(620, seatAt);
    seatFilter.Q.setValueAtTime(1.3, seatAt);
    const seatNoiseGain = ctx.createGain();
    seatNoiseGain.gain.setValueAtTime(0.001, seatAt);
    seatNoiseGain.gain.linearRampToValueAtTime(0.58, seatAt + 0.003);
    seatNoiseGain.gain.exponentialRampToValueAtTime(0.001, seatAt + 0.046);
    seatClick.connect(seatFilter);
    seatFilter.connect(seatNoiseGain);
    seatNoiseGain.connect(dest);
    seatClick.start(seatAt);
    seatClick.stop(seatAt + 0.054);
  } catch {
    // ignore
  }
}
