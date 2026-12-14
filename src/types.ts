export type WorkspaceTier = 'easy' | 'creator' | 'lab';
export type SourceType = 'synth' | 'sample' | 'hybrid';
export type WaveformType = 'pulse50' | 'pulse25' | 'pulse125' | 'pulse75' | 'triangle' | 'sawtooth' | 'sine';
export type FormantType = 'off' | 'ah' | 'eh' | 'ee' | 'oh' | 'oo';
export type PitchMode = 'vowel' | 'jitter' | 'hash';
export type ScaleLock = 'off' | 'chromatic' | 'major' | 'minor' | 'pentatonic';
export type ExpressiveIntensity = 'subtle' | 'normal' | 'dramatic';
export type SliceOrder = 'cycle' | 'random' | 'single';
export type StarterPackKey = 'vocalVowels' | 'retroBlips' | 'kalimbaPlucks' | 'mechClicks';
export type BoxSkinKey = 'classic' | 'cozy' | 'neon' | 'gameboy';
export type CaptureBgMode = 'theme' | 'green' | 'transparent';
export type VideoAspect = '16:9' | '1:1';
export type VideoScope = 'line' | 'scene';
export type ProsodyKind = 'question' | 'exclaim' | 'period' | null;

export interface SliceRegion {
  start: number;
  end: number;
}

export interface DetectedPin extends SliceRegion {
  rms: number;
}

export interface CroppedSampleData {
  sampleRate: number;
  pcm: number[];
  slices: SliceRegion[];
}

export interface VoiceProfile {
  schemaVersion: 3;
  id: string;
  name: string;
  builtin: boolean;
  portrait: string;
  sourceType: SourceType;
  waveform: WaveformType;
  baseFreq: number;
  noiseMix: number;
  formant: FormantType;
  transientMix: number;
  detuneCents: number;
  jitterCents: number;
  slideCents: number;
  durationMs: number;
  bitcrush: number;
  retroFilterOn: boolean;
  filterCutoffHz: number;
  monophonicChoke: boolean;
  autoLoopSlice: boolean;
  pitchMode: PitchMode;
  scaleLock: ScaleLock;
  punctProsody: boolean;
  expressiveAudioSync: boolean;
  expressiveIntensity: ExpressiveIntensity;
  cps: number;
  bleepEveryN: number;
  skipPunctuation: boolean;
  punctPauseMs: number;
  sliceOrder: SliceOrder;
  starterKey: StarterPackKey;
  sampleLine?: string;
  croppedSample?: CroppedSampleData;
}

export interface MotionFlags {
  shake: boolean;
  wave: boolean;
  bounce: boolean;
  tornado: boolean;
}

export interface ParsedToken {
  ch: string;
  mood: string | null;
  motion: MotionFlags;
  color: string | null;
  rainbow: boolean;
  cps: number;
  pitchOffset: number;
  pauseBeforeMs: number;
  prosody: ProsodyKind;
}

export interface MoodAudioDelta {
  // Pitch & glide
  pitchDelta: number;
  slideDelta: number;
  slideOverride: number | null;
  lockZeroJitter: boolean;
  bypassScaleLock: boolean;

  // Gain & envelope
  gainMult: number;
  durationMult: number;
  attackMs: number;
  releaseFrac: number;
  toneMixMult: number;

  // 8-bit synthesis & grit
  waveformOverride: WaveformType | null;
  noiseBoost: number;
  noiseFilterHz: number | null;
  bitcrushBoost: number;
  driveAmount: number;
  ringModHz: number;

  // Per-note filter
  filterType: BiquadFilterType | null;
  filterFreqHz: number | null;
  filterQ: number;
  filterGainDb: number;

  // Within-note LFOs
  vibratoHz: number;
  vibratoCents: number;
  tremoloHz: number;
  tremoloDepth: number;

  // Iconic 8-bit micro-articulations
  steppedArpCents: number[] | null;
  subEchoMs: number;
  subEchoGain: number;
  subEchoCents: number;

  // Cadence & rhythm
  cpsMult: number;
  stepJitterFrac: number;
  stepSwingMult: number;
  stutterChance: number;
  skipChance: number;
}

export interface SceneLine {
  id: string;
  speaker: string;
  voiceId: string;
  portrait: string;
  delayMs: number;
  text: string;
}

export interface SavedScene {
  id: string;
  name: string;
  lines: SceneLine[];
}

export interface CustomPortraitRecord {
  id: string;
  name: string;
  idleDataUrl: string;
  talkDataUrl: string | null;
}

export interface HydratedPortrait {
  idleImg: HTMLImageElement | null;
  talkImg: HTMLImageElement | null;
  idlePix: HTMLCanvasElement | null;
  talkPix: HTMLCanvasElement | null;
}

export interface PlaybackEvent {
  charIndex: number;
  time: number;
  bleeped: boolean;
  sliceIdx: number;
  durationMult: number;
}

export interface CoachValidationResult {
  ok: boolean;
  msg: string;
}

export interface CoachLesson {
  title: string;
  prompt: string;
  hint: string;
  starter: string;
  example: string;
  validate: (raw: string) => CoachValidationResult;
}

export interface TourStep {
  el: string;
  title: string;
  body: string;
  action: string | null;
}

export interface TipEntry {
  title: string;
  body: string;
  example: string;
}

export interface TagInfo {
  tag: string;
  desc: string;
  demo: string;
}

export interface TagCategory {
  name: string;
  tags: TagInfo[];
}

export interface BoxSkin {
  bg: string;
  boxBg: string;
  border: string;
  text: string;
  nameBg: string;
}

export interface BuiltinPortrait {
  name: string;
  closed: string[];
  open: string[];
}

export interface ZipEntryInput {
  name: string;
  data: string | Uint8Array | ArrayBuffer;
}
