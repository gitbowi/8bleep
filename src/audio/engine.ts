import { FORMANTS } from '../data/constants';
import { parseDialogueScript } from '../core/parser';
import { computeCharPitchCents, computeTokenStepSec, createNeutralMoodDelta, getMoodAudioDelta } from '../core/prosody';
import { encodeWav } from '../core/wav';
import { makeBitcrushCurve, makeDriveCurve } from './curves';
import type {
  CroppedSampleData,
  DetectedPin,
  MoodAudioDelta,
  SceneLine,
  SliceRegion,
  StarterPackKey,
  VoiceProfile
} from '../types';
import { allVoices, state } from '../ui/state';

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let compressor: DynamicsCompressorNode | null = null;
let analyser: AnalyserNode | null = null;
let mediaStreamDest: MediaStreamAudioDestinationNode | null = null;
let activeVoiceNode: GainNode | null = null;

const periodicWaveCache = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>();
const lfsrBufferCache = new WeakMap<BaseAudioContext, AudioBuffer>();

let onScopeWake: (() => void) | null = null;

export function registerScopeWakeCallback(cb: () => void): void {
  onScopeWake = cb;
}

export function getAudioContext(): AudioContext | null {
  return audioCtx;
}

export function getMasterGain(): GainNode | null {
  return masterGain;
}

export function getAnalyser(): AnalyserNode | null {
  return analyser;
}

export function getMediaStreamDest(): MediaStreamAudioDestinationNode | null {
  return mediaStreamDest;
}

export function ensureAudioContext(): AudioContext {
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = state.masterVolume;

    // Safety peak limiter (-3 dB threshold) preserving natural whisper -> shout dynamics
    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -3.0;
    compressor.knee.value = 4.0;
    compressor.ratio.value = 12.0;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.08;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.7;

    masterGain.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(audioCtx.destination);

    if (typeof audioCtx.createMediaStreamDestination === 'function') {
      mediaStreamDest = audioCtx.createMediaStreamDestination();
      compressor.connect(mediaStreamDest);
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function getPulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  let map = periodicWaveCache.get(ctx);
  if (!map) {
    map = new Map<number, PeriodicWave>();
    periodicWaveCache.set(ctx, map);
  }
  const cached = map.get(duty);
  if (cached) return cached;

  const real = new Float32Array(33);
  const imag = new Float32Array(33);
  for (let n = 1; n <= 32; n++) {
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
  }
  const w = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  map.set(duty, w);
  return w;
}

function getLfsrNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = lfsrBufferCache.get(ctx);
  if (cached) return cached;

  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 0.5);
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let lfsr = 0x7fff;
  const step = Math.max(1, Math.floor(sr / 11025));
  let cur = 0;
  for (let i = 0; i < len; i++) {
    if (i % step === 0) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
      cur = lfsr & 1 ? 0.8 : -0.8;
    }
    data[i] = cur;
  }
  lfsrBufferCache.set(ctx, buf);
  return buf;
}

export interface ScheduleBleepOptions {
  isLive?: boolean;
  isEcho?: boolean;
  cents?: number;
  moodDelta?: Partial<MoodAudioDelta>;
  sliceIdx?: number;
  sampleBuffer?: AudioBuffer | null;
  slices?: SliceRegion[];
}

export function scheduleBleepOnContext(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  voice: VoiceProfile,
  opts: ScheduleBleepOptions = {}
): void {
  const md: MoodAudioDelta = { ...createNeutralMoodDelta(), ...(opts.moodDelta || {}) };
  const durSec = Math.max(0.018, ((voice.durationMs || 70) / 1000) * (md.durationMult || 1));
  const cents = opts.cents !== undefined ? opts.cents : voice.detuneCents;
  const slideCents =
    md.slideOverride !== null ? md.slideOverride : (voice.slideCents || 0) + (md.slideDelta || 0);
  const sliceIdx = opts.sliceIdx !== undefined ? opts.sliceIdx : 0;

  if (opts.isLive && !opts.isEcho && voice.monophonicChoke && activeVoiceNode) {
    try {
      const g = activeVoiceNode.gain;
      g.cancelScheduledValues(when);
      g.setValueAtTime(Math.max(0.0001, g.value), when);
      g.linearRampToValueAtTime(0.0001, when + 0.004);
    } catch {
      // Ignore already-stopped nodes
    }
  }

  // Pre-envelope full-scale source bus so drive & bitcrush never stair-step or gate the envelope
  const srcBus = ctx.createGain();
  srcBus.gain.value = 1.0;

  let preTail: AudioNode = srcBus;

  // 1. Soft overdrive (pre-envelope on full-scale source)
  if (md.driveAmount > 0.02) {
    const drv = ctx.createWaveShaper();
    drv.curve = makeDriveCurve(md.driveAmount);
    drv.oversample = '2x';
    preTail.connect(drv);
    preTail = drv;
  }

  // 2. Bitcrusher (pre-envelope on full-scale source)
  const totalCrush = Math.min(100, (voice.bitcrush || 0) + (md.bitcrushBoost || 0));
  if (totalCrush > 2) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeBitcrushCurve(totalCrush);
    shaper.oversample = 'none';
    preTail.connect(shaper);
    preTail = shaper;
  }

  // 3. Smooth shaped envelope
  const envGain = ctx.createGain();
  const peakGain = Math.min(0.85, Math.max(0.05, 0.5 * (md.gainMult || 1)));
  const attSec = Math.min(durSec * 0.45, Math.max(0.001, (md.attackMs ?? 4) / 1000));
  const relSec = Math.max(0.008, durSec * (md.releaseFrac ?? 0.22));
  const holdEnd = Math.max(when + attSec + 0.002, when + durSec - relSec);

  envGain.gain.setValueAtTime(0.0001, when);
  envGain.gain.linearRampToValueAtTime(peakGain, when + attSec);
  envGain.gain.setValueAtTime(peakGain, holdEnd);
  envGain.gain.linearRampToValueAtTime(0.0001, when + durSec);

  preTail.connect(envGain);
  let tail: AudioNode = envGain;

  // 4. Optional 2-band vowel formant
  const formFreqs = FORMANTS[voice.formant];
  if (formFreqs) {
    const f1 = ctx.createBiquadFilter();
    f1.type = 'peaking';
    f1.frequency.setValueAtTime(formFreqs[0], when);
    f1.Q.setValueAtTime(5.5, when);
    f1.gain.setValueAtTime(10, when);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'peaking';
    f2.frequency.setValueAtTime(formFreqs[1], when);
    f2.Q.setValueAtTime(6.0, when);
    f2.gain.setValueAtTime(8, when);

    tail.connect(f1);
    f1.connect(f2);
    tail = f2;
  }

  // 5. Per-note expression filter (works across Synth, Sample, and Hybrid)
  if (md.filterType && md.filterFreqHz) {
    const moodFilt = ctx.createBiquadFilter();
    moodFilt.type = md.filterType;
    moodFilt.frequency.setValueAtTime(Math.max(80, Math.min(12000, md.filterFreqHz)), when);
    moodFilt.Q.setValueAtTime(md.filterQ || 1, when);
    if (md.filterType === 'peaking' || md.filterType === 'lowshelf' || md.filterType === 'highshelf') {
      moodFilt.gain.setValueAtTime(md.filterGainDb || 0, when);
    }
    tail.connect(moodFilt);
    tail = moodFilt;
  }

  // 6. Ring modulator (robot metallic / glitch aliasing)
  if (md.ringModHz > 0) {
    const sum = ctx.createGain();
    const wet = md.ringModHz >= 200 ? 0.5 : 0.3;
    const dryG = ctx.createGain();
    dryG.gain.value = 1 - wet;
    const wetG = ctx.createGain();
    wetG.gain.value = wet;

    const rmNode = ctx.createGain();
    rmNode.gain.setValueAtTime(0, when);
    const carrier = ctx.createOscillator();
    carrier.type = md.ringModHz < 80 ? 'sine' : 'square';
    carrier.frequency.setValueAtTime(md.ringModHz, when);
    carrier.connect(rmNode.gain);
    carrier.start(when);
    carrier.stop(when + durSec + 0.02);

    tail.connect(dryG);
    dryG.connect(sum);
    tail.connect(rmNode);
    rmNode.connect(wetG);
    wetG.connect(sum);
    tail = sum;
  }

  // 7. Optional voice retro speaker bandpass
  if (voice.retroFilterOn) {
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(voice.filterCutoffHz || 1800, when);
    filt.Q.setValueAtTime(1.4, when);
    tail.connect(filt);
    tail = filt;
  }

  // 8. Within-note tremolo LFO
  if (md.tremoloHz > 0 && md.tremoloDepth > 0.02) {
    const depth = Math.min(0.5, md.tremoloDepth);
    const tremGain = ctx.createGain();
    tremGain.gain.setValueAtTime(1 - depth / 2, when);
    const tremOsc = ctx.createOscillator();
    tremOsc.type = 'sine';
    tremOsc.frequency.setValueAtTime(md.tremoloHz, when);
    const tremDepthGain = ctx.createGain();
    tremDepthGain.gain.setValueAtTime(depth / 2, when);
    tremOsc.connect(tremDepthGain);
    tremDepthGain.connect(tremGain.gain);
    tremOsc.start(when);
    tremOsc.stop(when + durSec + 0.02);
    tail.connect(tremGain);
    tail = tremGain;
  }

  tail.connect(dest);

  // Within-note vibrato LFO (shared across synth & sample sources)
  let vibGainNode: GainNode | null = null;
  if (md.vibratoHz > 0 && md.vibratoCents > 1) {
    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(md.vibratoHz, when);
    vibGainNode = ctx.createGain();
    vibGainNode.gain.setValueAtTime(Math.min(140, md.vibratoCents), when);
    vibOsc.connect(vibGainNode);
    vibOsc.start(when);
    vibOsc.stop(when + durSec + 0.02);
  }

  const maxArpSteps = Math.floor(durSec / 0.022);
  const activeArp =
    md.steppedArpCents && maxArpSteps >= 2 ? md.steppedArpCents.slice(0, maxArpSteps) : null;

  const toneScale = Math.max(0.12, Math.min(1, md.toneMixMult ?? 1));

  // Synth Source
  if (voice.sourceType === 'synth' || voice.sourceType === 'hybrid') {
    const osc = ctx.createOscillator();
    const baseFreq = Math.max(40, voice.baseFreq || 220);
    const activeWave = md.waveformOverride || voice.waveform || 'pulse50';

    if (activeWave === 'pulse125') osc.setPeriodicWave(getPulseWave(ctx, 0.125));
    else if (activeWave === 'pulse25') osc.setPeriodicWave(getPulseWave(ctx, 0.25));
    else if (activeWave === 'pulse50') osc.setPeriodicWave(getPulseWave(ctx, 0.5));
    else if (activeWave === 'pulse75') osc.setPeriodicWave(getPulseWave(ctx, 0.75));
    else osc.type = activeWave;

    const clampFreq = (f: number) => Math.max(35, Math.min(6000, f));
    if (activeArp) {
      const step = durSec / activeArp.length;
      activeArp.forEach((arpC, i) => {
        const f = clampFreq(baseFreq * Math.pow(2, (cents + arpC) / 1200));
        osc.frequency.setValueAtTime(f, when + i * step);
      });
    } else {
      const startFreq = clampFreq(baseFreq * Math.pow(2, cents / 1200));
      const endFreq = clampFreq(baseFreq * Math.pow(2, (cents + slideCents) / 1200));
      osc.frequency.setValueAtTime(startFreq, when);
      if (Math.abs(slideCents) > 1) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, when + durSec);
      }
    }

    if (vibGainNode) vibGainNode.connect(osc.detune);

    const synthGain = ctx.createGain();
    const hybridMult = voice.sourceType === 'hybrid' ? 1 - ((voice.transientMix || 50) / 100) * 0.45 : 1.0;
    synthGain.gain.value = hybridMult * toneScale;

    osc.connect(synthGain);
    synthGain.connect(srcBus);
    osc.start(when);
    osc.stop(when + durSec + 0.015);
  }

  // Sample Source
  const buf = opts.sampleBuffer !== undefined ? opts.sampleBuffer : state.sampleBuffer;
  if ((voice.sourceType === 'sample' || voice.sourceType === 'hybrid') && buf) {
    const pool = opts.slices || state.slices;
    const slice = pool[sliceIdx] || { start: 0, end: Math.min(0.08, buf.duration) };
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const clampRate = (r: number) => Math.max(0.2, Math.min(5.0, r));
    const startRate = clampRate(Math.pow(2, cents / 1200));

    if (activeArp) {
      const step = durSec / activeArp.length;
      activeArp.forEach((arpC, i) => {
        src.playbackRate.setValueAtTime(clampRate(Math.pow(2, (cents + arpC) / 1200)), when + i * step);
      });
    } else {
      const endRate = clampRate(Math.pow(2, (cents + slideCents) / 1200));
      src.playbackRate.setValueAtTime(startRate, when);
      if (Math.abs(slideCents) > 1) {
        src.playbackRate.exponentialRampToValueAtTime(endRate, when + durSec);
      }
    }

    if (vibGainNode && src.detune) vibGainNode.connect(src.detune);

    const sliceLen = Math.max(0.012, slice.end - slice.start);
    const sampleDur = voice.sourceType === 'hybrid' ? Math.min(durSec, 0.045) : durSec;
    if (voice.autoLoopSlice && sliceLen / startRate < sampleDur) {
      src.loop = true;
      src.loopStart = slice.start;
      src.loopEnd = Math.min(buf.duration, slice.end);
    }

    const sampleGain = ctx.createGain();
    const hybridMult = voice.sourceType === 'hybrid' ? ((voice.transientMix || 50) / 100) * 1.15 : 1.0;
    sampleGain.gain.value = hybridMult * toneScale;

    src.connect(sampleGain);
    sampleGain.connect(srcBus);
    src.start(when, Math.max(0, Math.min(buf.duration - 0.01, slice.start)), sampleDur + 0.015);
    src.stop(when + sampleDur + 0.02);
  }

  // Filtered 8-bit LFSR Noise Layer
  const totalNoise = Math.min(100, (voice.noiseMix || 0) + (md.noiseBoost || 0));
  if (totalNoise > 1) {
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = getLfsrNoiseBuffer(ctx);
    nSrc.loop = true;
    let nTail: AudioNode = nSrc;
    if (md.noiseFilterHz) {
      const nFilt = ctx.createBiquadFilter();
      nFilt.type = md.noiseFilterHz >= 2000 ? 'highpass' : 'bandpass';
      nFilt.frequency.setValueAtTime(md.noiseFilterHz, when);
      nFilt.Q.setValueAtTime(1.6, when);
      nTail.connect(nFilt);
      nTail = nFilt;
    }
    const nGain = ctx.createGain();
    nGain.gain.value = (totalNoise / 100) * 0.45;
    nTail.connect(nGain);
    nGain.connect(srcBus);
    nSrc.start(when);
    nSrc.stop(when + durSec + 0.015);
  }

  // Non-choking ghost echo (e.g., [spooky])
  if (!opts.isEcho && md.subEchoMs > 0 && md.subEchoGain > 0.02) {
    scheduleBleepOnContext(ctx, dest, when + md.subEchoMs / 1000, voice, {
      ...opts,
      isEcho: true,
      cents: cents + (md.subEchoCents || 0),
      moodDelta: {
        ...md,
        gainMult: md.gainMult * md.subEchoGain,
        subEchoMs: 0,
        subEchoGain: 0
      }
    });
  }

  if (opts.isLive && !opts.isEcho) {
    activeVoiceNode = envGain;
    const echoExtra = md.subEchoMs > 0 ? md.subEchoMs : 0;
    state.scopeActiveUntil = Math.max(state.scopeActiveUntil, performance.now() + durSec * 1000 + echoExtra + 320);
    if (onScopeWake) onScopeWake();
  }
}

export function createStarterSampleBuffer(key: StarterPackKey): { buffer: AudioBuffer; name: string } {
  const ctx = ensureAudioContext();
  const sr = ctx.sampleRate;
  const dur = 0.75;
  const buf = ctx.createBuffer(1, Math.floor(sr * dur), sr);
  const d = buf.getChannelData(0);
  let name = 'Vocal Vowels';

  if (key === 'vocalVowels') {
    const freqs = [240, 310, 275, 210];
    for (let s = 0; s < 4; s++) {
      const start = Math.floor((0.04 + s * 0.17) * sr);
      const len = Math.floor(0.11 * sr);
      for (let i = 0; i < len && start + i < d.length; i++) {
        const t = i / sr;
        const env = Math.sin((i / len) * Math.PI);
        const f = freqs[s];
        d[start + i] =
          env *
          (0.55 * Math.sin(2 * Math.PI * f * t) +
            0.3 * Math.sin(2 * Math.PI * f * 2.5 * t) +
            0.15 * Math.sin(2 * Math.PI * f * 4.2 * t));
      }
    }
    name = 'Vocal Vowels';
  } else if (key === 'retroBlips') {
    const freqs = [330, 520, 440, 660];
    for (let s = 0; s < 4; s++) {
      const start = Math.floor((0.03 + s * 0.17) * sr);
      const len = Math.floor(0.09 * sr);
      for (let i = 0; i < len && start + i < d.length; i++) {
        const t = i / sr;
        const env = Math.pow(1 - i / len, 0.7);
        const f = freqs[s] * (1 + 0.15 * (1 - i / len));
        d[start + i] = env * (Math.sin(2 * Math.PI * f * t) >= 0 ? 0.65 : -0.65);
      }
    }
    name = 'Retro Blips';
  } else if (key === 'kalimbaPlucks') {
    const freqs = [392, 494, 587, 784];
    for (let s = 0; s < 4; s++) {
      const start = Math.floor((0.03 + s * 0.17) * sr);
      const len = Math.floor(0.13 * sr);
      for (let i = 0; i < len && start + i < d.length; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 24);
        const f = freqs[s];
        d[start + i] = env * (0.7 * Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2.9 * t));
      }
    }
    name = 'Kalimba Plucks';
  } else {
    for (let s = 0; s < 5; s++) {
      const start = Math.floor((0.04 + s * 0.14) * sr);
      const len = Math.floor(0.055 * sr);
      for (let i = 0; i < len && start + i < d.length; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 65);
        d[start + i] = env * ((Math.random() * 2 - 1) * 0.55 + 0.45 * Math.sin(2 * Math.PI * (900 + s * 160) * t));
      }
    }
    name = 'Mechanical Clicks';
  }

  return { buffer: buf, name };
}

export function findNearestZeroCrossing(buf: AudioBuffer, sec: number): number {
  const d = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const idx = Math.max(1, Math.min(d.length - 2, Math.round(sec * sr)));
  const win = Math.floor(sr * 0.008);
  let best = idx;
  let minDist = win + 1;
  for (let i = Math.max(1, idx - win); i < Math.min(d.length - 1, idx + win); i++) {
    if ((d[i - 1] <= 0 && d[i] > 0) || (d[i - 1] >= 0 && d[i] < 0)) {
      const dist = Math.abs(i - idx);
      if (dist < minDist) {
        minDist = dist;
        best = i;
      }
    }
  }
  return best / sr;
}

export function detectCandidatePins(buf: AudioBuffer | null, snapZeroCrossing: boolean): DetectedPin[] {
  if (!buf) return [];
  const d = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const winLen = Math.max(256, Math.floor(sr * 0.065));
  const hop = Math.max(128, Math.floor(sr * 0.015));
  const scored: DetectedPin[] = [];
  for (let i = 0; i + winLen < d.length; i += hop) {
    let sumSq = 0;
    for (let j = 0; j < winLen; j++) sumSq += d[i + j] * d[i + j];
    const rms = Math.sqrt(sumSq / winLen);
    if (rms > 0.03) {
      scored.push({ rms, start: i / sr, end: Math.min(buf.duration, (i + winLen) / sr) });
    }
  }
  scored.sort((a, b) => b.rms - a.rms);
  const pins: DetectedPin[] = [];
  for (const cand of scored) {
    if (pins.length >= 5) break;
    if (pins.every((p) => Math.abs(p.start - cand.start) > 0.09)) {
      const s = snapZeroCrossing ? findNearestZeroCrossing(buf, cand.start) : cand.start;
      const e = Math.min(buf.duration, s + 0.07);
      pins.push({ start: s, end: e, rms: cand.rms });
    }
  }
  pins.sort((a, b) => a.start - b.start);
  return pins;
}

export function normalizeBufferInPlace(buf: AudioBuffer): void {
  const d = buf.getChannelData(0);
  let maxAbs = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 0.0001) return;
  const gain = 0.9 / maxAbs;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const cd = buf.getChannelData(ch);
    for (let i = 0; i < cd.length; i++) cd[i] *= gain;
  }
}

export function trimSilenceAndNormalize(buf: AudioBuffer): AudioBuffer {
  const ctx = ensureAudioContext();
  const d = buf.getChannelData(0);
  let first = 0;
  let last = d.length - 1;
  for (let i = 0; i < d.length; i++) {
    if (Math.abs(d[i]) > 0.015) {
      first = Math.max(0, i - 256);
      break;
    }
  }
  for (let i = d.length - 1; i >= first; i--) {
    if (Math.abs(d[i]) > 0.015) {
      last = Math.min(d.length - 1, i + 256);
      break;
    }
  }
  const len = Math.max(1024, last - first + 1);
  const out = ctx.createBuffer(1, len, buf.sampleRate);
  const od = out.getChannelData(0);
  for (let i = 0; i < len; i++) od[i] = d[first + i] || 0;
  normalizeBufferInPlace(out);
  return out;
}

export function reverseBufferInPlace(buf: AudioBuffer): void {
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    buf.getChannelData(ch).reverse();
  }
}

export function cropBufferToSlices(buf: AudioBuffer, slices: SliceRegion[]): CroppedSampleData {
  const sr = buf.sampleRate;
  const d = buf.getChannelData(0);
  const pad = Math.floor(sr * 0.05);
  const chunks: Float32Array[] = [];
  const remapped: SliceRegion[] = [];
  let cursor = 0;

  for (const sl of slices) {
    const safeStart = Math.max(0, Math.min(buf.duration - 0.01, sl.start));
    const safeEnd = Math.max(safeStart + 0.01, Math.min(buf.duration, sl.end));
    const s = Math.max(0, Math.floor(safeStart * sr) - pad);
    const e = Math.min(d.length, Math.ceil(safeEnd * sr) + pad);
    const sub = d.slice(s, e);
    chunks.push(sub);
    const leadSamples = Math.floor(safeStart * sr) - s;
    remapped.push({
      start: (cursor + leadSamples) / sr,
      end: (cursor + leadSamples + (safeEnd - safeStart) * sr) / sr
    });
    cursor += sub.length;
  }

  const merged = new Float32Array(cursor);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.length;
  }
  return {
    sampleRate: sr,
    pcm: Array.from(merged, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)),
    slices: remapped
  };
}

export function decodeCroppedSample(cropped: CroppedSampleData | undefined): AudioBuffer | null {
  if (!cropped || !cropped.pcm || !cropped.pcm.length) return null;
  const ctx = ensureAudioContext();
  const buf = ctx.createBuffer(1, cropped.pcm.length, cropped.sampleRate || 44100);
  const d = buf.getChannelData(0);
  for (let i = 0; i < cropped.pcm.length; i++) d[i] = cropped.pcm[i] / 32767;
  return buf;
}

export function playSliceContext1s(): void {
  const buf = state.sampleBuffer;
  if (!buf) return;
  const ctx = ensureAudioContext();
  const mg = getMasterGain();
  if (!mg) return;
  const sl = state.slices[state.activeSliceIndex] || { start: 0, end: 0.07 };
  const start = Math.max(0, sl.start - 0.4);
  const dur = Math.min(buf.duration - start, 1.0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(mg);
  src.start(ctx.currentTime + 0.01, start, dur);
  state.scopeActiveUntil = performance.now() + dur * 1000 + 250;
  if (onScopeWake) onScopeWake();
}

function chooseOfflineSliceIdx(voice: VoiceProfile, bleepNum: number, slices: SliceRegion[]): number {
  if (!slices.length) return 0;
  if (voice.sliceOrder === 'single') return Math.min(state.activeSliceIndex, slices.length - 1);
  if (voice.sliceOrder === 'random') return Math.floor(Math.random() * slices.length);
  return bleepNum % slices.length;
}

function resolveOfflineSample(voice: VoiceProfile): { sampleBuffer: AudioBuffer | null; slices: SliceRegion[] } {
  if (voice.sourceType === 'synth') {
    return { sampleBuffer: null, slices: state.slices };
  }
  if (state.sampleBuffer) {
    return { sampleBuffer: state.sampleBuffer, slices: state.slices };
  }
  if (voice.croppedSample) {
    const decoded = decodeCroppedSample(voice.croppedSample);
    if (decoded) {
      return {
        sampleBuffer: decoded,
        slices: voice.croppedSample.slices.length
          ? voice.croppedSample.slices
          : [{ start: 0, end: Math.min(0.08, decoded.duration) }]
      };
    }
  }
  const starter = createStarterSampleBuffer(voice.starterKey || 'vocalVowels');
  return { sampleBuffer: starter.buffer, slices: [{ start: 0.02, end: 0.09 }] };
}

export async function renderOfflineBleepWav(
  voice: VoiceProfile,
  sampleRate: number,
  bitDepth: 8 | 16,
  extraCents = 0,
  sliceIdx = 0
): Promise<Uint8Array> {
  const { sampleBuffer, slices } = resolveOfflineSample(voice);
  const durSec = Math.max(0.04, (voice.durationMs || 70) / 1000 + 0.03);
  const offCtx = new OfflineAudioContext(1, Math.ceil(sampleRate * durSec), sampleRate);
  scheduleBleepOnContext(offCtx, offCtx.destination, 0.005, voice, {
    isLive: false,
    cents: (voice.detuneCents || 0) + extraCents,
    sliceIdx,
    sampleBuffer,
    slices
  });
  const rendered = await offCtx.startRendering();
  return encodeWav(rendered.getChannelData(0), sampleRate, bitDepth);
}

export async function renderOfflineDialogueWav(
  scriptText: string,
  voice: VoiceProfile,
  sampleRate: number,
  bitDepth: 8 | 16
): Promise<Uint8Array> {
  const { sampleBuffer, slices } = resolveOfflineSample(voice);
  const tokens = parseDialogueScript(scriptText, voice.cps || 24);
  let t = 0.02;
  let charCounter = 0;
  let playedIdx = 0;
  const events: Array<{ time: number; cents: number; moodDelta: MoodAudioDelta; sliceIdx: number }> = [];

  for (const tok of tokens) {
    if (tok.pauseBeforeMs > 0) t += tok.pauseBeforeMs / 1000;
    const isSpaceOrPunct = /[\s.,!?;:'"()\-]/.test(tok.ch);
    let stepDelta = getMoodAudioDelta(
      tok.mood,
      tok.motion,
      playedIdx,
      voice.expressiveIntensity,
      voice.expressiveAudioSync,
      Math.random,
      voice.waveform
    );

    if ((!voice.skipPunctuation || !isSpaceOrPunct) && tok.ch !== '\n') {
      if (charCounter % Math.max(1, voice.bleepEveryN || 1) === 0) {
        const { cents, moodDelta } = computeCharPitchCents(tok.ch, tok, playedIdx, voice);
        stepDelta = moodDelta;
        if (!(moodDelta.skipChance > 0 && Math.random() < moodDelta.skipChance)) {
          events.push({
            time: t,
            cents,
            moodDelta,
            sliceIdx: chooseOfflineSliceIdx(voice, playedIdx, slices)
          });
        }
        playedIdx++;
      }
      charCounter++;
    }
    t += computeTokenStepSec(tok, voice, stepDelta);
  }

  const totalSec = Math.min(45, Math.max(0.3, t + 0.35));
  const offCtx = new OfflineAudioContext(1, Math.ceil(sampleRate * totalSec), sampleRate);
  for (const ev of events) {
    if (ev.time < totalSec - 0.05) {
      scheduleBleepOnContext(offCtx, offCtx.destination, ev.time, voice, {
        isLive: false,
        cents: ev.cents,
        moodDelta: ev.moodDelta,
        sliceIdx: ev.sliceIdx,
        sampleBuffer,
        slices
      });
    }
  }
  const rendered = await offCtx.startRendering();
  return encodeWav(rendered.getChannelData(0), sampleRate, bitDepth);
}

export async function renderOfflineSceneWav(
  lines: SceneLine[],
  sampleRate: number,
  bitDepth: 8 | 16
): Promise<Uint8Array> {
  const voices = allVoices();
  let t = 0.03;

  interface SceneAudioEvent {
    time: number;
    voice: VoiceProfile;
    cents: number;
    moodDelta: MoodAudioDelta;
    sliceIdx: number;
    sampleBuffer: AudioBuffer | null;
    slices: SliceRegion[];
  }

  const events: SceneAudioEvent[] = [];

  for (const line of lines) {
    const v = voices.find((x) => x.id === line.voiceId) || state.voice;
    let buf: AudioBuffer | null = state.sampleBuffer;
    let lineSlices: SliceRegion[] = state.slices;
    if (v.croppedSample) {
      const decoded = decodeCroppedSample(v.croppedSample);
      if (decoded) {
        buf = decoded;
        lineSlices = v.croppedSample.slices.length
          ? v.croppedSample.slices
          : [{ start: 0, end: Math.min(0.08, decoded.duration) }];
      }
    } else if (v.sourceType !== 'synth' && !buf) {
      const starter = createStarterSampleBuffer(v.starterKey || 'vocalVowels');
      buf = starter.buffer;
      lineSlices = [{ start: 0.02, end: 0.09 }];
    }

    const tokens = parseDialogueScript(line.text || '', v.cps || 24);
    let charCounter = 0;
    let playedIdx = 0;

    for (const tok of tokens) {
      if (tok.pauseBeforeMs > 0) t += tok.pauseBeforeMs / 1000;
      const isSpaceOrPunct = /[\s.,!?;:'"()\-]/.test(tok.ch);
      let stepDelta = getMoodAudioDelta(
        tok.mood,
        tok.motion,
        playedIdx,
        v.expressiveIntensity,
        v.expressiveAudioSync,
        Math.random,
        v.waveform
      );

      if ((!v.skipPunctuation || !isSpaceOrPunct) && tok.ch !== '\n') {
        if (charCounter % Math.max(1, v.bleepEveryN || 1) === 0) {
          const { cents, moodDelta } = computeCharPitchCents(tok.ch, tok, playedIdx, v);
          stepDelta = moodDelta;
          if (!(moodDelta.skipChance > 0 && Math.random() < moodDelta.skipChance)) {
            events.push({
              time: t,
              voice: v,
              cents,
              moodDelta,
              sliceIdx: chooseOfflineSliceIdx(v, playedIdx, lineSlices),
              sampleBuffer: buf,
              slices: lineSlices
            });
          }
          playedIdx++;
        }
        charCounter++;
      }
      t += computeTokenStepSec(tok, v, stepDelta);
    }

    t += Math.max(0, line.delayMs || 0) / 1000;
  }

  const totalSec = Math.min(120, Math.max(0.4, t + 0.35));
  const offCtx = new OfflineAudioContext(1, Math.ceil(sampleRate * totalSec), sampleRate);
  for (const ev of events) {
    if (ev.time < totalSec - 0.05) {
      scheduleBleepOnContext(offCtx, offCtx.destination, ev.time, ev.voice, {
        isLive: false,
        cents: ev.cents,
        moodDelta: ev.moodDelta,
        sliceIdx: ev.sliceIdx,
        sampleBuffer: ev.sampleBuffer,
        slices: ev.slices
      });
    }
  }
  const rendered = await offCtx.startRendering();
  return encodeWav(rendered.getChannelData(0), sampleRate, bitDepth);
}
