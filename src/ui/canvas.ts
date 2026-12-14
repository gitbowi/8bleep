import { findNearestZeroCrossing, getAnalyser } from '../audio/engine';
import { BOX_SKINS, SLICE_COLORS } from '../data/constants';
import { resolveDialogueFont } from '../data/fonts';
import { BUILTIN_PORTRAITS, customPortraitCache, drawPortraitMatrix } from '../data/portraits';
import type { ParsedToken, SliceRegion } from '../types';
import { state } from './state';

/* =====================================================================
   HIGH-DPI DIALOGUE STAGE RENDERER (PRE-WRAPPED OPTICAL CENTERING)
   ===================================================================== */
interface WrappedChar {
  tok: ParsedToken;
  tokenIndex: number;
  xOffset: number;
}

function prewrapTokens(
  ctx: CanvasRenderingContext2D,
  tokens: ParsedToken[],
  maxWidth: number
): WrappedChar[][] {
  const lines: WrappedChar[][] = [[]];
  let curX = 0;

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.ch === '\n') {
      lines.push([]);
      curX = 0;
      continue;
    }

    // Skip leading spaces at start of wrapped lines
    if (tok.ch === ' ' && curX === 0 && lines.length > 1) {
      continue;
    }

    if (tok.ch !== ' ' && (idx === 0 || tokens[idx - 1].ch === ' ' || tokens[idx - 1].ch === '\n')) {
      let wordW = 0;
      let k = idx;
      while (k < tokens.length && tokens[k].ch !== ' ' && tokens[k].ch !== '\n') {
        wordW += ctx.measureText(tokens[k].ch).width;
        k++;
      }
      if (curX > 0 && curX + wordW > maxWidth) {
        lines.push([]);
        curX = 0;
      }
    }

    const chW = ctx.measureText(tok.ch).width;
    if (curX > 0 && curX + chW > maxWidth && tok.ch !== ' ') {
      lines.push([]);
      curX = 0;
    }

    lines[lines.length - 1].push({ tok, tokenIndex: idx, xOffset: curX });
    curX += chW;
  }

  return lines;
}

function opticalMidY(ctx: CanvasRenderingContext2D, sampleText: string, centerY: number): number {
  const m = ctx.measureText(sampleText);
  if (typeof m.actualBoundingBoxAscent === 'number' && typeof m.actualBoundingBoxDescent === 'number') {
    return centerY + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  }
  return centerY;
}

export function drawDialogueCanvas(nowMs = performance.now()): void {
  const canvas = document.getElementById('dialogueCanvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(rect.width * dpr);
  const h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  const cw = rect.width;
  const ch = rect.height;

  const skin = BOX_SKINS[state.boxSkin] || BOX_SKINS.classic;
  if (state.captureBg === 'transparent') {
    ctx.clearRect(0, 0, cw, ch);
  } else if (state.captureBg === 'green') {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0, 0, cw, ch);
  } else {
    ctx.fillStyle = skin.bg;
    ctx.fillRect(0, 0, cw, ch);
  }

  const pad = Math.max(10, Math.min(16, cw * 0.022));
  const nameplateEl = document.getElementById('nameplateInput') as HTMLInputElement | null;
  const nameplate = (nameplateEl?.value || '').trim();
  const boxTop = nameplate ? pad + 14 : pad;
  const boxH = Math.max(104, ch - boxTop - pad);
  const boxW = cw - pad * 2;

  // Undertale Crisp Box Background & Double-Pixel Border
  ctx.fillStyle = skin.boxBg;
  ctx.fillRect(pad, boxTop, boxW, boxH);
  ctx.strokeStyle = state.customBorderColor || skin.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(pad + 2, boxTop + 2, boxW - 4, boxH - 4);

  const fontSpec = resolveDialogueFont(state.dialogueFont, state.customFonts);
  const baseSize = cw < 420 ? 15 : 19;
  const fontSize = Math.max(11, Math.round(baseSize * fontSpec.sizeScale));
  const lineHeight = Math.round(fontSize * fontSpec.lineHeightScale);

  // Optically Centered Nameplate (26px tall)
  if (nameplate) {
    const npFontSize = Math.max(12, Math.round(13 * Math.min(1.35, Math.max(0.85, fontSpec.sizeScale))));
    ctx.font = `${fontSpec.weight} ${npFontSize}px ${fontSpec.family}`;
    const nw = Math.min(boxW - 24, Math.max(64, ctx.measureText(nameplate).width + 24));
    const nh = 26;
    ctx.fillStyle = skin.nameBg;
    ctx.fillRect(pad + 14, pad, nw, nh);
    ctx.strokeStyle = state.customBorderColor || skin.border;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad + 14, pad, nw, nh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad + 18, pad + 2, nw - 8, nh - 4);
    ctx.clip();
    ctx.fillStyle = state.customTextColor || skin.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const npY = opticalMidY(ctx, nameplate, pad + nh / 2);
    ctx.fillText(nameplate, pad + 14 + nw / 2, npY);
    ctx.restore();
  }

  // Shared Vertical Safe Zone for Portrait + Wrapped Dialogue Text
  const safeTop = nameplate ? boxTop + 20 : boxTop + 16;
  const safeBottom = boxTop + boxH - 18;
  const safeH = Math.max(44, safeBottom - safeTop);

  // Portrait Frame & Sprite (centered inside shared safe zone)
  const hasPortrait = Boolean(state.voice.portrait && state.voice.portrait !== 'none');
  const pSize = Math.min(safeH - 4, Math.max(60, Math.min(92, cw * 0.145)));
  const pX = pad + 18;
  const pY = safeTop + (safeH - pSize) / 2;
  const isMouthOpen = nowMs < state.mouthOpenUntil;
  const hopOffset = state.talkHop && nowMs < state.hopUntil ? -4 : 0;

  if (hasPortrait) {
    ctx.save();
    ctx.imageSmoothingEnabled = !state.autoPixelate;
    if (BUILTIN_PORTRAITS[state.voice.portrait]) {
      drawPortraitMatrix(ctx, state.voice.portrait, pX, pY + hopOffset, pSize, isMouthOpen);
    } else {
      const entry = customPortraitCache.get(state.voice.portrait);
      if (entry) {
        const srcImg =
          isMouthOpen && entry.talkImg
            ? state.autoPixelate
              ? entry.talkPix
              : entry.talkImg
            : state.autoPixelate
              ? entry.idlePix
              : entry.idleImg;
        if (srcImg) ctx.drawImage(srcImg, pX, pY + hopOffset, pSize, pSize);
      }
    }
    ctx.restore();
  }

  // Pre-wrap full token list once so 1-2 line scripts center cleanly without jumping mid-typewriter
  ctx.font = `${fontSpec.weight} ${fontSize}px ${fontSpec.family}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const textX = hasPortrait ? pX + pSize + 20 : pad + 20;
  const starW = ctx.measureText('* ').width;
  const lineStartX = textX + starW;
  const textMaxW = Math.max(80, pad + boxW - lineStartX - 22);

  const tokens = state.parsedTokens || [];
  const visibleCount = state.isPlaying ? Math.min(state.displayedCount, tokens.length) : tokens.length;

  const wrappedLines = prewrapTokens(ctx, tokens, textMaxW);
  const maxVisibleLines = Math.max(1, Math.floor((safeH + (lineHeight - fontSize)) / lineHeight));
  const renderedLineCount = Math.min(wrappedLines.length, maxVisibleLines);
  const totalTextH = (renderedLineCount - 1) * lineHeight + fontSize;
  const startY = Math.round(Math.max(safeTop, safeTop + (safeH - totalTextH) / 2));

  // Undertale "*" prompt optically aligned with line 1
  ctx.fillStyle = state.customTextColor || skin.text;
  ctx.fillText('*', textX, startY);

  const tSec = nowMs * 0.001;
  for (let lineIdx = 0; lineIdx < renderedLineCount; lineIdx++) {
    const rowY = startY + lineIdx * lineHeight;
    const row = wrappedLines[lineIdx];
    for (let c = 0; c < row.length; c++) {
      const item = row[c];
      if (item.tokenIndex >= visibleCount) continue;
      const tok = item.tok;
      const idx = item.tokenIndex;

      let dx = 0;
      let dy = 0;
      if (tok.motion.shake || tok.mood === 'panic') {
        const amp = tok.mood === 'panic' ? 1.8 : 1.2;
        dx += Math.sin(nowMs * 0.055 + idx * 13.7) * amp;
        dy += Math.cos(nowMs * 0.07 + idx * 9.3) * amp;
      }
      if (tok.mood === 'nervous') {
        dx += Math.sin(nowMs * 0.04 + idx * 5) * 0.6;
      }
      if (tok.motion.wave || tok.mood === 'spooky' || tok.mood === 'sarcastic') {
        dy += Math.sin(tSec * 6 + idx * 0.65) * 3.5;
      }
      if (tok.motion.bounce) {
        dy -= Math.abs(Math.sin(tSec * 7.5 + idx * 0.5)) * 5.0;
      }
      if (tok.motion.tornado || tok.mood === 'dizzy') {
        dx += Math.cos(tSec * 7 + idx * 0.7) * 3.0;
        dy += Math.sin(tSec * 7 + idx * 0.7) * 3.0;
      }

      let drawChar = tok.ch;
      if (tok.mood === 'glitch' && Math.sin(nowMs * 0.04 + idx * 17) > 0.88 && tok.ch !== ' ') {
        const gl = '#@%&!?$*';
        drawChar = gl[(idx + Math.floor(nowMs / 80)) % gl.length];
      }

      ctx.save();
      if (tok.mood === 'whisper') ctx.globalAlpha = 0.62;
      if (tok.rainbow) {
        const hue = (nowMs * 0.18 + idx * 24) % 360;
        ctx.fillStyle = `hsl(${hue}, 92%, 65%)`;
      } else if (tok.color) {
        ctx.fillStyle = tok.color;
      } else {
        ctx.fillStyle = state.customTextColor || skin.text;
      }
      ctx.fillText(drawChar, lineStartX + item.xOffset + dx, rowY + dy);
      ctx.restore();
    }
  }

  // Blinking Pixel "▼" RPG Advance Caret when line is complete
  if (tokens.length > 0 && visibleCount >= tokens.length && !state.isPlaying) {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const showCaret = reduced || Math.floor(nowMs / 460) % 2 === 0;
    if (showCaret) {
      const cx = Math.round(pad + boxW - 18);
      const cy = Math.round(boxTop + boxH - 15);
      ctx.fillStyle = state.customBorderColor || skin.border;
      ctx.fillRect(cx - 5, cy, 10, 2);
      ctx.fillRect(cx - 3, cy + 2, 6, 2);
      ctx.fillRect(cx - 1, cy + 4, 2, 2);
    }
  }

  ctx.restore();
}

/* =====================================================================
   IDLE-AWARE LIVE OSCILLOSCOPE & PEAK LED
   ===================================================================== */
let scopeRafId: number | null = null;

export function drawScopeCanvas(samples: Float32Array | null): void {
  const canvas = document.getElementById('scopeCanvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const w = rect.width;
  const h = rect.height;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1b1b2b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  if (!samples) return;
  ctx.strokeStyle = '#00d8ff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const x = (i / (samples.length - 1)) * w;
    const y = h / 2 - samples[i] * (h * 0.44);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function ensureOscilloscopeLoop(): void {
  const analyser = getAnalyser();
  if (scopeRafId || !analyser) return;
  const data = new Float32Array(analyser.fftSize);
  const led = document.getElementById('masterLed');
  const peakEl = document.getElementById('scopePeakReadout');
  const stEl = document.getElementById('scopeStateReadout');

  const loop = (nowMs: number) => {
    analyser.getFloatTimeDomainData(data);
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }

    if (led) {
      led.className = 'led-dot' + (peak > 0.85 ? ' clip' : peak > 0.48 ? ' hot' : peak > 0.015 ? ' active' : '');
    }

    const scopePanel = document.getElementById('scopePanel');
    if (scopePanel && !scopePanel.classList.contains('hidden')) {
      const db = peak > 0.0001 ? `${(20 * Math.log10(peak)).toFixed(1)} dB` : '-inf dB';
      if (peakEl) peakEl.textContent = db;
      if (stEl) stEl.textContent = 'Live';
      drawScopeCanvas(data);
    }

    if (state.isPlaying || nowMs < state.scopeActiveUntil || peak > 0.008) {
      scopeRafId = requestAnimationFrame(loop);
    } else {
      scopeRafId = null;
      if (led) led.className = 'led-dot';
      if (stEl) stEl.textContent = 'Idle';
      if (peakEl) peakEl.textContent = '-inf dB';
      if (scopePanel && !scopePanel.classList.contains('hidden')) drawScopeCanvas(null);
    }
  };
  scopeRafId = requestAnimationFrame(loop);
}

/* =====================================================================
   WAVEFORM SLICER RENDERER (CRISP SQUARE PIXEL CANDIDATE PINS)
   ===================================================================== */
export function getViewRange(): { vStart: number; vEnd: number } {
  const buf = state.sampleBuffer;
  if (!buf) return { vStart: 0, vEnd: 1 };
  const span = buf.duration / Math.max(1, state.zoom);
  const vStart = Math.max(0, Math.min(buf.duration - span, state.pan));
  return { vStart, vEnd: vStart + span };
}

export function drawWaveformCanvas(canvas: HTMLCanvasElement | null, showPins: boolean): void {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const w = rect.width;
  const h = rect.height;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const buf = state.sampleBuffer;
  if (!buf) {
    ctx.save();
    ctx.fillStyle = '#8b92ab';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Load or record audio to slice bleeps', w / 2, h / 2);
    ctx.restore();
    return;
  }

  const { vStart, vEnd } = getViewRange();
  const span = Math.max(0.001, vEnd - vStart);
  const d = buf.getChannelData(0);
  const sr = buf.sampleRate;

  const cols = Math.max(60, Math.floor(w));
  ctx.strokeStyle = '#6c7592';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let px = 0; px < cols; px++) {
    const t0 = vStart + (px / cols) * span;
    const t1 = vStart + ((px + 1) / cols) * span;
    const i0 = Math.max(0, Math.floor(t0 * sr));
    const i1 = Math.min(d.length - 1, Math.ceil(t1 * sr));
    let mn = 0;
    let mx = 0;
    const step = Math.max(1, Math.floor((i1 - i0) / 32));
    for (let i = i0; i <= i1; i += step) {
      const val = d[i];
      if (val < mn) mn = val;
      if (val > mx) mx = val;
    }
    const x = (px / cols) * w;
    ctx.moveTo(x, h / 2 - mx * (h * 0.42));
    ctx.lineTo(x, h / 2 - mn * (h * 0.42));
  }
  ctx.stroke();

  const now = performance.now();
  state.slices.forEach((sl, idx) => {
    const x0 = ((sl.start - vStart) / span) * w;
    const x1 = ((sl.end - vStart) / span) * w;
    if (x1 < 0 || x0 > w) return;
    const col = SLICE_COLORS[idx % SLICE_COLORS.length];
    const isActive = idx === state.activeSliceIndex;
    const isFlash = now < state.flashSliceUntil && idx === state.flashSliceIndex;

    ctx.fillStyle = isFlash
      ? 'rgba(255, 230, 0, 0.35)'
      : isActive
        ? 'rgba(255, 153, 20, 0.22)'
        : 'rgba(0, 216, 255, 0.14)';
    ctx.fillRect(x0, 0, Math.max(3, x1 - x0), h);
    ctx.strokeStyle = col;
    ctx.lineWidth = isActive ? 2 : 1;
    ctx.strokeRect(x0, 1, Math.max(3, x1 - x0), h - 2);
  });

  // Crisp 18x18 Square Pixel Candidate Pins with Dead-Center Numbers
  if (showPins && state.detectedPins.length) {
    ctx.save();
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    state.detectedPins.forEach((pin, idx) => {
      const px = Math.round(((pin.start - vStart) / span) * w);
      if (px < -12 || px > w + 12) return;
      ctx.fillStyle = '#000000';
      ctx.fillRect(px - 10, 4, 20, 20);
      ctx.fillStyle = '#00d8ff';
      ctx.fillRect(px - 8, 6, 16, 16);
      ctx.fillStyle = '#000000';
      ctx.fillText(String(idx + 1), px, 14.5);
    });
    ctx.restore();
  }
}

export function drawAllWaveforms(): void {
  drawWaveformCanvas(document.getElementById('creatorWaveformCanvas') as HTMLCanvasElement | null, true);
  drawWaveformCanvas(document.getElementById('easyWaveformCanvas') as HTMLCanvasElement | null, false);
}

export function attachWaveformInteractions(
  canvas: HTMLCanvasElement | null,
  callbacks: {
    onReadout: () => void;
    onAudition: (sliceIdx: number) => void;
    onSliceTouched: () => void;
  }
): void {
  if (!canvas) return;
  let dragMode: 'start' | 'end' | 'window' | 'new' | null = null;
  let anchorTime = 0;
  let origSlice: SliceRegion | null = null;

  const timeFromEvent = (e: MouseEvent | PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    const { vStart, vEnd } = getViewRange();
    const norm = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    return vStart + norm * (vEnd - vStart);
  };

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!state.sampleBuffer) return;
      e.preventDefault();
      const tCursor = timeFromEvent(e);
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      state.zoom = Math.max(1, Math.min(24, state.zoom * factor));
      const newSpan = state.sampleBuffer.duration / state.zoom;
      const r = canvas.getBoundingClientRect();
      const norm = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      state.pan = Math.max(0, Math.min(state.sampleBuffer.duration - newSpan, tCursor - norm * newSpan));
      drawAllWaveforms();
      callbacks.onReadout();
    },
    { passive: false }
  );

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.sampleBuffer) return;
    const r = canvas.getBoundingClientRect();
    const localX = e.clientX - r.left;
    const localY = e.clientY - r.top;
    const { vStart, vEnd } = getViewRange();
    const span = Math.max(0.001, vEnd - vStart);

    if (localY < 28 && state.detectedPins.length) {
      for (const pin of state.detectedPins) {
        const px = ((pin.start - vStart) / span) * r.width;
        if (Math.abs(localX - px) <= 12) {
          state.slices[state.activeSliceIndex] = { start: pin.start, end: pin.end };
          drawAllWaveforms();
          callbacks.onReadout();
          callbacks.onAudition(state.activeSliceIndex);
          callbacks.onSliceTouched();
          return;
        }
      }
    }

    const t = timeFromEvent(e);
    const sl = state.slices[state.activeSliceIndex];
    const x0 = ((sl.start - vStart) / span) * r.width;
    const x1 = ((sl.end - vStart) / span) * r.width;

    canvas.setPointerCapture(e.pointerId);
    anchorTime = t;
    origSlice = { ...sl };

    if (state.windowScrubLock) {
      dragMode = 'window';
      const half = (sl.end - sl.start) / 2;
      sl.start = Math.max(0, Math.min(state.sampleBuffer.duration - half * 2, t - half));
      sl.end = sl.start + half * 2;
    } else if (Math.abs(localX - x0) < 9) {
      dragMode = 'start';
    } else if (Math.abs(localX - x1) < 9) {
      dragMode = 'end';
    } else if (localX > x0 && localX < x1) {
      dragMode = 'window';
    } else {
      dragMode = 'new';
      sl.start = t;
      sl.end = Math.min(state.sampleBuffer.duration, t + 0.06);
    }
    drawAllWaveforms();
    callbacks.onReadout();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragMode || !state.sampleBuffer || !origSlice) return;
    const t = timeFromEvent(e);
    const dur = state.sampleBuffer.duration;
    const sl = state.slices[state.activeSliceIndex];

    if (dragMode === 'window') {
      const len = origSlice.end - origSlice.start;
      const ns = state.windowScrubLock ? t - len / 2 : origSlice.start + (t - anchorTime);
      sl.start = Math.max(0, Math.min(dur - len, ns));
      sl.end = sl.start + len;
    } else if (dragMode === 'start') {
      sl.start = Math.max(0, Math.min(sl.end - 0.015, t));
    } else if (dragMode === 'end') {
      sl.end = Math.min(dur, Math.max(sl.start + 0.015, t));
    } else if (dragMode === 'new') {
      sl.start = Math.min(anchorTime, t);
      sl.end = Math.max(sl.start + 0.015, Math.max(anchorTime, t));
    }
    drawAllWaveforms();
    callbacks.onReadout();
  });

  canvas.addEventListener('pointerup', () => {
    if (!dragMode) return;
    if (state.snapZeroCrossing && state.sampleBuffer) {
      const sl = state.slices[state.activeSliceIndex];
      sl.start = findNearestZeroCrossing(state.sampleBuffer, sl.start);
      sl.end = Math.max(sl.start + 0.015, findNearestZeroCrossing(state.sampleBuffer, sl.end));
    }
    dragMode = null;
    origSlice = null;
    drawAllWaveforms();
    callbacks.onReadout();
    callbacks.onAudition(state.activeSliceIndex);
    callbacks.onSliceTouched();
  });
}

/* =====================================================================
   2D CHARACTER VIBE PAD (AXIS-CENTERED LABELS + PIXEL SOUL RETICLE)
   ===================================================================== */
export function drawVibePad(): void {
  const canvas = document.getElementById('vibePadCanvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const w = rect.width;
  const h = rect.height;

  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, w, h);

  // Subtle retro pixel dot grid
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let gx = 16; gx < w; gx += 16) {
    for (let gy = 16; gy < h; gy += 16) {
      ctx.fillRect(gx, gy, 1, 1);
    }
  }

  // Dashed crosshair axes
  ctx.save();
  ctx.strokeStyle = '#2e2e42';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(Math.round(w / 2) + 0.5, 0);
  ctx.lineTo(Math.round(w / 2) + 0.5, h);
  ctx.moveTo(0, Math.round(h / 2) + 0.5);
  ctx.lineTo(w, Math.round(h / 2) + 0.5);
  ctx.stroke();
  ctx.restore();

  // Centered axis labels with crisp dark backplates so crosshairs never strike through
  ctx.font = '600 11px "JetBrains Mono", monospace';
  const drawPillLabel = (text: string, x: number, y: number, align: CanvasTextAlign, baseline: CanvasTextBaseline) => {
    const tw = ctx.measureText(text).width + 8;
    const th = 16;
    let rx = x;
    if (align === 'center') rx = x - tw / 2;
    else if (align === 'right') rx = x - tw;
    let ry = y;
    if (baseline === 'middle') ry = y - th / 2;
    else if (baseline === 'bottom') ry = y - th;

    ctx.fillStyle = '#050508';
    ctx.fillRect(Math.round(rx), Math.round(ry), Math.ceil(tw), th);
    ctx.fillStyle = '#a4a8c0';
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, align === 'left' ? x + 4 : align === 'right' ? x - 4 : x, baseline === 'top' ? y + 3 : baseline === 'bottom' ? y - 3 : y);
  };

  drawPillLabel('Squeaky', w / 2, 4, 'center', 'top');
  drawPillLabel('Deep', w / 2, h - 4, 'center', 'bottom');
  drawPillLabel('Smooth', 6, h / 2, 'left', 'middle');
  drawPillLabel('Crunchy', w - 6, h / 2, 'right', 'middle');

  const xNorm = Math.max(0, Math.min(1, (state.voice.bitcrush || 0) / 100));
  const yNorm =
    state.voice.sourceType === 'sample'
      ? 1 - Math.max(0, Math.min(1, ((state.voice.detuneCents || 0) + 1200) / 2400))
      : 1 - Math.max(0, Math.min(1, Math.log(Math.max(60, state.voice.baseFreq) / 60) / Math.log(1400 / 60)));
  const px = Math.round(18 + xNorm * (w - 36));
  const py = Math.round(22 + yNorm * (h - 44));

  // Pixel reticle
  ctx.fillStyle = '#000000';
  ctx.fillRect(px - 10, py - 10, 20, 20);
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = 2;
  ctx.strokeRect(px - 8, py - 8, 16, 16);
  ctx.fillStyle = '#ff9914';
  ctx.fillRect(px - 4, py - 4, 8, 8);

  const xLabel = xNorm < 0.35 ? 'Smooth' : xNorm > 0.68 ? 'Crunchy' : 'Gritty';
  const yLabel = yNorm < 0.35 ? 'Squeaky' : yNorm > 0.68 ? 'Deep' : 'Medium';
  const readout = document.getElementById('vibePadReadout');
  if (readout) readout.textContent = `${xLabel}, ${yLabel}`;
}
