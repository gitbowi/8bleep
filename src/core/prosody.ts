import { NOTE_NAMES, SCALES, VOWEL_OFFSETS } from '../data/constants';
import type {
  ExpressiveIntensity,
  MoodAudioDelta,
  MotionFlags,
  ParsedToken,
  ScaleLock,
  VoiceProfile
} from '../types';

export function createNeutralMoodDelta(): MoodAudioDelta {
  return {
    pitchDelta: 0,
    slideDelta: 0,
    slideOverride: null,
    lockZeroJitter: false,
    bypassScaleLock: false,

    gainMult: 1,
    durationMult: 1,
    attackMs: 4,
    releaseFrac: 0.22,
    toneMixMult: 1,

    waveformOverride: null,
    noiseBoost: 0,
    noiseFilterHz: null,
    bitcrushBoost: 0,
    driveAmount: 0,
    ringModHz: 0,

    filterType: null,
    filterFreqHz: null,
    filterQ: 1,
    filterGainDb: 0,

    vibratoHz: 0,
    vibratoCents: 0,
    tremoloHz: 0,
    tremoloDepth: 0,

    steppedArpCents: null,
    subEchoMs: 0,
    subEchoGain: 0,
    subEchoCents: 0,

    cpsMult: 1,
    stepJitterFrac: 0,
    stepSwingMult: 1,
    stutterChance: 0,
    skipChance: 0
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function intensityFactor(intensityStr: ExpressiveIntensity): number {
  return intensityStr === 'subtle' ? 0.5 : intensityStr === 'dramatic' ? 1.4 : 1.0;
}

function scaleMult(mult: number, k: number, lo: number, hi: number): number {
  return clamp(1 + (mult - 1) * k, lo, hi);
}

function scaleUnit(val: number, k: number, maxVal = 1): number {
  return clamp(val * k, 0, maxVal);
}

function scaleFilterFreq(type: BiquadFilterType, freq: number, k: number): number {
  if (type === 'lowpass') return Math.round(freq * (k < 1 ? 1.35 : k > 1 ? 0.78 : 1.0));
  if (type === 'highpass') return Math.round(freq * (k < 1 ? 0.72 : k > 1 ? 1.28 : 1.0));
  return freq;
}

export function quantizeCents(cents: number, scaleKey: ScaleLock): number {
  const scale = SCALES[scaleKey];
  if (!scale) return cents;
  const semi = Math.round(cents / 100);
  const oct = Math.floor(semi / 12);
  const deg = ((semi % 12) + 12) % 12;
  let best = scale[0];
  let minD = 99;
  for (const s of scale) {
    const d = Math.abs(s - deg);
    if (d < minD) {
      minD = d;
      best = s;
    }
  }
  return (oct * 12 + best) * 100;
}

export function getMoodAudioDelta(
  mood: string | null,
  motion: Partial<MotionFlags>,
  bleepIdx: number,
  intensityStr: ExpressiveIntensity,
  synced: boolean,
  rng: () => number = Math.random,
  _baseWaveform?: VoiceProfile['waveform']
): MoodAudioDelta {
  const out = createNeutralMoodDelta();
  if (!synced) return out;

  const k = intensityFactor(intensityStr);
  const b = Math.max(0, bleepIdx);

  const setFilter = (type: BiquadFilterType, freq: number, q: number, gainDb = 0) => {
    out.filterType = type;
    out.filterFreqHz = scaleFilterFreq(type, freq, k);
    out.filterQ = type === 'bandpass' ? q * (0.65 + 0.35 * k) : q;
    out.filterGainDb = gainDb * k;
  };

  switch (mood) {
    case 'happy': {
      out.pitchDelta += (90 + (b % 2) * 40) * k;
      out.slideDelta += 120 * k;
      out.gainMult = scaleMult(1.08, k, 0.3, 1.6);
      out.durationMult = scaleMult(0.9, k, 0.6, 1.8);
      out.attackMs = 3;
      out.releaseFrac = 0.4;
      setFilter('peaking', 2400, 1.0, 3.0);
      out.cpsMult = scaleMult(1.1, k, 0.6, 1.5);
      break;
    }
    case 'excited': {
      const pattern = [0, 100, 200, 100];
      out.pitchDelta += (140 + pattern[b % 4]) * k;
      out.slideDelta += 160 * k;
      out.gainMult = scaleMult(1.18, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.0, k, 0.6, 1.8);
      out.attackMs = 2;
      out.releaseFrac = 0.35;
      if (b % 2 === 0) out.steppedArpCents = [0, 400, 700].map((c) => Math.round(c * k));
      out.cpsMult = scaleMult(1.25, k, 0.6, 1.5);
      break;
    }
    case 'silly': {
      out.pitchDelta += (b % 2 === 0 ? 220 : -160) * k;
      out.slideDelta += (b % 2 === 0 ? -200 : 260) * k;
      out.gainMult = scaleMult(1.05, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.05, k, 0.6, 1.8);
      out.attackMs = 2;
      out.releaseFrac = 0.5;
      if (b % 3 === 0) out.steppedArpCents = [0, Math.round(500 * k)];
      out.cpsMult = scaleMult(1.05, k, 0.6, 1.5);
      out.stepSwingMult = scaleMult(b % 2 === 0 ? 0.88 : 1.12, k, 0.72, 1.35);
      out.stepJitterFrac = scaleUnit(0.08, k, 0.35);
      break;
    }
    case 'proud': {
      const fanfare = [120, -40, -40, 30];
      out.pitchDelta += fanfare[b % 4] * k;
      out.slideOverride = b % 4 === 0 ? Math.round(40 * k) : 0;
      out.gainMult = scaleMult(b % 4 === 0 ? 1.25 : 1.1, k, 0.3, 1.6);
      out.durationMult = scaleMult(b % 4 === 0 ? 1.3 : 1.08, k, 0.6, 1.8);
      out.attackMs = 2;
      out.releaseFrac = 0.2;
      setFilter('peaking', 820, 1.2, 4.0);
      if (b % 4 === 0) {
        out.vibratoHz = 6.0;
        out.vibratoCents = 18 * k;
      }
      out.cpsMult = scaleMult(0.92, k, 0.6, 1.5);
      break;
    }
    case 'sad': {
      out.pitchDelta += (-120 + (b % 4 === 3 ? -80 : 0)) * k;
      out.slideDelta += -160 * k;
      out.gainMult = scaleMult(0.75, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.3, k, 0.6, 1.8);
      out.attackMs = 10;
      out.releaseFrac = 0.45;
      setFilter('lowpass', 1400, 0.7);
      out.vibratoHz = 5.0;
      out.vibratoCents = 22 * k;
      out.cpsMult = scaleMult(0.8, k, 0.6, 1.5);
      break;
    }
    case 'tired': {
      out.pitchDelta += (-220 - Math.min(100, (b % 8) * 14)) * k;
      out.slideDelta += -220 * k;
      out.gainMult = scaleMult(0.62, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.5, k, 0.6, 1.8);
      out.attackMs = 18;
      out.releaseFrac = 0.5;
      setFilter('lowpass', 900, 0.7);
      out.noiseBoost += 10 * k;
      out.noiseFilterHz = 1100;
      out.cpsMult = scaleMult(0.7, k, 0.6, 1.5);
      out.stepJitterFrac = scaleUnit(0.12, k, 0.35);
      break;
    }
    case 'whisper': {
      out.pitchDelta += 60 * k;
      out.slideDelta += -20 * k;
      out.gainMult = scaleMult(0.42, k, 0.3, 1.6);
      out.toneMixMult = scaleMult(0.45, k, 0.25, 1.0);
      out.durationMult = scaleMult(0.9, k, 0.6, 1.8);
      out.attackMs = 8;
      out.releaseFrac = 0.45;
      setFilter('highpass', 900, 0.7);
      out.noiseBoost += 40 * k;
      out.noiseFilterHz = 2600;
      out.cpsMult = scaleMult(1.05, k, 0.6, 1.5);
      break;
    }
    case 'nervous': {
      out.pitchDelta += (60 + (rng() * 2 - 1) * 70) * k;
      out.slideDelta += 60 * k;
      out.gainMult = scaleMult(0.88, k, 0.3, 1.6);
      out.durationMult = scaleMult(0.8, k, 0.6, 1.8);
      out.attackMs = 3;
      out.releaseFrac = 0.3;
      setFilter('highpass', 400, 0.8);
      out.vibratoHz = 12;
      out.vibratoCents = 28 * k;
      out.tremoloHz = 10;
      out.tremoloDepth = scaleUnit(0.22, k, 0.5);
      out.cpsMult = scaleMult(1.0, k, 0.6, 1.5);
      out.stepJitterFrac = scaleUnit(0.3, k, 0.35);
      out.stutterChance = scaleUnit(0.12, k, 0.2);
      break;
    }
    case 'angry': {
      out.pitchDelta += (-130 + (b % 2 === 0 ? -30 : 20)) * k;
      out.slideDelta += -100 * k;
      out.gainMult = scaleMult(1.3, k, 0.3, 1.6);
      out.durationMult = scaleMult(0.85, k, 0.6, 1.8);
      out.attackMs = 1.5;
      out.releaseFrac = 0.15;
      setFilter('peaking', 1000, 1.4, 5.0);
      out.driveAmount = scaleUnit(0.45, k, 0.7);
      out.bitcrushBoost += 18 * k;
      out.ringModHz = 0;
      out.noiseBoost += 10 * k;
      out.noiseFilterHz = 1400;
      out.cpsMult = scaleMult(1.08, k, 0.6, 1.5);
      break;
    }
    case 'shout': {
      out.pitchDelta += 170 * k;
      out.slideDelta += 60 * k;
      out.gainMult = scaleMult(1.45, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.15, k, 0.6, 1.8);
      out.attackMs = 1.5;
      out.releaseFrac = 0.15;
      setFilter('peaking', 2200, 1.2, 5.0);
      out.driveAmount = scaleUnit(0.35, k, 0.7);
      out.vibratoHz = 9;
      out.vibratoCents = 20 * k;
      out.cpsMult = scaleMult(0.95, k, 0.6, 1.5);
      break;
    }
    case 'panic': {
      out.pitchDelta += (120 + ((b * 60) % 300) + (rng() * 2 - 1) * 50) * k;
      out.slideDelta += 140 * k;
      out.gainMult = scaleMult(1.2, k, 0.3, 1.6);
      out.durationMult = scaleMult(0.7, k, 0.6, 1.8);
      out.attackMs = 1.5;
      out.releaseFrac = 0.25;
      setFilter('highpass', 500, 1.0);
      out.vibratoHz = 17;
      out.vibratoCents = 34 * k;
      out.cpsMult = scaleMult(1.35, k, 0.6, 1.5);
      out.stepJitterFrac = scaleUnit(0.2, k, 0.35);
      break;
    }
    case 'sarcastic': {
      const scoops = [100, 30, -90, 140, -50];
      out.pitchDelta += scoops[b % 5] * k;
      out.slideDelta += (b % 2 === 0 ? -200 : 150) * k;
      out.gainMult = scaleMult(0.95, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.3, k, 0.6, 1.8);
      out.attackMs = 8;
      out.releaseFrac = 0.25;
      setFilter('peaking', 1350, 2.5, 6.0);
      out.cpsMult = scaleMult(0.85, k, 0.6, 1.5);
      break;
    }
    case 'spooky': {
      out.pitchDelta += (-60 + Math.sin(b * 0.6) * 120) * k;
      out.slideDelta += -100 * k;
      out.gainMult = scaleMult(0.85, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.45, k, 0.6, 1.8);
      out.attackMs = 16;
      out.releaseFrac = 0.45;
      setFilter('bandpass', 900, 1.8);
      out.noiseBoost += 15 * k;
      out.noiseFilterHz = 1800;
      out.vibratoHz = 5.5;
      out.vibratoCents = 70 * k;
      out.tremoloHz = 5.0;
      out.tremoloDepth = scaleUnit(0.3, k, 0.5);
      out.subEchoMs = 90;
      out.subEchoGain = scaleUnit(0.35, k, 0.55);
      out.subEchoCents = Math.round(-20 * k);
      out.cpsMult = scaleMult(0.75, k, 0.6, 1.5);
      break;
    }
    case 'robot': {
      out.pitchDelta = 0;
      out.slideOverride = 0;
      out.lockZeroJitter = true;
      out.gainMult = scaleMult(1.0, k, 0.3, 1.6);
      out.durationMult = scaleMult(0.8, k, 0.6, 1.8);
      out.attackMs = 1;
      out.releaseFrac = 0.08;
      setFilter('bandpass', 1500, 1.6);
      out.ringModHz = 90;
      out.bitcrushBoost += 25 * k;
      out.cpsMult = scaleMult(0.95, k, 0.6, 1.5);
      break;
    }
    case 'glitch': {
      const spike = rng() > 0.55 ? (rng() > 0.5 ? 1 : -1) * (400 + rng() * 500) : 0;
      out.pitchDelta += spike * k;
      out.slideOverride = 0;
      out.bypassScaleLock = true;
      out.gainMult = scaleMult(1.1, k, 0.3, 1.6);
      out.durationMult = scaleMult(rng() > 0.5 ? 0.6 : 1.15, k, 0.6, 1.8);
      out.attackMs = 1;
      out.releaseFrac = 0.06;
      out.ringModHz = rng() > 0.5 ? Math.round(300 + rng() * 500) : 0;
      out.driveAmount = scaleUnit(0.5, k, 0.7);
      out.bitcrushBoost += 45 * k;
      out.noiseBoost += (rng() > 0.6 ? 25 : 0) * k;
      if (rng() > 0.6) {
        const dir = rng() > 0.5 ? 1 : -1;
        out.steppedArpCents = [0, Math.round(dir * 700 * k)];
      }
      out.cpsMult = scaleMult(1.1, k, 0.6, 1.5);
      out.stepJitterFrac = scaleUnit(0.3, k, 0.35);
      out.stutterChance = scaleUnit(0.12, k, 0.2);
      out.skipChance = scaleUnit(0.06, k, 0.1);
      break;
    }
    case 'dizzy': {
      out.pitchDelta += Math.sin(b * 0.85) * 200 * k;
      out.slideDelta += Math.cos(b * 0.85) * 160 * k;
      out.gainMult = scaleMult(0.95, k, 0.3, 1.6);
      out.durationMult = scaleMult(1.25, k, 0.6, 1.8);
      out.attackMs = 10;
      out.releaseFrac = 0.35;
      setFilter('lowpass', 1800, 1.0);
      out.vibratoHz = 7.0;
      out.vibratoCents = 110 * k;
      out.tremoloHz = 5.5;
      out.tremoloDepth = scaleUnit(0.25, k, 0.5);
      out.cpsMult = scaleMult(0.9, k, 0.6, 1.5);
      out.stepSwingMult = scaleMult(1 + Math.sin(b * 0.7) * 0.2, k, 0.7, 1.4);
      break;
    }
  }

  // Composable Motion Tags (additive on top of moods or standalone)
  if (motion.shake) {
    out.pitchDelta += (rng() * 2 - 1) * 65 * k;
    out.vibratoHz = Math.max(out.vibratoHz, 20);
    out.vibratoCents += 35 * k;
    out.tremoloHz = Math.max(out.tremoloHz, 16);
    out.tremoloDepth = Math.max(out.tremoloDepth, scaleUnit(0.24, k, 0.5));
    out.driveAmount = clamp(out.driveAmount + 0.1 * k, 0, 0.7);
    out.bitcrushBoost += 8 * k;
    out.gainMult = clamp(out.gainMult * scaleMult(1.06, k, 0.9, 1.25), 0.3, 1.6);
  }
  if (motion.wave) {
    out.pitchDelta += Math.sin(b * 0.65) * 120 * k;
    out.slideDelta += Math.cos(b * 0.65) * 90 * k;
    out.vibratoHz = Math.max(out.vibratoHz, 6);
    out.vibratoCents += 35 * k;
    out.durationMult = clamp(out.durationMult * scaleMult(1.15, k, 0.8, 1.4), 0.6, 1.8);
    out.attackMs = Math.max(out.attackMs, 8);
    out.cpsMult = clamp(out.cpsMult * scaleMult(0.95, k, 0.75, 1.1), 0.6, 1.5);
  }
  if (motion.bounce) {
    out.pitchDelta += (b % 2 === 0 ? 100 : -20) * k;
    out.slideDelta += 200 * k;
    if (!out.steppedArpCents && b % 2 === 0) {
      out.steppedArpCents = [0, Math.round(500 * k)];
    }
    out.durationMult = clamp(out.durationMult * scaleMult(0.85, k, 0.65, 1.0), 0.6, 1.8);
    out.releaseFrac = Math.max(out.releaseFrac, 0.55);
    out.cpsMult = clamp(out.cpsMult * scaleMult(1.06, k, 0.9, 1.25), 0.6, 1.5);
    out.stepSwingMult = clamp(out.stepSwingMult * scaleMult(b % 2 === 0 ? 0.9 : 1.1, k, 0.75, 1.3), 0.65, 1.45);
  }
  if (motion.tornado) {
    out.pitchDelta += Math.sin(b * 1.25) * 170 * k;
    out.slideDelta += Math.cos(b * 1.25) * 140 * k;
    out.vibratoHz = Math.max(out.vibratoHz, 11);
    out.vibratoCents += 70 * k;
    out.tremoloHz = Math.max(out.tremoloHz, 10);
    out.tremoloDepth = Math.max(out.tremoloDepth, scaleUnit(0.35, k, 0.5));
    out.noiseBoost += 18 * k;
    if (!out.noiseFilterHz) out.noiseFilterHz = 1600;
    out.cpsMult = clamp(out.cpsMult * scaleMult(1.12, k, 0.95, 1.35), 0.6, 1.5);
  }

  // Final musical caps for stacked combinations
  out.vibratoCents = clamp(out.vibratoCents, 0, 140);
  out.tremoloDepth = clamp(out.tremoloDepth, 0, 0.5);
  out.noiseBoost = clamp(out.noiseBoost, 0, 60);
  out.bitcrushBoost = clamp(out.bitcrushBoost, 0, 60);
  out.driveAmount = clamp(out.driveAmount, 0, 0.7);
  out.gainMult = clamp(out.gainMult, 0.3, 1.6);
  out.durationMult = clamp(out.durationMult, 0.6, 1.8);
  out.cpsMult = clamp(out.cpsMult, 0.6, 1.5);
  out.stepJitterFrac = clamp(out.stepJitterFrac, 0, 0.35);
  out.stutterChance = clamp(out.stutterChance, 0, 0.2);
  out.skipChance = clamp(out.skipChance, 0, 0.1);

  return out;
}

export function computeCharPitchCents(
  ch: string,
  token: Pick<ParsedToken, 'mood' | 'motion' | 'pitchOffset' | 'prosody'>,
  bleepIdx: number,
  voice: VoiceProfile,
  rng: () => number = Math.random
): { cents: number; moodDelta: MoodAudioDelta } {
  const lower = ch.toLowerCase();
  let cents = voice.detuneCents + (token.pitchOffset || 0);

  const moodDelta = getMoodAudioDelta(
    token.mood,
    token.motion,
    bleepIdx,
    voice.expressiveIntensity,
    voice.expressiveAudioSync,
    rng,
    voice.waveform
  );

  if (!moodDelta.lockZeroJitter) {
    if (voice.pitchMode === 'vowel') {
      if (VOWEL_OFFSETS[lower] !== undefined) cents += VOWEL_OFFSETS[lower];
      if (voice.jitterCents > 0) cents += (rng() * 2 - 1) * voice.jitterCents * 0.6;
    } else if (voice.pitchMode === 'hash') {
      const code = ch.charCodeAt(0);
      const h = ((code * 2654435761) >>> 0) % 1000;
      const span = Math.max(80, voice.jitterCents * 2);
      cents += ((h / 1000) * 2 - 1) * span;
    } else if (voice.jitterCents > 0) {
      cents += (rng() * 2 - 1) * voice.jitterCents;
    }

    if (voice.punctProsody) {
      if (token.prosody === 'question') cents += 140;
      else if (token.prosody === 'period') cents -= 95;
      else if (token.prosody === 'exclaim') cents += 70;
      if (ch >= 'A' && ch <= 'Z' && ch !== lower) cents += 35;
    }
  }

  cents += moodDelta.pitchDelta;

  if (voice.scaleLock && voice.scaleLock !== 'off' && !moodDelta.bypassScaleLock && !moodDelta.lockZeroJitter) {
    cents = quantizeCents(cents, voice.scaleLock);
  }

  return { cents, moodDelta };
}

export function computeTokenStepSec(
  tok: Pick<ParsedToken, 'ch' | 'cps'>,
  voice: Pick<VoiceProfile, 'cps' | 'punctPauseMs'>,
  moodDelta: Pick<MoodAudioDelta, 'cpsMult' | 'stepSwingMult' | 'stepJitterFrac' | 'stutterChance'>,
  rng: () => number = Math.random
): number {
  const effectiveCps = Math.max(4, (tok.cps || voice.cps || 24) * (moodDelta.cpsMult || 1));
  let stepSec = 1 / effectiveCps;
  stepSec *= moodDelta.stepSwingMult || 1;
  if (moodDelta.stepJitterFrac > 0) {
    stepSec *= Math.max(0.35, 1 + (rng() * 2 - 1) * moodDelta.stepJitterFrac);
  }
  if (moodDelta.stutterChance > 0 && rng() < moodDelta.stutterChance) {
    stepSec += 0.07 + rng() * 0.065;
  }
  if (voice.punctPauseMs > 0 && /[.,!?]/.test(tok.ch)) {
    stepSec += (tok.ch === ',' ? voice.punctPauseMs * 0.55 : voice.punctPauseMs) / 1000;
  }
  return stepSec;
}

export function freqToNoteName(hz: number): string {
  const midi = Math.round(69 + 12 * Math.log2(Math.max(20, hz) / 440));
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}
