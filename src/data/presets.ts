import type { VoiceProfile, WaveformType } from '../types';

export function defaultVoiceProfile(): VoiceProfile {
  return {
    schemaVersion: 3,
    id: 'builtin-skeleton',
    name: 'Chill Skeleton',
    builtin: true,
    portrait: 'skeleton',
    sourceType: 'synth',
    waveform: 'pulse50',
    baseFreq: 145,
    noiseMix: 0,
    formant: 'off',
    transientMix: 50,
    detuneCents: 0,
    jitterCents: 24,
    slideCents: -35,
    durationMs: 72,
    bitcrush: 14,
    retroFilterOn: false,
    filterCutoffHz: 1800,
    monophonicChoke: true,
    autoLoopSlice: true,
    pitchMode: 'vowel',
    scaleLock: 'off',
    punctProsody: true,
    expressiveAudioSync: true,
    expressiveIntensity: 'normal',
    cps: 24,
    bleepEveryN: 1,
    skipPunctuation: true,
    punctPauseMs: 180,
    sliceOrder: 'cycle',
    starterKey: 'vocalVowels'
  };
}

export function migrateVoiceProfile(raw: unknown): VoiceProfile {
  const base = defaultVoiceProfile();
  if (!raw || typeof raw !== 'object') return base;
  const rec = raw as Record<string, unknown>;
  const m = { ...base, ...rec, schemaVersion: 3 as const } as VoiceProfile;
  if ((rec.waveform as string) === 'square') m.waveform = 'pulse50' as WaveformType;
  if ((rec.scaleLock as string) === 'free') m.scaleLock = 'off';
  return m;
}

export function cloneVoice(v: VoiceProfile): VoiceProfile {
  return JSON.parse(JSON.stringify(v)) as VoiceProfile;
}

export function encodeVoiceShareCode(voice: VoiceProfile): string {
  const slim = cloneVoice(voice);
  delete slim.croppedSample;
  const bytes = new TextEncoder().encode(JSON.stringify(slim));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeVoiceShareCode(code: string): VoiceProfile {
  const binary = atob(code.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  return migrateVoiceProfile(JSON.parse(json));
}

export const BUILTIN_PRESETS: VoiceProfile[] = [
  migrateVoiceProfile({
    id: 'builtin-skeleton',
    name: 'Chill Skeleton',
    portrait: 'skeleton',
    waveform: 'pulse50',
    baseFreq: 145,
    jitterCents: 22,
    slideCents: -35,
    durationMs: 74,
    bitcrush: 14,
    cps: 22,
    sampleLine: '[happy]heya! [pause:260]welcome to [color:yellow]BleepForge[reset]. [shake]Try clicking Text cheatsheet![reset]'
  }),
  migrateVoiceProfile({
    id: 'builtin-hero',
    name: 'Excited Hero',
    portrait: 'knight',
    waveform: 'pulse25',
    baseFreq: 490,
    jitterCents: 35,
    slideCents: 140,
    durationMs: 56,
    bitcrush: 10,
    cps: 32,
    scaleLock: 'pentatonic',
    sampleLine: '[excited]Onward! [pause:220]No dungeon is too deep for a true hero!'
  }),
  migrateVoiceProfile({
    id: 'builtin-ghost',
    name: 'Spooky Ghost',
    portrait: 'ghost',
    waveform: 'sine',
    baseFreq: 330,
    noiseMix: 18,
    formant: 'oo',
    jitterCents: 45,
    slideCents: -160,
    durationMs: 112,
    retroFilterOn: true,
    filterCutoffHz: 1100,
    cps: 16,
    sampleLine: '[spooky][wave]ooooh... did you hear that echo in the hallway?[reset]'
  }),
  migrateVoiceProfile({
    id: 'builtin-robot',
    name: 'Tiny Robot',
    portrait: 'robot',
    waveform: 'pulse125',
    baseFreq: 390,
    noiseMix: 12,
    jitterCents: 90,
    slideCents: -70,
    durationMs: 48,
    bitcrush: 68,
    retroFilterOn: true,
    filterCutoffHz: 1550,
    pitchMode: 'hash',
    scaleLock: 'chromatic',
    cps: 30,
    sampleLine: '[robot]BEEP. [pause:240]Ready to export directly to Godot 4 and Unity.'
  }),
  migrateVoiceProfile({
    id: 'builtin-boss',
    name: 'Grumpy Boss',
    portrait: 'cat',
    waveform: 'sawtooth',
    baseFreq: 115,
    formant: 'oh',
    jitterCents: 18,
    slideCents: -60,
    durationMs: 84,
    bitcrush: 32,
    cps: 18,
    sampleLine: '[angry][shake]Hmph![reset] [pause:300]You dare interrupt my afternoon nap?'
  }),
  migrateVoiceProfile({
    id: 'builtin-mascot',
    name: 'Squeaky Mascot',
    portrait: 'slime',
    sourceType: 'hybrid',
    starterKey: 'vocalVowels',
    waveform: 'triangle',
    baseFreq: 580,
    detuneCents: 200,
    jitterCents: 40,
    slideCents: 110,
    durationMs: 60,
    bitcrush: 12,
    scaleLock: 'major',
    cps: 32,
    sampleLine: '[bounce]Boing! [pause:200]Try Steal Voice or drag the 2D Vibe Pad!'
  })
];
