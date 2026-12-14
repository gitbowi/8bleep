import {
  createStarterSampleBuffer,
  cropBufferToSlices,
  decodeCroppedSample,
  detectCandidatePins,
  ensureAudioContext,
  getAudioContext,
  getMasterGain,
  getMediaStreamDest,
  normalizeBufferInPlace,
  playSliceContext1s,
  registerScopeWakeCallback,
  renderOfflineBleepWav,
  renderOfflineDialogueWav,
  renderOfflineSceneWav,
  reverseBufferInPlace,
  scheduleBleepOnContext,
  trimSilenceAndNormalize
} from '../audio/engine';
import { buildBugReportUrl, buildDebugInfoText, type BugReportContext } from '../core/bugReport';
import { COACH_LESSONS } from '../core/coach';
import {
  buildEngineProfileJson,
  generateGodotScript,
  generateMcpBridgeScript,
  generateUnityScript,
  MCP_CONFIG_SNIPPET,
  sanitizeSlug
} from '../core/engineDrivers';
import {
  escapeHtml,
  getActiveTagContextAt,
  parseDialogueScript,
  stripTagsPlain,
  validateScriptTags
} from '../core/parser';
import { computeCharPitchCents, computeTokenStepSec, freqToNoteName, getMoodAudioDelta } from '../core/prosody';
import { buildZipBlob } from '../core/zip';
import { BOX_SKINS, SLICE_COLORS, TAG_CATEGORIES, TIPS, TOP6_TAGS } from '../data/constants';
import {
  BUILTIN_DIALOGUE_FONTS,
  DEFAULT_DIALOGUE_FONT_ID,
  readFontFileAsDataUrl,
  registerCustomFontFace,
  resolveDialogueFont,
  type CustomFontRecord
} from '../data/fonts';
import {
  BUILTIN_PORTRAITS,
  customPortraitCache,
  downscaleImageToDataUrl,
  drawPortraitMatrix,
  hydrateCustomPortrait
} from '../data/portraits';
import {
  BUILTIN_PRESETS,
  cloneVoice,
  decodeVoiceShareCode,
  encodeVoiceShareCode,
  migrateVoiceProfile
} from '../data/presets';
import {
  clearWorkspaceDraft,
  dbDel,
  dbGetAll,
  dbPut,
  loadWorkspaceDraft,
  saveWorkspaceDraft
} from '../storage/db';
import type {
  BoxSkinKey,
  CaptureBgMode,
  CustomPortraitRecord,
  SavedScene,
  StarterPackKey,
  TourStep,
  VideoAspect,
  VideoScope,
  VoiceProfile,
  WaveformType,
  WorkspaceTier
} from '../types';
import {
  attachWaveformInteractions,
  drawAllWaveforms,
  drawDialogueCanvas,
  drawScopeCanvas,
  drawVibePad,
  ensureOscilloscopeLoop
} from './canvas';
import { allVoices, pickSliceIndex, pushHistory, state } from './state';

/* =====================================================================
   DOM HELPERS
   ===================================================================== */
function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function getScriptText(): string {
  return el<HTMLTextAreaElement>('scriptInput').value || '';
}

function getExportSettings(): { sampleRate: number; bitDepth: 8 | 16 } {
  const sr = parseInt(el<HTMLSelectElement>('exportSampleRate').value, 10) || 44100;
  const bd = parseInt(el<HTMLSelectElement>('exportBitDepth').value, 10) === 8 ? 8 : 16;
  return { sampleRate: sr, bitDepth: bd };
}

function triggerDownload(data: Blob | Uint8Array | string, filename: string, mime: string): void {
  const blob =
    data instanceof Blob
      ? data
      : data instanceof Uint8Array
        ? new Blob([data.buffer as ArrayBuffer], { type: mime })
        : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let toastTimer: number | null = null;
function showToast(msg: string): void {
  const t = el('toast');
  t.textContent = msg;
  t.classList.add('visible');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('visible'), 2600);
}

async function copyTextSafe(text: string, label = 'Copied to clipboard'): Promise<void> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(label);
      return;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(label);
  } catch {
    showToast('Copy failed; select text manually.');
  }
  ta.remove();
}

function openModal(id: string): void {
  el(id).classList.add('open');
}

function closeModal(id: string): void {
  el(id).classList.remove('open');
}

function makeMiniBtn(label: string, fn: () => void, extraClass?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-sm' + (extraClass ? ' ' + extraClass : '');
  b.textContent = label;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    fn();
  });
  return b;
}

/* =====================================================================
   COLLAPSIBLE / MINIMIZABLE PANELS (ALL TIERS, PERSISTED)
   ===================================================================== */
const COLLAPSE_STORAGE_KEY = 'bf_collapsed_panels_v3';
let collapsedMap: Record<string, boolean> = {};

function loadCollapsedPanels(): void {
  try {
    const raw = localStorage.getItem(COLLAPSE_STORAGE_KEY);
    collapsedMap = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    collapsedMap = {};
  }
}

function saveCollapsedPanels(): void {
  try {
    localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(collapsedMap));
  } catch {
    // Ignore storage quota errors
  }
}

function setPanelCollapsed(panelId: string, collapsed: boolean, persist = true): void {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  panel.classList.toggle('collapsed', collapsed);
  collapsedMap[panelId] = collapsed;
  const btn = panel.querySelector<HTMLButtonElement>(`button.panel-collapse-btn[data-collapse-target="${panelId}"]`);
  if (btn) {
    btn.textContent = collapsed ? '+' : '-';
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.title = collapsed ? 'Expand panel' : 'Minimize panel';
  }
  if (persist) saveCollapsedPanels();
  if (!collapsed) {
    // Redraw canvases that were 0x0 while hidden
    requestAnimationFrame(() => {
      if (panelId === 'vibePadPanel') drawVibePad();
      else if (panelId === 'sourcePanel' || panelId === 'easyPanel') drawAllWaveforms();
      else if (panelId === 'stagePanel') drawDialogueCanvas(performance.now());
      else if (panelId === 'scopePanel') {
        drawScopeCanvas(null);
        ensureOscilloscopeLoop();
      }
    });
  }
}

function expandPanelIfNeeded(panelId: string): void {
  if (collapsedMap[panelId]) setPanelCollapsed(panelId, false, true);
}

function resetAllCollapsedPanels(): void {
  collapsedMap = {};
  try {
    localStorage.removeItem(COLLAPSE_STORAGE_KEY);
  } catch {
    // Ignore
  }
  document.querySelectorAll<HTMLElement>('[data-collapsible]').forEach((node) => {
    const id = node.dataset.collapsible;
    if (id) setPanelCollapsed(id, false, false);
  });
}

function bindCollapsiblePanels(): void {
  loadCollapsedPanels();
  document.querySelectorAll<HTMLElement>('[data-collapsible]').forEach((panel) => {
    const id = panel.dataset.collapsible;
    if (!id) return;
    if (collapsedMap[id]) setPanelCollapsed(id, true, false);

    const btn = panel.querySelector<HTMLButtonElement>(`button.panel-collapse-btn[data-collapse-target="${id}"]`);
    const toggle = () => setPanelCollapsed(id, !panel.classList.contains('collapsed'), true);
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggle();
      });
    }
    const titleEl = panel.querySelector<HTMLElement>(
      ':scope > .panel-header .panel-title, :scope > .sub-panel-header .sub-panel-title'
    );
    if (titleEl) {
      titleEl.addEventListener('click', toggle);
    }
  });
}

/* =====================================================================
   WORKSPACE AUTO-SAVE DRAFT
   ===================================================================== */
let draftTimer: number | null = null;
function scheduleDraftSave(): void {
  if (draftTimer) window.clearTimeout(draftTimer);
  draftTimer = window.setTimeout(() => {
    saveWorkspaceDraft({
      tier: state.tier,
      masterVolume: state.masterVolume,
      boxSkin: state.boxSkin,
      dialogueFont: state.dialogueFont,
      customTextColor: state.customTextColor,
      customBorderColor: state.customBorderColor,
      captureBg: state.captureBg,
      nameplate: el<HTMLInputElement>('nameplateInput').value,
      script: state.coachOpen && state.coachStashedScript !== null ? state.coachStashedScript : getScriptText(),
      voice: state.voice,
      sceneLines: state.sceneLines,
      activeLineIndex: state.activeLineIndex
    });
  }, 350);
}

/* =====================================================================
   DIALOGUE FONT SELECTOR & CUSTOM FONT UPLOAD
   ===================================================================== */
function populateFontSelect(): void {
  const sel = el<HTMLSelectElement>('dialogueFontSelect');
  sel.innerHTML = '';

  const builtinGroup = document.createElement('optgroup');
  builtinGroup.label = 'Built-in 8-bit & RPG fonts';
  BUILTIN_DIALOGUE_FONTS.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = f.label;
    builtinGroup.appendChild(opt);
  });
  sel.appendChild(builtinGroup);

  if (state.customFonts.length > 0) {
    const customGroup = document.createElement('optgroup');
    customGroup.label = 'Custom uploaded fonts';
    state.customFonts.forEach((cf) => {
      const opt = document.createElement('option');
      opt.value = cf.id;
      opt.textContent = `${cf.name} (Custom)`;
      customGroup.appendChild(opt);
    });
    sel.appendChild(customGroup);
  }

  const valid =
    BUILTIN_DIALOGUE_FONTS.some((f) => f.id === state.dialogueFont) ||
    state.customFonts.some((f) => f.id === state.dialogueFont);
  if (!valid) state.dialogueFont = DEFAULT_DIALOGUE_FONT_ID;
  sel.value = state.dialogueFont;

  const isCustomActive = state.customFonts.some((f) => f.id === state.dialogueFont);
  el('deleteFontBtn').classList.toggle('hidden', !isCustomActive);
}

/* =====================================================================
   UNDO / REDO
   ===================================================================== */
function updateUndoButtons(): void {
  el<HTMLButtonElement>('undoBtn').disabled = state.undoStack.length === 0;
  el<HTMLButtonElement>('redoBtn').disabled = state.redoStack.length === 0;
}

function recordUndoStep(): void {
  pushHistory(updateUndoButtons);
}

function doUndo(): void {
  if (!state.undoStack.length) return;
  state.redoStack.push(cloneVoice(state.voice));
  const prev = state.undoStack.pop();
  if (!prev) return;
  state.voice = prev;
  applyVoiceSampleIfPresent(state.voice);
  state.snapshots[state.activeSnap] = cloneVoice(state.voice);
  updateUndoButtons();
  syncUI();
}

function doRedo(): void {
  if (!state.redoStack.length) return;
  state.undoStack.push(cloneVoice(state.voice));
  const next = state.redoStack.pop();
  if (!next) return;
  state.voice = next;
  applyVoiceSampleIfPresent(state.voice);
  state.snapshots[state.activeSnap] = cloneVoice(state.voice);
  updateUndoButtons();
  syncUI();
}

/* =====================================================================
   SAMPLE BUFFER & SLICER MANAGEMENT
   ===================================================================== */
function updateSampleReadouts(): void {
  const sl = state.slices[state.activeSliceIndex] || { start: 0, end: 0.07 };
  el('sliceRangeReadout').textContent = `${Math.round(sl.start * 1000)} ms to ${Math.round(sl.end * 1000)} ms`;
  el('zoomReadout').textContent = `${state.zoom.toFixed(1)}x`;
  el('sampleMetaReadout').textContent = state.sampleName;
  el('easySampleName').textContent = state.sampleName;
}

function renderSliceTabs(): void {
  const wrap = el('sliceTabs');
  wrap.innerHTML = '';
  state.slices.forEach((_, idx) => {
    const tab = document.createElement('div');
    tab.className = 'slice-tab' + (idx === state.activeSliceIndex ? ' active' : '');
    tab.innerHTML = `<span class="slice-dot" style="background:${SLICE_COLORS[idx % SLICE_COLORS.length]}"></span>Slot ${idx + 1}`;
    tab.addEventListener('click', () => {
      state.activeSliceIndex = idx;
      renderSliceTabs();
      drawAllWaveforms();
      updateSampleReadouts();
      auditionSingleBleep(idx);
    });
    if (state.slices.length > 1) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'slice-del';
      del.textContent = 'x';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        state.slices.splice(idx, 1);
        state.activeSliceIndex = Math.max(0, Math.min(state.activeSliceIndex, state.slices.length - 1));
        renderSliceTabs();
        drawAllWaveforms();
        updateSampleReadouts();
      });
      tab.appendChild(del);
    }
    wrap.appendChild(tab);
  });

  if (state.slices.length < 4 && state.sampleBuffer) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-sm';
    addBtn.textContent = '+ Slot';
    addBtn.addEventListener('click', () => {
      if (!state.sampleBuffer) return;
      const nextPin = state.detectedPins[state.slices.length];
      const dur = state.sampleBuffer.duration;
      const s = nextPin ? nextPin.start : Math.min(dur - 0.06, 0.05 * state.slices.length);
      state.slices.push({ start: Math.max(0, s), end: Math.min(dur, s + 0.07) });
      state.activeSliceIndex = state.slices.length - 1;
      renderSliceTabs();
      drawAllWaveforms();
      updateSampleReadouts();
      auditionSingleBleep(state.activeSliceIndex);
    });
    wrap.appendChild(addBtn);
  }
}

function setSampleBuffer(buf: AudioBuffer, name: string, runAutoDetect = true): void {
  state.sampleBuffer = buf;
  state.sampleName = name || 'Custom audio';
  state.zoom = 1;
  state.pan = 0;
  if (runAutoDetect) {
    state.detectedPins = detectCandidatePins(buf, state.snapZeroCrossing);
    if (state.detectedPins.length > 0) {
      const p = state.detectedPins[0];
      state.slices = [{ start: p.start, end: p.end }];
    } else {
      state.slices = [{ start: 0, end: Math.min(0.08, buf.duration) }];
    }
    state.activeSliceIndex = 0;
  }
  renderSliceTabs();
  drawAllWaveforms();
  updateSampleReadouts();
}

function buildStarterSample(key: StarterPackKey): void {
  const { buffer, name } = createStarterSampleBuffer(key);
  setSampleBuffer(buffer, name, true);
}

function applyVoiceSampleIfPresent(voice: VoiceProfile): void {
  if (voice.croppedSample) {
    const buf = decodeCroppedSample(voice.croppedSample);
    if (buf) {
      setSampleBuffer(buf, `${voice.name} slice`, false);
      state.slices = voice.croppedSample.slices.length
        ? voice.croppedSample.slices.map((s) => ({ ...s }))
        : [{ start: 0, end: Math.min(0.08, buf.duration) }];
      state.activeSliceIndex = 0;
      renderSliceTabs();
      drawAllWaveforms();
      updateSampleReadouts();
      return;
    }
  }
  if (voice.sourceType !== 'synth' && !state.sampleBuffer) {
    buildStarterSample(voice.starterKey || 'vocalVowels');
  }
}

async function handleStealVoiceBuffer(rawBuf: AudioBuffer, name: string): Promise<void> {
  recordUndoStep();
  const clean = trimSilenceAndNormalize(rawBuf);
  state.voice.sourceType = 'sample';
  setSampleBuffer(clean, name, true);
  syncUI();
  showToast(`Voice stolen and auto-sliced from ${name}`);
  startDialoguePlayback();
}

let activeMicRecorder: MediaRecorder | null = null;
async function recordMicClip(autoSteal2s = false): Promise<void> {
  if (state.isRecordingMic && activeMicRecorder) {
    activeMicRecorder.stop();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    activeMicRecorder = rec;
    state.isRecordingMic = true;
    el('stealMicBtn').textContent = autoSteal2s ? 'Recording (2s)...' : 'Steal voice (2s mic)';
    el('creatorMicBtn').textContent = 'Stop mic';

    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = async () => {
      state.isRecordingMic = false;
      activeMicRecorder = null;
      stream.getTracks().forEach((t) => t.stop());
      el('stealMicBtn').textContent = 'Steal voice (2s mic)';
      el('creatorMicBtn').textContent = 'Record mic';
      try {
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const arr = await blob.arrayBuffer();
        const decoded = await ensureAudioContext().decodeAudioData(arr);
        if (autoSteal2s) {
          await handleStealVoiceBuffer(decoded, 'Mic Recording');
        } else {
          recordUndoStep();
          state.voice.sourceType = 'sample';
          setSampleBuffer(decoded, 'Mic Recording', true);
          syncUI();
          showToast('Microphone audio loaded into slicer');
        }
      } catch {
        showToast('Could not decode microphone recording.');
      }
    };

    rec.start();
    if (autoSteal2s) {
      window.setTimeout(() => {
        if (rec.state === 'recording') rec.stop();
      }, 2100);
    }
  } catch {
    showToast('Microphone permission denied or unavailable.');
  }
}

/* =====================================================================
   PLAYBACK, LOOKAHEAD SCHEDULER & VISUAL LOOP
   ===================================================================== */
let schedulerTimer: number | null = null;
let visualRafId: number | null = null;
let sceneDelayTimer: number | null = null;

function hasAnimatedVisibleTokens(): boolean {
  const count = state.isPlaying
    ? Math.min(state.displayedCount, state.parsedTokens.length)
    : state.parsedTokens.length;
  for (let i = 0; i < count; i++) {
    const t = state.parsedTokens[i];
    if (
      t &&
      (t.rainbow ||
        t.motion.shake ||
        t.motion.wave ||
        t.motion.bounce ||
        t.motion.tornado ||
        t.mood === 'panic' ||
        t.mood === 'nervous' ||
        t.mood === 'spooky' ||
        t.mood === 'sarcastic' ||
        t.mood === 'dizzy' ||
        t.mood === 'glitch')
    ) {
      return true;
    }
  }
  return false;
}

function ensureVisualLoop(): void {
  if (visualRafId !== null) return;
  const tick = (nowMs: number) => {
    const ctx = getAudioContext();
    if (state.isPlaying && ctx) {
      const ct = ctx.currentTime;
      while (state.eventQueue.length && state.eventQueue[0].time <= ct + 0.012) {
        const ev = state.eventQueue.shift()!;
        state.displayedCount = Math.min(ev.charIndex, state.parsedTokens.length);
        if (ev.bleeped) {
          state.mouthOpenUntil = nowMs + Math.max(65, state.voice.durationMs * (ev.durationMult || 1));
          state.hopUntil = nowMs + 85;
          if (state.voice.sourceType !== 'synth') {
            state.flashSliceIndex = ev.sliceIdx;
            state.flashSliceUntil = nowMs + 140;
          }
        }
      }
      if (state.scheduleIndex >= state.parsedTokens.length && state.eventQueue.length === 0) {
        state.displayedCount = state.parsedTokens.length;
        onLineFinished();
      }
    }

    if (state.isExportingVideo) {
      const pct = Math.min(
        99,
        Math.round(((nowMs - state.videoStartMs) / (Math.max(0.5, state.videoEstTotalSec) * 1000)) * 100)
      );
      el('recProgressFill').style.width = `${pct}%`;
      el('recProgressText').textContent = `${pct}%`;
    }

    drawDialogueCanvas(nowMs);
    if (nowMs < state.flashSliceUntil) drawAllWaveforms();

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const caretBlinking = !reducedMotion && state.parsedTokens.length > 0 && !state.isPlaying;

    if (
      state.isPlaying ||
      state.isPlayingScene ||
      state.isExportingVideo ||
      nowMs < state.mouthOpenUntil ||
      nowMs < state.hopUntil ||
      nowMs < state.flashSliceUntil ||
      hasAnimatedVisibleTokens() ||
      caretBlinking
    ) {
      visualRafId = requestAnimationFrame(tick);
    } else {
      visualRafId = null;
    }
  };
  visualRafId = requestAnimationFrame(tick);
}

function auditionSingleBleep(customSliceIdx?: number, customCents?: number): void {
  const ctx = ensureAudioContext();
  const mg = getMasterGain();
  if (!mg) return;
  const sliceIdx = customSliceIdx !== undefined ? customSliceIdx : state.activeSliceIndex;
  const now = ctx.currentTime + 0.005;
  scheduleBleepOnContext(ctx, mg, now, state.voice, {
    isLive: true,
    sliceIdx,
    cents: customCents !== undefined ? customCents : state.voice.detuneCents
  });
  state.mouthOpenUntil = performance.now() + Math.max(70, state.voice.durationMs);
  state.hopUntil = performance.now() + 90;
  if (state.voice.sourceType !== 'synth') {
    state.flashSliceIndex = sliceIdx;
    state.flashSliceUntil = performance.now() + 180;
    drawAllWaveforms();
  }
  drawDialogueCanvas(performance.now());
  ensureVisualLoop();
}

function runLookaheadScheduler(): void {
  const ctx = getAudioContext();
  const mg = getMasterGain();
  if (!state.isPlaying || !ctx || !mg) return;

  const lookahead = 0.075;
  const v = state.voice;

  while (state.scheduleIndex < state.parsedTokens.length && state.nextNoteTime < ctx.currentTime + lookahead) {
    const idx = state.scheduleIndex;
    const tok = state.parsedTokens[idx];

    if (tok.pauseBeforeMs > 0) {
      state.nextNoteTime += tok.pauseBeforeMs / 1000;
    }

    const ch = tok.ch;
    const isSpaceOrPunct = /[\s.,!?;:'"()\-]/.test(ch);
    let bleeped = false;
    let sliceIdx = state.activeSliceIndex;
    let stepDelta = getMoodAudioDelta(
      tok.mood,
      tok.motion,
      state.bleepPlayedCount,
      v.expressiveIntensity,
      v.expressiveAudioSync,
      Math.random,
      v.waveform
    );

    if ((!v.skipPunctuation || !isSpaceOrPunct) && ch !== '\n') {
      if (state.bleepCounter % Math.max(1, v.bleepEveryN || 1) === 0) {
        const { cents, moodDelta } = computeCharPitchCents(ch, tok, state.bleepPlayedCount, v);
        stepDelta = moodDelta;
        if (!(moodDelta.skipChance > 0 && Math.random() < moodDelta.skipChance)) {
          sliceIdx = pickSliceIndex(v);
          scheduleBleepOnContext(ctx, mg, state.nextNoteTime, v, {
            isLive: true,
            cents,
            moodDelta,
            sliceIdx
          });
          bleeped = true;
        }
        state.bleepPlayedCount++;
      }
      state.bleepCounter++;
    }

    state.eventQueue.push({
      charIndex: idx + 1,
      time: state.nextNoteTime,
      bleeped,
      sliceIdx,
      durationMult: stepDelta.durationMult
    });

    state.nextNoteTime += computeTokenStepSec(tok, v, stepDelta);
    state.scheduleIndex++;
  }
}

function stopDialoguePlayback(keepSceneRunning = false, abortVideo = true): void {
  if (schedulerTimer !== null) {
    window.clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  if (sceneDelayTimer !== null) {
    window.clearTimeout(sceneDelayTimer);
    sceneDelayTimer = null;
  }
  state.isPlaying = false;
  if (!keepSceneRunning) state.isPlayingScene = false;
  state.eventQueue = [];
  el('playBtn').textContent = 'Play';
  if (abortVideo && state.isExportingVideo && videoMediaRecorder && videoMediaRecorder.state === 'recording') {
    videoCaptureAborted = true;
    videoMediaRecorder.stop();
  } else if (!state.isExportingVideo) {
    el('stageStatus').textContent = 'Ready';
    el('stageStatus').className = 'status-badge readout-emerald';
  }
  drawDialogueCanvas(performance.now());
}

function startDialoguePlayback(fromScene = false): void {
  const ctx = ensureAudioContext();
  stopDialoguePlayback(fromScene, false);

  const text = getScriptText();
  state.parsedTokens = parseDialogueScript(text, state.voice.cps || 24);
  if (!state.parsedTokens.length) {
    if (fromScene) onLineFinished();
    return;
  }

  state.isPlaying = true;
  state.scheduleIndex = 0;
  state.displayedCount = 0;
  state.bleepCounter = 0;
  state.bleepPlayedCount = 0;
  state.eventQueue = [];
  state.nextNoteTime = ctx.currentTime + 0.03;

  el('playBtn').textContent = 'Stop';
  el('stageStatus').textContent = 'Playing';
  el('stageStatus').className = 'status-badge readout-amber';
  markTourAction('play');

  schedulerTimer = window.setInterval(runLookaheadScheduler, 20);
  runLookaheadScheduler();
  ensureVisualLoop();
}

function playFullScene(): void {
  if (!state.sceneLines.length) {
    showToast('Add at least one line to the Scene Queue first.');
    return;
  }
  stopDialoguePlayback(false, false);
  state.isPlayingScene = true;
  state.scenePlayIndex = 0;
  loadSceneLineIntoStage(0);
  startDialoguePlayback(true);
}

function onLineFinished(): void {
  if (schedulerTimer !== null) {
    window.clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  state.isPlaying = false;

  if (state.isPlayingScene && state.scenePlayIndex + 1 < state.sceneLines.length) {
    const delay = state.sceneLines[state.scenePlayIndex]?.delayMs ?? 350;
    sceneDelayTimer = window.setTimeout(() => {
      if (!state.isPlayingScene) return;
      state.scenePlayIndex++;
      loadSceneLineIntoStage(state.scenePlayIndex);
      startDialoguePlayback(true);
    }, delay);
    return;
  }

  state.isPlayingScene = false;
  el('playBtn').textContent = 'Play';
  if (!state.isExportingVideo) {
    el('stageStatus').textContent = 'Ready';
    el('stageStatus').className = 'status-badge readout-emerald';
  } else {
    finishVideoCaptureAfterTail();
  }
}

/* =====================================================================
   WEBM VIDEO CAPTURE
   ===================================================================== */
let videoMediaRecorder: MediaRecorder | null = null;
let videoChunks: Blob[] = [];
let videoCaptureAborted = false;

function startWebmVideoCapture(): void {
  closeModal('videoModal');
  const canvas = el<HTMLCanvasElement>('dialogueCanvas');
  if (typeof canvas.captureStream !== 'function' || typeof window.MediaRecorder === 'undefined') {
    showToast('WebM video capture is not supported in this browser.');
    return;
  }
  const scope = el<HTMLSelectElement>('videoScopeSelect').value as VideoScope;
  const aspect = el<HTMLSelectElement>('videoAspectSelect').value as VideoAspect;

  const hasPlayableScene =
    scope === 'scene' &&
    state.sceneLines.length > 0 &&
    state.sceneLines.some((l) => parseDialogueScript(l.text || '', state.voice.cps || 24).length > 0);
  const hasPlayableLine = parseDialogueScript(getScriptText(), state.voice.cps || 24).length > 0;
  if (scope === 'scene' && state.sceneLines.length > 0 && !hasPlayableScene) {
    showToast('Scene lines are empty. Add dialogue text before recording.');
    return;
  }
  if ((scope !== 'scene' || !state.sceneLines.length) && !hasPlayableLine) {
    showToast('Enter some dialogue text before recording video.');
    return;
  }

  expandPanelIfNeeded('stagePanel');
  ensureAudioContext();
  state.videoRecordScope = scope;
  state.videoAspect = aspect;

  const wrap = el('stageWrap');
  wrap.classList.toggle('square-frame', aspect === '1:1');
  drawDialogueCanvas(performance.now());

  const videoStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  const msd = getMediaStreamDest();
  if (msd) tracks.push(...msd.stream.getAudioTracks());
  const combined = new MediaStream(tracks);

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  videoChunks = [];
  videoCaptureAborted = false;
  videoMediaRecorder = new MediaRecorder(combined, { mimeType: mime });
  videoMediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) videoChunks.push(e.data);
  };
  videoMediaRecorder.onstop = () => {
    const aborted = videoCaptureAborted;
    videoCaptureAborted = false;
    videoMediaRecorder = null;
    state.isExportingVideo = false;
    wrap.classList.remove('square-frame');
    el('recProgressWrap').classList.add('hidden');
    el('stageStatus').textContent = 'Ready';
    el('stageStatus').className = 'status-badge readout-emerald';
    if (aborted) {
      showToast('Video recording cancelled');
    } else {
      const blob = new Blob(videoChunks, { type: 'video/webm' });
      triggerDownload(blob, `8bleep_${scope}_${aspect.replace(':', 'x')}.webm`, 'video/webm');
      showToast('Downloaded WebM video clip!');
    }
    drawDialogueCanvas(performance.now());
  };

  const linesToEst =
    scope === 'scene' && state.sceneLines.length
      ? state.sceneLines
      : [{ text: getScriptText(), delayMs: 0 }];
  state.videoEstTotalSec = linesToEst.reduce(
    (acc, l) => acc + stripTagsPlain(l.text).length / Math.max(8, state.voice.cps) + l.delayMs / 1000 + 0.5,
    0.4
  );
  state.videoStartMs = performance.now();
  state.isExportingVideo = true;

  el('recProgressWrap').classList.remove('hidden');
  el('recProgressFill').style.width = '0%';
  el('stageStatus').textContent = 'Recording';
  el('stageStatus').className = 'status-badge readout-rose';

  videoMediaRecorder.start();
  if (scope === 'scene' && state.sceneLines.length) playFullScene();
  else startDialoguePlayback(false);
}

function finishVideoCaptureAfterTail(): void {
  window.setTimeout(() => {
    if (videoMediaRecorder && videoMediaRecorder.state === 'recording') {
      el('recProgressFill').style.width = '100%';
      el('recProgressText').textContent = '100%';
      videoMediaRecorder.stop();
    }
  }, 450);
}

/* =====================================================================
   SIDE-BY-SIDE INTERACTIVE DIALOGUE COACH
   ===================================================================== */
function renderCoachPillsOnly(): void {
  const pills = document.querySelectorAll<HTMLButtonElement>('#coachPills .coach-pill');
  pills.forEach((p, idx) => {
    const done = state.coachCompleted.has(idx);
    p.classList.toggle('done', done);
    p.textContent = done ? `${idx + 1} ✓` : String(idx + 1);
  });
}

function renderCoachLesson(loadStarter = false): void {
  const lesson = COACH_LESSONS[state.coachIndex];
  el('coachLessonTitle').textContent = lesson.title;
  el('coachPrompt').innerHTML = lesson.prompt;
  el('coachHint').innerHTML = lesson.hint;

  const fb = el('coachFeedback');
  fb.classList.add('hidden');
  fb.className = 'coach-feedback hidden';

  const pills = el('coachPills');
  pills.innerHTML = '';
  COACH_LESSONS.forEach((_, idx) => {
    const p = document.createElement('button');
    p.type = 'button';
    const done = state.coachCompleted.has(idx);
    p.className = 'coach-pill' + (idx === state.coachIndex ? ' active' : '') + (done ? ' done' : '');
    p.textContent = done ? `${idx + 1} ✓` : String(idx + 1);
    p.title = COACH_LESSONS[idx].title;
    p.addEventListener('click', () => {
      state.coachIndex = idx;
      renderCoachLesson(true);
    });
    pills.appendChild(p);
  });

  el<HTMLButtonElement>('coachPrevBtn').disabled = state.coachIndex === 0;
  el('coachNextBtn').textContent = state.coachIndex === COACH_LESSONS.length - 1 ? 'Finish' : 'Next lesson';

  if (loadStarter) {
    stopDialoguePlayback();
    const ta = el<HTMLTextAreaElement>('scriptInput');
    ta.value = lesson.starter;
    onScriptInputChanged();
    ta.focus();
  }
}

function openDialogueCoach(startIdx = 0): void {
  closeModal('helpModal');
  closeModal('cheatsheetModal');
  expandPanelIfNeeded('stagePanel');
  stopDialoguePlayback();
  if (!state.coachOpen) {
    state.coachStashedScript = getScriptText();
  }
  state.coachOpen = true;
  state.coachIndex = Math.max(0, Math.min(COACH_LESSONS.length - 1, startIdx));
  el('dialogueCoachCard').classList.remove('hidden');
  el('dialogueEditorLayout').classList.add('coach-open');
  el('openCoachBtn').textContent = 'Close dialogue coach';
  renderCoachLesson(true);
  el('dialogueCoachCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function closeDialogueCoach(restoreOld = false): void {
  if (!state.coachOpen) return;
  stopDialoguePlayback();
  state.coachOpen = false;
  el('dialogueCoachCard').classList.add('hidden');
  el('dialogueEditorLayout').classList.remove('coach-open');
  el('openCoachBtn').textContent = 'Need help with dialogue?';
  if (restoreOld && state.coachStashedScript !== null) {
    el<HTMLTextAreaElement>('scriptInput').value = state.coachStashedScript;
    onScriptInputChanged();
    showToast('Restored your previous dialogue text');
  }
  state.coachStashedScript = null;
}

function checkCoachAttempt(): void {
  const lesson = COACH_LESSONS[state.coachIndex];
  const raw = getScriptText();
  const res = lesson.validate(raw);
  const fb = el('coachFeedback');
  fb.innerHTML = res.msg;
  fb.className = 'coach-feedback ' + (res.ok ? 'ok' : 'err');
  fb.classList.remove('hidden');

  if (res.ok) {
    state.coachCompleted.add(state.coachIndex);
    renderCoachPillsOnly();
    startDialoguePlayback();
  } else if (stripTagsPlain(raw).length > 0) {
    startDialoguePlayback();
  }
}

/* =====================================================================
   3-TIER SWITCHER, UPGRADE NUDGE TOAST & SPOTLIGHT GUIDED TOURS
   ===================================================================== */
let pendingNudgeTier: WorkspaceTier | null = null;

function hideNudgeToast(): void {
  el('nudgeToast').classList.remove('open');
  pendingNudgeTier = null;
}

function showNudgeToast(tier: WorkspaceTier): void {
  const key = 'bf_seen_nudge_' + tier;
  if (localStorage.getItem(key)) return;
  localStorage.setItem(key, '1');
  pendingNudgeTier = tier;
  el('nudgeTitle').textContent = `New tools unlocked in ${tier === 'creator' ? 'Creator' : 'Lab'} mode`;
  el('nudgeBody').textContent =
    tier === 'creator'
      ? 'Want a 60-second walkthrough of waveform slicing, Candidate Pins, and Scene Queue?'
      : 'Want a 75-second walkthrough of hardware synth, prosody, and Engine Bridge?';
  el('nudgeToast').classList.add('open');
}

function setTier(tier: WorkspaceTier, silent = false): void {
  const prev = state.tier;
  state.tier = tier;

  el('tierEasyBtn').classList.toggle('active', tier === 'easy');
  el('tierCreatorBtn').classList.toggle('active', tier === 'creator');
  el('tierLabBtn').classList.toggle('active', tier === 'lab');
  el('tierEasyBtn').setAttribute('aria-selected', String(tier === 'easy'));
  el('tierCreatorBtn').setAttribute('aria-selected', String(tier === 'creator'));
  el('tierLabBtn').setAttribute('aria-selected', String(tier === 'lab'));

  const isBeginner = tier === 'easy';
  const isLab = tier === 'lab';

  el('easyPanel').classList.toggle('hidden', !isBeginner);
  el('sourcePanel').classList.toggle('hidden', isBeginner);
  el('fxPanel').classList.toggle('hidden', isBeginner);
  el('scenePanel').classList.toggle('hidden', isBeginner);
  el('quickTagsBar').classList.toggle('hidden', isBeginner);
  el('playSceneBtn').classList.toggle('hidden', isBeginner);
  el('intensityWrap').classList.toggle('hidden', isBeginner);

  el('labHardwareRow').classList.toggle('hidden', !isLab);
  el('labProsodyPanel').classList.toggle('hidden', !isLab);
  el('labPresetPanel').classList.toggle('hidden', !isLab);
  el('scopePanel').classList.toggle('hidden', !isLab);

  if (!isBeginner && !state.sampleBuffer) buildStarterSample(state.voice.starterKey || 'vocalVowels');

  syncUI();
  if (isLab) {
    requestAnimationFrame(() => drawScopeCanvas(null));
  }
  scheduleDraftSave();

  if (!silent && prev !== tier && (tier === 'creator' || tier === 'lab')) {
    showNudgeToast(tier);
  }
}

const TOUR_TRACKS: Record<WorkspaceTier, TourStep[]> = {
  easy: [
    { el: 'playBtn', title: 'Beginner guide (1/4): Hear it live', body: 'Click Play or type directly into the dialogue box to hear your character speak with live bleeps.', action: 'play' },
    { el: 'easyPanel', title: 'Beginner guide (2/4): Pick a vibe', body: 'Tap any character card, drag the 2D Vibe Pad, or click Steal Voice to turn any clip into a bleep voice.', action: 'vibe' },
    { el: 'cheatsheetBtn', title: 'Beginner guide (3/4): Expressive tags', body: 'Open Text Cheatsheet to add [happy], [angry], [shake], or [pause:400], or click Need help with dialogue? for hands-on practice.', action: 'cheat' },
    { el: 'openVideoBtn', title: 'Beginner guide (4/4): Share your clip', body: 'Customize your dialogue font, portrait, and box skin, then click Record video to export a shareable WebM clip.', action: null }
  ],
  creator: [
    { el: 'sourcePanel', title: 'Creator guide (1/5): Slice samples', body: 'Switch to Sample mode, click Auto-find bleeps for clickable numbered pins, and use arrow keys to nudge by 1 ms.', action: 'slice' },
    { el: 'fxPanel', title: 'Creator guide (2/5): Sculpt and compare', body: 'Shape Retro FX or click Mutate voice, and use Undo or A/B snapshots in the header to compare variations.', action: null },
    { el: 'cheatsheetBtn', title: 'Creator guide (3/5): Audio-synced moods', body: 'Keep Audio sync ON and insert mood/motion tags so your character voice acts out every emotion.', action: 'cheat' },
    { el: 'scenePanel', title: 'Creator guide (4/5): Multi-speaker scenes', body: 'Add or update speakers with custom portraits and delays, then click Play scene or export Full Scene WAV.', action: 'scene' },
    { el: 'openVideoBtn', title: 'Creator guide (5/5): Green screen & export', body: 'Switch Capture BG to Green Screen or Transparent and record your full scene to WebM.', action: null }
  ],
  lab: [
    { el: 'sourcePanel', title: 'Lab guide (1/5): Hardware synth & hybrid', body: 'Try NES Pulse 25%/12.5%, LFSR Noise, 2-band Vowel Formants, or Hybrid sample transient layering.', action: null },
    { el: 'labProsodyPanel', title: 'Lab guide (2/5): Musical prosody', body: 'Enable Scale Lock, Deterministic Letter Hash, and Punctuation Inflection for authentic game-engine speech.', action: null },
    { el: 'scopePanel', title: 'Lab guide (3/5): Signal diagnostics', body: 'Monitor your live bleep waveform and peak dB here while testing voices.', action: null },
    { el: 'openBridgeBtn', title: 'Lab guide (4/5): Godot 4, Unity & Sync', body: 'Open Engine Bridge for normalized WAV packs, drop-in Godot .gd / Unity TMP .cs drivers, and Direct Folder Sync.', action: 'bridge' },
    { el: 'labPresetPanel', title: 'Lab guide (5/5): Cast packs & Antigravity', body: 'Export portable Cast Packs for Git or connect the Antigravity MCP WebSocket bridge inside Engine Bridge.', action: null }
  ]
};

function clearTourHighlight(): void {
  if (state.tourEl) {
    state.tourEl.classList.remove('tour-highlight');
    state.tourEl = null;
  }
}

function endTour(): void {
  clearTourHighlight();
  state.tourTier = null;
  state.tourStep = -1;
  el('tourCard').classList.remove('open');
}

function renderTourStep(): void {
  clearTourHighlight();
  if (!state.tourTier) return;
  const steps = TOUR_TRACKS[state.tourTier];
  if (!steps || state.tourStep < 0 || state.tourStep >= steps.length) {
    endTour();
    return;
  }
  const s = steps[state.tourStep];
  expandPanelIfNeeded(s.el);
  const target = document.getElementById(s.el);
  if (target) {
    target.classList.add('tour-highlight');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    state.tourEl = target;
  }
  el('tourTitle').textContent = s.title;
  el('tourBody').textContent = s.body;
  el('tourActionStatus').textContent = s.action ? 'Try it now or click Next' : '';
  el<HTMLButtonElement>('tourBackBtn').disabled = state.tourStep === 0;
  el('tourNextBtn').textContent = state.tourStep === steps.length - 1 ? 'Finish' : 'Next';
  el('tourCard').classList.add('open');
}

function startTour(tier: WorkspaceTier): void {
  closeModal('helpModal');
  hideNudgeToast();
  setTier(tier, true);
  state.tourTier = tier;
  state.tourStep = 0;
  renderTourStep();
}

function markTourAction(actionKey: string): void {
  if (!state.tourTier) return;
  const s = TOUR_TRACKS[state.tourTier]?.[state.tourStep];
  if (s && s.action === actionKey) {
    el('tourActionStatus').textContent = 'Done! Ready for Next';
  }
}

/* =====================================================================
   UI RENDERERS: PRESETS, PORTRAITS, SCENE QUEUE, CHEATSHEET, ENGINE CODE
   ===================================================================== */
function renderEasyPresets(): void {
  const grid = el('easyPresetGrid');
  grid.innerHTML = '';
  BUILTIN_PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-card' + (state.voice.id === p.id ? ' active' : '');
    const icon = document.createElement('canvas');
    icon.className = 'preset-icon';
    icon.width = 36;
    icon.height = 36;
    const g = icon.getContext('2d');
    if (g) drawPortraitMatrix(g, p.portrait, 3, 3, 30, false);
    const label = document.createElement('span');
    label.className = 'preset-name';
    label.textContent = p.name;
    btn.append(icon, label);
    btn.addEventListener('click', () => {
      recordUndoStep();
      state.voice = cloneVoice(p);
      if (p.sourceType !== 'synth') buildStarterSample(p.starterKey || 'vocalVowels');
      el<HTMLInputElement>('nameplateInput').value = BUILTIN_PORTRAITS[p.portrait]?.name || p.name;
      if (p.sampleLine && !state.coachOpen) {
        el<HTMLTextAreaElement>('scriptInput').value = p.sampleLine;
      }
      syncUI();
      startDialoguePlayback();
      markTourAction('vibe');
    });
    grid.appendChild(btn);
  });
}

function renderPortraitTray(): void {
  const tray = el('portraitTray');
  tray.innerHTML = '';

  Object.keys(BUILTIN_PORTRAITS).forEach((key) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'portrait-thumb' + (state.voice.portrait === key ? ' active' : '');
    btn.title = BUILTIN_PORTRAITS[key].name;
    const c = document.createElement('canvas');
    c.width = 36;
    c.height = 36;
    const g = c.getContext('2d');
    if (g) drawPortraitMatrix(g, key, 3, 3, 30, false);
    btn.appendChild(c);
    btn.addEventListener('click', () => {
      state.voice.portrait = key;
      renderPortraitTray();
      drawDialogueCanvas(performance.now());
      scheduleDraftSave();
    });
    tray.appendChild(btn);
  });

  state.customPortraits.forEach((rec) => {
    const wrap = document.createElement('div');
    wrap.className = 'portrait-thumb' + (state.voice.portrait === rec.id ? ' active' : '');
    wrap.title = rec.name + (rec.talkDataUrl ? ' (Idle + Talk)' : ' (Idle only)');
    const img = document.createElement('img');
    img.src = rec.idleDataUrl;
    img.alt = rec.name;
    wrap.appendChild(img);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'portrait-del';
    del.textContent = 'x';
    del.title = 'Remove from Portrait Tray';
    del.addEventListener('click', async (e) => {
      e.stopPropagation();
      await dbDel('portraits', rec.id);
      state.customPortraits = state.customPortraits.filter((x) => x.id !== rec.id);
      customPortraitCache.delete(rec.id);
      if (state.voice.portrait === rec.id) state.voice.portrait = 'skeleton';
      renderPortraitTray();
      drawDialogueCanvas(performance.now());
      scheduleDraftSave();
    });
    wrap.appendChild(del);

    wrap.addEventListener('click', () => {
      state.voice.portrait = rec.id;
      renderPortraitTray();
      drawDialogueCanvas(performance.now());
      scheduleDraftSave();
    });
    tray.appendChild(wrap);
  });
}

function populateVoiceSelects(): void {
  const list = allVoices();
  (['labPresetSelect', 'sceneVoiceSelect'] as const).forEach((id) => {
    const sel = el<HTMLSelectElement>(id);
    const prev = sel.value;
    sel.innerHTML = '';
    list.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.name + (v.builtin ? '' : ' (Custom)');
      sel.appendChild(opt);
    });
    sel.value = list.some((v) => v.id === prev) ? prev : state.voice.id;
  });
  const isCustom = !state.voice.builtin && state.customPresets.some((v) => v.id === state.voice.id);
  el('deletePresetBtn').classList.toggle('hidden', !isCustom);
}

function loadSceneLineIntoStage(idx: number): void {
  const line = state.sceneLines[idx];
  if (!line) return;
  state.activeLineIndex = idx;
  const found = allVoices().find((v) => v.id === line.voiceId);
  if (found) {
    state.voice = cloneVoice(found);
    applyVoiceSampleIfPresent(found);
  }
  if (line.portrait) state.voice.portrait = line.portrait;
  el<HTMLInputElement>('nameplateInput').value = line.speaker;
  el<HTMLInputElement>('sceneSpeakerInput').value = line.speaker;
  el<HTMLSelectElement>('sceneVoiceSelect').value = line.voiceId;
  el<HTMLInputElement>('sceneDelayInput').value = String(line.delayMs);
  el<HTMLTextAreaElement>('scriptInput').value = line.text;
  syncUI();
}

function renderSceneQueue(): void {
  const list = el('sceneList');
  list.innerHTML = '';
  state.sceneLines.forEach((line, idx) => {
    const item = document.createElement('div');
    item.className = 'scene-item' + (idx === state.activeLineIndex ? ' active' : '');
    const meta = document.createElement('div');
    meta.className = 'scene-meta';
    meta.innerHTML = `<span class="scene-speaker">${idx + 1}. ${escapeHtml(line.speaker)} (${line.delayMs}ms)</span><span class="scene-preview">${escapeHtml(line.text)}</span>`;
    meta.addEventListener('click', () => loadSceneLineIntoStage(idx));

    const actions = document.createElement('div');
    actions.className = 'scene-actions';

    const playOne = makeMiniBtn(
      'Play',
      () => {
        loadSceneLineIntoStage(idx);
        startDialoguePlayback(false);
      },
      'btn-cyan'
    );
    const up = makeMiniBtn('Up', () => {
      if (idx === 0) return;
      [state.sceneLines[idx - 1], state.sceneLines[idx]] = [state.sceneLines[idx], state.sceneLines[idx - 1]];
      state.activeLineIndex = idx - 1;
      renderSceneQueue();
      scheduleDraftSave();
    });
    const down = makeMiniBtn('Dn', () => {
      if (idx >= state.sceneLines.length - 1) return;
      [state.sceneLines[idx + 1], state.sceneLines[idx]] = [state.sceneLines[idx], state.sceneLines[idx + 1]];
      state.activeLineIndex = idx + 1;
      renderSceneQueue();
      scheduleDraftSave();
    });
    const del = makeMiniBtn('Del', () => {
      state.sceneLines.splice(idx, 1);
      state.activeLineIndex = Math.max(0, Math.min(state.activeLineIndex, state.sceneLines.length - 1));
      renderSceneQueue();
      scheduleDraftSave();
    });

    actions.append(playOne, up, down, del);
    item.append(meta, actions);
    list.appendChild(item);
  });
}

function populateSavedScenes(): void {
  const sel = el<HTMLSelectElement>('savedScenesSelect');
  sel.innerHTML = '';
  if (!state.savedScenes.length) {
    const o = document.createElement('option');
    o.value = '';
    o.textContent = 'No saved scenes yet';
    sel.appendChild(o);
    return;
  }
  state.savedScenes.forEach((s) => {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = `${s.name} (${s.lines.length} lines)`;
    sel.appendChild(o);
  });
}

function insertTagAtCursor(tag: string): void {
  const ta = el<HTMLTextAreaElement>('scriptInput');
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const val = ta.value;
  const sel = val.slice(start, end);
  const isWrap = sel.length > 0 && tag !== '[reset]' && !tag.startsWith('[pause:');
  const insertion = isWrap ? `${tag}${sel}[reset]` : tag;
  ta.value = val.slice(0, start) + insertion + val.slice(end);
  ta.focus();
  const pos = start + insertion.length;
  ta.setSelectionRange(pos, pos);
  onScriptInputChanged();
}

function buildCheatsheetUI(): void {
  const top6 = el('cheatTop6Grid');
  const allWrap = el('cheatAllCategories');
  top6.innerHTML = '';
  allWrap.innerHTML = '';

  const flat = TAG_CATEGORIES.flatMap((c) => c.tags);
  const makeRow = (item: { tag: string; desc: string; demo: string }) => {
    const row = document.createElement('div');
    row.className = 'cheat-item';
    row.innerHTML = `<div class="cheat-info"><span class="cheat-code">${escapeHtml(item.tag)}</span><span class="cheat-desc">${escapeHtml(item.desc)}</span></div>`;
    const btns = document.createElement('div');
    btns.className = 'btn-row';
    btns.style.gap = '4px';
    btns.style.flexWrap = 'nowrap';
    const ins = makeMiniBtn('Insert', () => {
      insertTagAtCursor(item.tag);
      closeModal('cheatsheetModal');
      showToast(`Inserted ${item.tag}`);
    });
    const demo = makeMiniBtn(
      'Demo',
      () => {
        closeModal('cheatsheetModal');
        el<HTMLTextAreaElement>('scriptInput').value = item.demo;
        onScriptInputChanged();
        startDialoguePlayback();
      },
      'btn-cyan'
    );
    btns.append(ins, demo);
    row.appendChild(btns);
    return row;
  };

  TOP6_TAGS.forEach((code) => {
    const found = flat.find((t) => t.tag === code);
    if (found) top6.appendChild(makeRow(found));
  });

  TAG_CATEGORIES.forEach((cat) => {
    const sec = document.createElement('div');
    sec.className = 'control-row';
    const h = document.createElement('strong');
    h.style.fontSize = '13px';
    h.style.color = 'var(--accent-cyan)';
    h.textContent = cat.name;
    const grid = document.createElement('div');
    grid.className = 'cheat-grid';
    cat.tags.forEach((t) => grid.appendChild(makeRow(t)));
    sec.append(h, grid);
    allWrap.appendChild(sec);
  });
}

let activeCodePreviewKind: 'godot' | 'unity' | 'json' = 'godot';
function refreshEngineCodePreview(): void {
  const slug = sanitizeSlug(el<HTMLInputElement>('packVoiceSlug').value);
  const box = el('engineCodePreview');
  if (activeCodePreviewKind === 'godot') box.textContent = generateGodotScript(slug);
  else if (activeCodePreviewKind === 'unity') box.textContent = generateUnityScript(state.voice, slug);
  else box.textContent = buildEngineProfileJson(state.voice, slug);
}

function appendMcpLog(line: string): void {
  const box = el('mcpLogBox');
  const ts = new Date().toLocaleTimeString();
  box.textContent += `\n[${ts}] ${line}`;
  box.scrollTop = box.scrollHeight;
}

function pushStudioStateToWs(): void {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
  try {
    state.ws.send(
      JSON.stringify({
        type: 'state_snapshot',
        state: {
          tier: state.tier,
          dialogueFont: state.dialogueFont,
          voice: { ...state.voice, croppedSample: undefined },
          script: getScriptText(),
          sceneLineCount: state.sceneLines.length
        }
      })
    );
  } catch {
    // Ignore socket send errors
  }
}

function onScriptInputChanged(): void {
  const text = getScriptText();
  const err = validateScriptTags(text);
  const warn = el('syntaxWarn');
  warn.textContent = err;
  warn.classList.toggle('hidden', !err);
  state.parsedTokens = parseDialogueScript(text, state.voice.cps || 24);
  state.displayedCount = Math.min(state.displayedCount, state.parsedTokens.length);
  state.scheduleIndex = Math.min(state.scheduleIndex, state.parsedTokens.length);
  if (state.eventQueue.length) {
    state.eventQueue = state.eventQueue.filter((ev) => ev.charIndex <= state.parsedTokens.length);
  }
  el('charCountReadout').textContent = `${state.parsedTokens.length} chars`;
  drawDialogueCanvas(performance.now());
  ensureVisualLoop();
  scheduleDraftSave();
}

/* =====================================================================
   FAST READOUT SYNC VS FULL DOM SYNC
   ===================================================================== */
function syncControlsOnly(): void {
  const v = state.voice;

  const pitchNorm =
    v.sourceType === 'sample'
      ? Math.round((((v.detuneCents || 0) + 1200) / 2400) * 100)
      : Math.round((Math.log(Math.max(60, v.baseFreq) / 60) / Math.log(1400 / 60)) * 100);
  el<HTMLInputElement>('easyPitchSlider').value = String(Math.max(0, Math.min(100, pitchNorm)));
  el('easyPitchReadout').textContent = pitchNorm < 33 ? 'Deep' : pitchNorm > 66 ? 'High' : 'Medium';
  el<HTMLInputElement>('easySpeedSlider').value = String(v.cps);
  el('easySpeedReadout').textContent = `${v.cps} cps`;
  el<HTMLInputElement>('easyGritSlider').value = String(v.bitcrush);
  el('easyGritReadout').textContent = `${v.bitcrush}%`;
  const expressVal = Math.min(100, Math.round(v.jitterCents / 1.5));
  el<HTMLInputElement>('easyExpressSlider').value = String(expressVal);
  el('easyExpressReadout').textContent = `${expressVal}%`;
  el('easySampleBox').classList.toggle('hidden', v.sourceType === 'synth');

  (['synth', 'sample', 'hybrid'] as const).forEach((m) => {
    el('src' + m.charAt(0).toUpperCase() + m.slice(1) + 'Btn').classList.toggle('active', v.sourceType === m);
  });
  el('synthModule').classList.toggle('hidden', v.sourceType === 'sample');
  el('sampleModule').classList.toggle('hidden', v.sourceType === 'synth');
  el('hybridMixRow').classList.toggle('hidden', v.sourceType !== 'hybrid');

  el<HTMLSelectElement>('waveSelect').value = v.waveform;
  el<HTMLInputElement>('baseFreqSlider').value = String(v.baseFreq);
  el('baseFreqReadout').textContent = `${Math.round(v.baseFreq)} Hz (${freqToNoteName(v.baseFreq)})`;
  el<HTMLInputElement>('noiseMixSlider').value = String(v.noiseMix);
  el('noiseMixReadout').textContent = `${v.noiseMix}%`;
  el<HTMLSelectElement>('formantSelect').value = v.formant;
  el<HTMLInputElement>('transientMixSlider').value = String(v.transientMix);
  el('transientMixReadout').textContent = `${v.transientMix}%`;

  el<HTMLInputElement>('detuneSlider').value = String(v.detuneCents);
  el('detuneReadout').textContent = `${v.detuneCents} c`;
  el<HTMLInputElement>('jitterSlider').value = String(v.jitterCents);
  el('jitterReadout').textContent = `${v.jitterCents} c`;
  el<HTMLInputElement>('slideSlider').value = String(v.slideCents);
  el('slideReadout').textContent = `${v.slideCents} c`;
  el<HTMLInputElement>('durationSlider').value = String(v.durationMs);
  el('durationReadout').textContent = `${v.durationMs} ms`;
  el<HTMLInputElement>('bitcrushSlider').value = String(v.bitcrush);
  el('bitcrushReadout').textContent = `${v.bitcrush}%`;
  el<HTMLInputElement>('filterCutoffSlider').value = String(v.filterCutoffHz);
  el('filterCutoffReadout').textContent = `${v.filterCutoffHz} Hz`;
  el<HTMLInputElement>('retroFilterToggle').checked = v.retroFilterOn;
  el<HTMLInputElement>('chokeToggle').checked = v.monophonicChoke;
  el<HTMLInputElement>('autoLoopToggle').checked = v.autoLoopSlice;

  el<HTMLInputElement>('audioSyncToggle').checked = v.expressiveAudioSync;
  el<HTMLSelectElement>('intensitySelect').value = v.expressiveIntensity;
  el<HTMLSelectElement>('pitchModeSelect').value = v.pitchMode;
  el<HTMLSelectElement>('scaleLockSelect').value = v.scaleLock;
  el<HTMLInputElement>('labCpsSlider').value = String(v.cps);
  el('labCpsReadout').textContent = `${v.cps} cps`;
  el<HTMLInputElement>('bleepEverySlider').value = String(v.bleepEveryN);
  el('bleepEveryReadout').textContent = String(v.bleepEveryN);
  el<HTMLInputElement>('punctPauseSlider').value = String(v.punctPauseMs);
  el('punctPauseReadout').textContent = `${v.punctPauseMs} ms`;
  el<HTMLInputElement>('punctProsodyToggle').checked = v.punctProsody;
  el<HTMLSelectElement>('sliceOrderSelect').value = v.sliceOrder;

  drawVibePad();
  drawAllWaveforms();
  updateSampleReadouts();
  if (el('bridgeDrawer').classList.contains('open')) refreshEngineCodePreview();
  scheduleDraftSave();
  pushStudioStateToWs();
}

function syncUI(): void {
  syncControlsOnly();
  populateFontSelect();
  renderEasyPresets();
  renderPortraitTray();
  populateVoiceSelects();
  renderSceneQueue();
  onScriptInputChanged();
  refreshEngineCodePreview();
}

/* =====================================================================
   PROMPT MODAL
   ===================================================================== */
let promptCallback: ((val: string) => void | Promise<void>) | null = null;
function openPromptModal(
  title: string,
  placeholder: string,
  defaultVal: string,
  cb: (val: string) => void | Promise<void>
): void {
  el('promptModalTitle').textContent = title;
  const inp = el<HTMLInputElement>('promptModalInput');
  inp.placeholder = placeholder;
  inp.value = defaultVal || '';
  promptCallback = cb;
  openModal('promptModal');
  window.setTimeout(() => inp.focus(), 40);
}

function confirmPromptModal(): void {
  const val = el<HTMLInputElement>('promptModalInput').value;
  closeModal('promptModal');
  if (promptCallback) {
    const fn = promptCallback;
    promptCallback = null;
    void fn(val);
  }
}

/* =====================================================================
   PERSISTENCE LOADER
   ===================================================================== */
async function loadPersistedData(): Promise<void> {
  const [voices, portraits, scenes, fonts] = await Promise.all([
    dbGetAll<VoiceProfile>('voices'),
    dbGetAll<CustomPortraitRecord>('portraits'),
    dbGetAll<SavedScene>('scenes'),
    dbGetAll<CustomFontRecord>('fonts')
  ]);
  state.customPresets = voices.map(migrateVoiceProfile);
  state.customPortraits = portraits;
  state.savedScenes = scenes;
  state.customFonts = fonts;
  for (const p of portraits) await hydrateCustomPortrait(p);
  for (const f of fonts) {
    try {
      await registerCustomFontFace(f);
    } catch {
      // Ignore corrupt custom font records
    }
  }
  populateSavedScenes();
  populateFontSelect();
}

/* =====================================================================
   BIND ALL EVENTS
   ===================================================================== */
function bindEvents(): void {
  // Tier switcher
  el('tierEasyBtn').addEventListener('click', () => setTier('easy'));
  el('tierCreatorBtn').addEventListener('click', () => setTier('creator'));
  el('tierLabBtn').addEventListener('click', () => setTier('lab'));

  // Undo / Redo & A/B Snapshots
  el('undoBtn').addEventListener('click', doUndo);
  el('redoBtn').addEventListener('click', doRedo);
  el('snapABtn').addEventListener('click', () => switchSnap('A'));
  el('snapBBtn').addEventListener('click', () => switchSnap('B'));
  el('copySnapBtn').addEventListener('click', () => {
    const other = state.activeSnap === 'A' ? 'B' : 'A';
    state.snapshots[other] = cloneVoice(state.voice);
    showToast(`Copied snapshot ${state.activeSnap} to ${other}`);
  });

  function switchSnap(target: 'A' | 'B'): void {
    if (state.activeSnap === target) return;
    state.snapshots[state.activeSnap] = cloneVoice(state.voice);
    state.activeSnap = target;
    if (!state.snapshots[target]) state.snapshots[target] = cloneVoice(state.voice);
    state.voice = cloneVoice(state.snapshots[target]!);
    applyVoiceSampleIfPresent(state.voice);
    el('snapABtn').classList.toggle('active', target === 'A');
    el('snapBBtn').classList.toggle('active', target === 'B');
    el('copySnapBtn').textContent = target === 'A' ? 'Copy A->B' : 'Copy B->A';
    syncUI();
  }

  // Master Volume
  el<HTMLInputElement>('masterVolSlider').addEventListener('input', (e) => {
    state.masterVolume = Number((e.target as HTMLInputElement).value) / 100;
    const mg = getMasterGain();
    if (mg) mg.gain.value = state.masterVolume;
    scheduleDraftSave();
  });

  // Explain ? Mode
  const toggleExplain = () => {
    state.explainMode = !state.explainMode;
    document.body.classList.toggle('explain-mode', state.explainMode);
    const btn = el('explainToggleBtn');
    btn.textContent = state.explainMode ? 'Explain: On' : 'Explain: Off';
    btn.setAttribute('aria-pressed', String(state.explainMode));
    btn.classList.toggle('btn-cyan', state.explainMode);
  };
  el('explainToggleBtn').addEventListener('click', toggleExplain);
  el('helpToggleExplainBtn').addEventListener('click', () => {
    toggleExplain();
    closeModal('helpModal');
  });

  // Floating ? Popover with Smart Viewport Auto-Flip
  const tipPop = el('tipPopover');
  let activeTipBtn: HTMLButtonElement | null = null;

  const closeTipPopover = () => {
    tipPop.classList.remove('open');
    if (activeTipBtn) {
      activeTipBtn.setAttribute('aria-expanded', 'false');
      activeTipBtn = null;
    }
  };

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>('.tip-btn');
    if (btn && btn.dataset.tip) {
      e.preventDefault();
      e.stopPropagation();
      const info = TIPS[btn.dataset.tip];
      if (!info) return;
      if (activeTipBtn) activeTipBtn.setAttribute('aria-expanded', 'false');
      activeTipBtn = btn;
      btn.setAttribute('aria-expanded', 'true');
      el('tipTitle').textContent = info.title;
      el('tipBody').textContent = info.body;
      el('tipExample').textContent = info.example;

      tipPop.classList.add('open');
      const r = btn.getBoundingClientRect();
      const popW = tipPop.offsetWidth || 290;
      const popH = tipPop.offsetHeight || 160;
      const left = Math.max(12, Math.min(window.innerWidth - popW - 12, r.left - popW / 2 + r.width / 2));
      const top =
        r.bottom + 8 + popH > window.innerHeight - 12
          ? Math.max(12, r.top - popH - 8)
          : r.bottom + 8;
      tipPop.style.left = `${Math.round(left)}px`;
      tipPop.style.top = `${Math.round(top)}px`;
    } else if (!target?.closest('#tipPopover')) {
      closeTipPopover();
    }
  });
  el('tipCloseBtn').addEventListener('click', closeTipPopover);

  // Backdrop click-to-close on all modals and drawers
  document.querySelectorAll<HTMLElement>('.modal-backdrop, .drawer-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        backdrop.classList.remove('open');
        if (backdrop.id === 'promptModal') promptCallback = null;
      }
    });
  });

  // Transport & Dialogue Script
  el('playBtn').addEventListener('click', () => {
    if (state.isPlaying) stopDialoguePlayback();
    else startDialoguePlayback();
  });
  el('auditionBtn').addEventListener('click', () => auditionSingleBleep());
  el('playSceneBtn').addEventListener('click', () => playFullScene());
  el<HTMLInputElement>('typeToTalkToggle').addEventListener('change', (e) => {
    state.typeToTalk = (e.target as HTMLInputElement).checked;
  });
  el<HTMLInputElement>('audioSyncToggle').addEventListener('change', (e) => {
    recordUndoStep();
    state.voice.expressiveAudioSync = (e.target as HTMLInputElement).checked;
    refreshEngineCodePreview();
    scheduleDraftSave();
  });
  el<HTMLSelectElement>('intensitySelect').addEventListener('change', (e) => {
    recordUndoStep();
    state.voice.expressiveIntensity = (e.target as HTMLSelectElement).value as VoiceProfile['expressiveIntensity'];
    refreshEngineCodePreview();
    scheduleDraftSave();
  });
  el('stripTagsBtn').addEventListener('click', () => {
    const ta = el<HTMLTextAreaElement>('scriptInput');
    ta.value = ta.value.replace(/\[[^\]]+\]/g, '');
    onScriptInputChanged();
    showToast('Stripped all bracket tags');
  });

  // Side-by-Side Dialogue Coach
  el('openCoachBtn').addEventListener('click', () => {
    if (state.coachOpen) closeDialogueCoach(false);
    else openDialogueCoach(0);
  });
  el('helpOpenCoachBtn').addEventListener('click', () => openDialogueCoach(0));
  el('coachCloseKeepBtn').addEventListener('click', () => closeDialogueCoach(false));
  el('coachCloseRestoreBtn').addEventListener('click', () => closeDialogueCoach(true));
  el('coachTestCheckBtn').addEventListener('click', checkCoachAttempt);
  el('coachTryExampleBtn').addEventListener('click', () => {
    const lesson = COACH_LESSONS[state.coachIndex];
    el<HTMLTextAreaElement>('scriptInput').value = lesson.example;
    onScriptInputChanged();
    checkCoachAttempt();
  });
  el('coachPrevBtn').addEventListener('click', () => {
    if (state.coachIndex > 0) {
      state.coachIndex--;
      renderCoachLesson(true);
    }
  });
  el('coachNextBtn').addEventListener('click', () => {
    if (state.coachIndex < COACH_LESSONS.length - 1) {
      state.coachIndex++;
      renderCoachLesson(true);
    } else {
      closeDialogueCoach(false);
      showToast('Dialogue coach completed!');
    }
  });

  // Dialogue text input + live tag-aware Type-to-Talk
  el<HTMLTextAreaElement>('scriptInput').addEventListener('input', (e) => {
    onScriptInputChanged();
    const ie = e as InputEvent;
    const data = ie.data;
    if (state.typeToTalk && !state.isPlaying && data && data.length === 1 && !/\s/.test(data) && data !== '[' && data !== ']') {
      const ta = el<HTMLTextAreaElement>('scriptInput');
      const ctx = ensureAudioContext();
      const mg = getMasterGain();
      if (!mg) return;
      const tagCtx = getActiveTagContextAt(ta.value, ta.selectionStart, state.voice.cps || 24);
      const { cents, moodDelta } = computeCharPitchCents(data, tagCtx, state.bleepPlayedCount++, state.voice);
      scheduleBleepOnContext(ctx, mg, ctx.currentTime + 0.005, state.voice, {
        isLive: true,
        cents,
        moodDelta,
        sliceIdx: pickSliceIndex(state.voice)
      });
      state.mouthOpenUntil = performance.now() + Math.max(70, state.voice.durationMs * moodDelta.durationMult);
      state.hopUntil = performance.now() + 75;
      drawDialogueCanvas(performance.now());
      ensureVisualLoop();
      markTourAction('play');
    }
  });

  document.querySelectorAll<HTMLButtonElement>('.quick-tag').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tag) insertTagAtCursor(btn.dataset.tag);
    });
  });

  // Dialogue Font Selection & Custom Font Upload
  el<HTMLSelectElement>('dialogueFontSelect').addEventListener('change', (e) => {
    state.dialogueFont = (e.target as HTMLSelectElement).value;
    populateFontSelect();
    const spec = resolveDialogueFont(state.dialogueFont, state.customFonts);
    if (document.fonts && typeof document.fonts.load === 'function') {
      void document.fonts.load(`${spec.weight} 24px ${spec.family}`).then(() => {
        drawDialogueCanvas(performance.now());
      });
    }
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });
  el('uploadFontBtn').addEventListener('click', () => el('customFontInput').click());
  el<HTMLInputElement>('customFontInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) return;
    try {
      const dataUrl = await readFontFileAsDataUrl(f);
      const cleanName = f.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Custom Font';
      const id = 'font_' + Date.now();
      const rec: CustomFontRecord = {
        id,
        name: cleanName,
        family: `BleepCustom_${id}`,
        dataUrl
      };
      await registerCustomFontFace(rec);
      await dbPut('fonts', rec);
      state.customFonts.push(rec);
      state.dialogueFont = rec.id;
      populateFontSelect();
      drawDialogueCanvas(performance.now());
      scheduleDraftSave();
      showToast(`Loaded dialogue font: ${cleanName}`);
    } catch {
      showToast('Could not load font file. Try a .ttf, .otf, .woff, or .woff2 file.');
    }
  });
  el('deleteFontBtn').addEventListener('click', async () => {
    const id = state.dialogueFont;
    if (!state.customFonts.some((f) => f.id === id)) return;
    await dbDel('fonts', id);
    state.customFonts = state.customFonts.filter((f) => f.id !== id);
    state.dialogueFont = DEFAULT_DIALOGUE_FONT_ID;
    populateFontSelect();
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
    showToast('Removed custom dialogue font');
  });

  // Stage styling & Portrait Tray
  el<HTMLSelectElement>('boxSkinSelect').addEventListener('change', (e) => {
    state.boxSkin = (e.target as HTMLSelectElement).value as BoxSkinKey;
    const sk = BOX_SKINS[state.boxSkin];
    state.customTextColor = sk.text;
    state.customBorderColor = sk.border;
    el<HTMLInputElement>('customTextColor').value = sk.text;
    el<HTMLInputElement>('customBorderColor').value = sk.border;
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });
  el<HTMLSelectElement>('bgModeSelect').addEventListener('change', (e) => {
    state.captureBg = (e.target as HTMLSelectElement).value as CaptureBgMode;
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });
  el<HTMLInputElement>('nameplateInput').addEventListener('input', () => {
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });
  el<HTMLInputElement>('customTextColor').addEventListener('input', (e) => {
    state.customTextColor = (e.target as HTMLInputElement).value;
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });
  el<HTMLInputElement>('customBorderColor').addEventListener('input', (e) => {
    state.customBorderColor = (e.target as HTMLInputElement).value;
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });
  el<HTMLInputElement>('autoPixelateToggle').addEventListener('change', (e) => {
    state.autoPixelate = (e.target as HTMLInputElement).checked;
    drawDialogueCanvas(performance.now());
  });
  el<HTMLInputElement>('talkHopToggle').addEventListener('change', (e) => {
    state.talkHop = (e.target as HTMLInputElement).checked;
  });
  el('noPortraitBtn').addEventListener('click', () => {
    state.voice.portrait = 'none';
    renderPortraitTray();
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
  });

  el('uploadIdleBtn').addEventListener('click', () => el('idlePortraitInput').click());
  el('uploadTalkBtn').addEventListener('click', () => {
    if (!state.customPortraits.some((p) => p.id === state.voice.portrait)) {
      showToast('Select or upload a custom Idle portrait first.');
      return;
    }
    el('talkPortraitInput').click();
  });
  el<HTMLInputElement>('idlePortraitInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) return;
    const dataUrl = await downscaleImageToDataUrl(f, 96);
    const rec: CustomPortraitRecord = {
      id: 'p_' + Date.now(),
      name: f.name.replace(/\.[^.]+$/, ''),
      idleDataUrl: dataUrl,
      talkDataUrl: null
    };
    await dbPut('portraits', rec);
    await hydrateCustomPortrait(rec);
    state.customPortraits.push(rec);
    state.voice.portrait = rec.id;
    renderPortraitTray();
    drawDialogueCanvas(performance.now());
    scheduleDraftSave();
    showToast('Portrait saved to reusable Portrait Tray');
  });
  el<HTMLInputElement>('talkPortraitInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    const rec = state.customPortraits.find((p) => p.id === state.voice.portrait);
    if (!f || !rec) return;
    rec.talkDataUrl = await downscaleImageToDataUrl(f, 96);
    await dbPut('portraits', rec);
    await hydrateCustomPortrait(rec);
    renderPortraitTray();
    showToast('Mouth-open talk frame attached!');
  });

  // 2D Vibe Pad dragging (works in all tiers; controls baseFreq in Synth/Hybrid and detuneCents in Sample)
  const pad = el<HTMLCanvasElement>('vibePadCanvas');
  let draggingPad = false;
  let lastPadPreview = 0;
  const applyPad = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    const xNorm = Math.max(0, Math.min(1, (e.clientX - r.left - 18) / Math.max(1, r.width - 36)));
    const yNorm = Math.max(0, Math.min(1, (e.clientY - r.top - 22) / Math.max(1, r.height - 44)));
    state.voice.bitcrush = Math.round(xNorm * 100);
    if (state.voice.sourceType === 'sample') {
      state.voice.detuneCents = Math.round(((1 - yNorm) * 2400 - 1200) / 10) * 10;
    } else {
      state.voice.baseFreq = Math.round(60 * Math.pow(1400 / 60, 1 - yNorm));
    }
    syncControlsOnly();
    const now = performance.now();
    if (now - lastPadPreview > 110) {
      lastPadPreview = now;
      auditionSingleBleep();
    }
    markTourAction('vibe');
  };
  pad.addEventListener('pointerdown', (e) => {
    recordUndoStep();
    draggingPad = true;
    pad.setPointerCapture(e.pointerId);
    applyPad(e);
  });
  pad.addEventListener('pointermove', (e) => {
    if (draggingPad) applyPad(e);
  });
  pad.addEventListener('pointerup', () => {
    draggingPad = false;
    syncControlsOnly();
  });

  const attachSliderUndo = (id: string) => {
    const input = el<HTMLInputElement>(id);
    input.addEventListener('pointerdown', () => recordUndoStep());
    input.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
        recordUndoStep();
      }
    });
  };

  // Beginner 4 sliders & Steal Voice
  ['easyPitchSlider', 'easySpeedSlider', 'easyGritSlider', 'easyExpressSlider'].forEach(attachSliderUndo);
  el<HTMLInputElement>('easyPitchSlider').addEventListener('input', (e) => {
    const norm = Number((e.target as HTMLInputElement).value) / 100;
    if (state.voice.sourceType === 'sample') {
      state.voice.detuneCents = Math.round((norm * 2400 - 1200) / 10) * 10;
    } else {
      state.voice.baseFreq = Math.round(60 * Math.pow(1400 / 60, norm));
    }
    syncControlsOnly();
  });
  el<HTMLInputElement>('easySpeedSlider').addEventListener('input', (e) => {
    state.voice.cps = Number((e.target as HTMLInputElement).value);
    syncControlsOnly();
  });
  el<HTMLInputElement>('easyGritSlider').addEventListener('input', (e) => {
    state.voice.bitcrush = Number((e.target as HTMLInputElement).value);
    syncControlsOnly();
  });
  el<HTMLInputElement>('easyExpressSlider').addEventListener('input', (e) => {
    state.voice.jitterCents = Math.round(Number((e.target as HTMLInputElement).value) * 1.5);
    syncControlsOnly();
  });

  el('stealFileBtn').addEventListener('click', () => el('stealAudioInput').click());
  el('stealMicBtn').addEventListener('click', () => void recordMicClip(true));
  el<HTMLInputElement>('stealAudioInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) return;
    try {
      const dec = await ensureAudioContext().decodeAudioData(await f.arrayBuffer());
      await handleStealVoiceBuffer(dec, f.name.replace(/\.[^.]+$/, ''));
    } catch {
      showToast('Unsupported audio file.');
    }
  });

  // Source Mode tabs
  (['synth', 'sample', 'hybrid'] as const).forEach((m) => {
    el('src' + m.charAt(0).toUpperCase() + m.slice(1) + 'Btn').addEventListener('click', () => {
      recordUndoStep();
      state.voice.sourceType = m;
      if (m !== 'synth' && !state.sampleBuffer) buildStarterSample(state.voice.starterKey || 'vocalVowels');
      syncUI();
    });
  });

  function bindRange<K extends keyof VoiceProfile>(id: string, key: K): void {
    attachSliderUndo(id);
    el<HTMLInputElement>(id).addEventListener('input', (e) => {
      (state.voice[key] as unknown) = Number((e.target as HTMLInputElement).value);
      syncControlsOnly();
    });
  }

  function bindSelect<K extends keyof VoiceProfile>(id: string, key: K): void {
    el<HTMLSelectElement>(id).addEventListener('change', (e) => {
      recordUndoStep();
      (state.voice[key] as unknown) = (e.target as HTMLSelectElement).value;
      syncControlsOnly();
    });
  }

  function bindCheck<K extends keyof VoiceProfile>(id: string, key: K): void {
    el<HTMLInputElement>(id).addEventListener('change', (e) => {
      recordUndoStep();
      (state.voice[key] as unknown) = (e.target as HTMLInputElement).checked;
      syncControlsOnly();
    });
  }

  bindSelect('waveSelect', 'waveform');
  bindRange('baseFreqSlider', 'baseFreq');
  bindRange('noiseMixSlider', 'noiseMix');
  bindSelect('formantSelect', 'formant');
  bindRange('transientMixSlider', 'transientMix');
  bindRange('detuneSlider', 'detuneCents');
  bindRange('jitterSlider', 'jitterCents');
  bindRange('slideSlider', 'slideCents');
  bindRange('durationSlider', 'durationMs');
  bindRange('bitcrushSlider', 'bitcrush');
  bindRange('filterCutoffSlider', 'filterCutoffHz');
  bindCheck('retroFilterToggle', 'retroFilterOn');
  bindCheck('chokeToggle', 'monophonicChoke');
  bindCheck('autoLoopToggle', 'autoLoopSlice');
  bindSelect('pitchModeSelect', 'pitchMode');
  bindSelect('scaleLockSelect', 'scaleLock');
  bindRange('labCpsSlider', 'cps');
  bindRange('bleepEverySlider', 'bleepEveryN');
  bindRange('punctPauseSlider', 'punctPauseMs');
  bindCheck('punctProsodyToggle', 'punctProsody');
  bindSelect('sliceOrderSelect', 'sliceOrder');

  // Mutate Voice (+/- 15%)
  el('mutateVoiceBtn').addEventListener('click', () => {
    recordUndoStep();
    const randFactor = () => 0.85 + Math.random() * 0.3;
    state.voice.baseFreq = Math.max(60, Math.min(1400, Math.round(state.voice.baseFreq * randFactor())));
    state.voice.cps = Math.max(8, Math.min(48, Math.round(state.voice.cps * randFactor())));
    state.voice.durationMs = Math.max(25, Math.min(200, Math.round(state.voice.durationMs * randFactor())));
    const waves: WaveformType[] = ['pulse50', 'pulse25', 'pulse125', 'triangle', 'sawtooth'];
    if (Math.random() > 0.5) state.voice.waveform = waves[Math.floor(Math.random() * waves.length)];
    syncControlsOnly();
    auditionSingleBleep();
    showToast('Voice mutated (+/-15%)');
  });

  // Creator Slicer actions
  el('creatorUploadBtn').addEventListener('click', () => el('audioFileInput').click());
  el('creatorMicBtn').addEventListener('click', () => void recordMicClip(false));
  el<HTMLSelectElement>('starterPackSelect').addEventListener('change', (e) => {
    const key = (e.target as HTMLSelectElement).value as StarterPackKey;
    state.voice.starterKey = key;
    buildStarterSample(key);
    auditionSingleBleep();
  });
  el<HTMLInputElement>('audioFileInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) return;
    try {
      const dec = await ensureAudioContext().decodeAudioData(await f.arrayBuffer());
      setSampleBuffer(dec, f.name.replace(/\.[^.]+$/, ''), true);
      auditionSingleBleep();
      showToast(`Loaded ${f.name}`);
    } catch {
      showToast('Could not decode audio file.');
    }
  });

  const dz = el('dropZone');
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', async (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    try {
      const dec = await ensureAudioContext().decodeAudioData(await f.arrayBuffer());
      setSampleBuffer(dec, f.name.replace(/\.[^.]+$/, ''), true);
      auditionSingleBleep();
    } catch {
      showToast('Dropped file could not be decoded.');
    }
  });

  el('autoFindBtn').addEventListener('click', () => {
    state.detectedPins = detectCandidatePins(state.sampleBuffer, state.snapZeroCrossing);
    if (state.detectedPins.length) {
      state.slices[state.activeSliceIndex] = {
        start: state.detectedPins[0].start,
        end: state.detectedPins[0].end
      };
      drawAllWaveforms();
      updateSampleReadouts();
      auditionSingleBleep();
      showToast(`Found ${state.detectedPins.length} clickable bleep pins on waveform`);
      markTourAction('slice');
    } else {
      showToast('No strong peaks detected in audio.');
    }
  });
  el('hearContextBtn').addEventListener('click', playSliceContext1s);
  el('normBufBtn').addEventListener('click', () => {
    if (!state.sampleBuffer) return;
    normalizeBufferInPlace(state.sampleBuffer);
    drawAllWaveforms();
    auditionSingleBleep();
    showToast('Source sample peak-normalized');
  });
  el('revBufBtn').addEventListener('click', () => {
    if (!state.sampleBuffer) return;
    reverseBufferInPlace(state.sampleBuffer);
    drawAllWaveforms();
    auditionSingleBleep();
    showToast('Source sample reversed');
  });
  el('zoomInBtn').addEventListener('click', () => {
    state.zoom = Math.min(24, state.zoom * 1.5);
    drawAllWaveforms();
    updateSampleReadouts();
  });
  el('zoomOutBtn').addEventListener('click', () => {
    state.zoom = Math.max(1, state.zoom / 1.5);
    state.pan = Math.min(state.pan, state.sampleBuffer ? state.sampleBuffer.duration * (1 - 1 / state.zoom) : 0);
    drawAllWaveforms();
    updateSampleReadouts();
  });
  el<HTMLInputElement>('windowScrubToggle').addEventListener('change', (e) => {
    state.windowScrubLock = (e.target as HTMLInputElement).checked;
  });
  el<HTMLInputElement>('zeroCrossToggle').addEventListener('change', (e) => {
    state.snapZeroCrossing = (e.target as HTMLInputElement).checked;
  });

  const waveCallbacks = {
    onReadout: updateSampleReadouts,
    onAudition: (idx: number) => auditionSingleBleep(idx),
    onSliceTouched: () => markTourAction('slice')
  };
  attachWaveformInteractions(el<HTMLCanvasElement>('creatorWaveformCanvas'), waveCallbacks);
  attachWaveformInteractions(el<HTMLCanvasElement>('easyWaveformCanvas'), waveCallbacks);

  // Scene Queue Controls
  el('addSceneLineBtn').addEventListener('click', () => {
    state.sceneLines.push({
      id: 'l_' + Date.now(),
      speaker: el<HTMLInputElement>('sceneSpeakerInput').value || state.voice.name,
      voiceId: el<HTMLSelectElement>('sceneVoiceSelect').value || state.voice.id,
      portrait: state.voice.portrait,
      delayMs: parseInt(el<HTMLInputElement>('sceneDelayInput').value, 10) || 350,
      text: getScriptText() || 'New dialogue line...'
    });
    state.activeLineIndex = state.sceneLines.length - 1;
    renderSceneQueue();
    scheduleDraftSave();
    showToast('Line added to Scene Queue');
    markTourAction('scene');
  });

  el('updateSceneLineBtn').addEventListener('click', () => {
    const cur = state.sceneLines[state.activeLineIndex];
    if (!cur) {
      showToast('Select or add a scene line first.');
      return;
    }
    cur.speaker = el<HTMLInputElement>('sceneSpeakerInput').value || state.voice.name;
    cur.voiceId = el<HTMLSelectElement>('sceneVoiceSelect').value || state.voice.id;
    cur.portrait = state.voice.portrait;
    cur.delayMs = Math.max(0, parseInt(el<HTMLInputElement>('sceneDelayInput').value, 10) || 0);
    cur.text = getScriptText();
    renderSceneQueue();
    scheduleDraftSave();
    showToast(`Updated line ${state.activeLineIndex + 1}`);
  });

  el('dupSceneLineBtn').addEventListener('click', () => {
    const cur = state.sceneLines[state.activeLineIndex];
    if (!cur) return;
    state.sceneLines.splice(state.activeLineIndex + 1, 0, { ...cur, id: 'l_' + Date.now() });
    state.activeLineIndex++;
    renderSceneQueue();
    scheduleDraftSave();
  });

  el('saveSceneBtn').addEventListener('click', () => {
    openPromptModal('Save multi-speaker scene', 'Scene title', 'Boss Intro', async (name) => {
      if (!name.trim()) return;
      const rec: SavedScene = {
        id: 'sc_' + Date.now(),
        name: name.trim(),
        lines: JSON.parse(JSON.stringify(state.sceneLines))
      };
      await dbPut('scenes', rec);
      state.savedScenes.push(rec);
      populateSavedScenes();
      showToast('Scene saved locally');
    });
  });

  el('loadSavedSceneBtn').addEventListener('click', () => {
    const id = el<HTMLSelectElement>('savedScenesSelect').value;
    const sc = state.savedScenes.find((s) => s.id === id);
    if (!sc) return;
    state.sceneLines = JSON.parse(JSON.stringify(sc.lines));
    state.activeLineIndex = 0;
    renderSceneQueue();
    if (state.sceneLines.length) loadSceneLineIntoStage(0);
    scheduleDraftSave();
    showToast(`Loaded scene: ${sc.name}`);
  });

  el('exportSceneJsonBtn').addEventListener('click', () => {
    triggerDownload(
      JSON.stringify({ schemaVersion: 3, lines: state.sceneLines }, null, 2),
      '8bleep_scene.json',
      'application/json'
    );
  });

  el('importSceneJsonBtn').addEventListener('click', () => el('importSceneJsonInput').click());
  el<HTMLInputElement>('importSceneJsonInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as { lines?: unknown };
      if (Array.isArray(data.lines)) {
        state.sceneLines = data.lines
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `l_${Date.now()}_${idx}`,
            speaker: typeof item.speaker === 'string' && item.speaker ? item.speaker : state.voice.name,
            voiceId: typeof item.voiceId === 'string' && item.voiceId ? item.voiceId : state.voice.id,
            portrait: typeof item.portrait === 'string' && item.portrait ? item.portrait : state.voice.portrait,
            delayMs: Math.max(0, Number.isFinite(Number(item.delayMs)) ? Math.round(Number(item.delayMs)) : 350),
            text: typeof item.text === 'string' ? item.text : ''
          }));
        state.activeLineIndex = 0;
        renderSceneQueue();
        scheduleDraftSave();
        showToast('Imported scene JSON');
      }
    } catch {
      showToast('Invalid scene JSON file.');
    }
  });

  // Voice Manager & Cast Packs
  el<HTMLSelectElement>('labPresetSelect').addEventListener('change', (e) => {
    const found = allVoices().find((v) => v.id === (e.target as HTMLSelectElement).value);
    if (!found) return;
    recordUndoStep();
    state.voice = cloneVoice(found);
    applyVoiceSampleIfPresent(found);
    syncUI();
  });

  el('savePresetBtn').addEventListener('click', () => {
    openPromptModal('Save custom voice', 'Character voice name', state.voice.name, async (name) => {
      if (!name.trim()) return;
      const rec = cloneVoice(state.voice);
      rec.id = 'v_' + Date.now();
      rec.name = name.trim();
      rec.builtin = false;
      if (rec.sourceType !== 'synth' && state.sampleBuffer) {
        rec.croppedSample = cropBufferToSlices(state.sampleBuffer, state.slices);
      }
      await dbPut('voices', rec);
      state.customPresets.push(rec);
      state.voice = cloneVoice(rec);
      syncUI();
      showToast(`Saved voice: ${rec.name}`);
    });
  });

  el('deletePresetBtn').addEventListener('click', async () => {
    const id = state.voice.id;
    await dbDel('voices', id);
    state.customPresets = state.customPresets.filter((v) => v.id !== id);
    state.voice = cloneVoice(BUILTIN_PRESETS[0]);
    syncUI();
    showToast('Deleted custom voice');
  });

  el('copyVoiceCodeBtn').addEventListener('click', () => {
    void copyTextSafe(encodeVoiceShareCode(state.voice), 'Copied shareable voice code');
  });

  el('pasteVoiceCodeBtn').addEventListener('click', () => {
    openPromptModal('Paste voice share code', 'Base64 voice code...', '', (code) => {
      try {
        const parsed = decodeVoiceShareCode(code);
        recordUndoStep();
        state.voice = parsed;
        applyVoiceSampleIfPresent(state.voice);
        syncUI();
        showToast('Loaded voice from share code');
      } catch {
        showToast('Invalid voice share code.');
      }
    });
  });

  el('exportCastPackBtn').addEventListener('click', () => {
    const pack = {
      schemaVersion: 3,
      exportedAt: new Date().toISOString(),
      voices: state.customPresets,
      portraits: state.customPortraits,
      scenes: state.savedScenes
    };
    triggerDownload(JSON.stringify(pack, null, 2), 'cast.bleeppack.json', 'application/json');
    showToast('Exported Cast Pack (.bleeppack.json)');
  });

  el('importCastPackBtn').addEventListener('click', () => el('importCastPackInput').click());
  el<HTMLInputElement>('importCastPackInput').addEventListener('change', async (e) => {
    const inp = e.target as HTMLInputElement;
    const f = inp.files?.[0];
    inp.value = '';
    if (!f) return;
    try {
      const pack = JSON.parse(await f.text()) as {
        voices?: unknown[];
        portraits?: CustomPortraitRecord[];
        scenes?: SavedScene[];
      };
      if (Array.isArray(pack.voices)) {
        for (const v of pack.voices) await dbPut('voices', migrateVoiceProfile(v));
      }
      if (Array.isArray(pack.portraits)) {
        for (const p of pack.portraits) {
          await dbPut('portraits', p);
          await hydrateCustomPortrait(p);
        }
      }
      if (Array.isArray(pack.scenes)) {
        for (const s of pack.scenes) await dbPut('scenes', s);
      }
      await loadPersistedData();
      syncUI();
      showToast('Cast Pack imported!');
    } catch {
      showToast('Could not parse Cast Pack file.');
    }
  });

  // Modals: Welcome, Cheatsheet, Video, Help, Prompt
  let selectedWelcomeTier: WorkspaceTier = 'easy';
  document.querySelectorAll<HTMLButtonElement>('.welcome-tier').forEach((card) => {
    card.addEventListener('click', () => {
      selectedWelcomeTier = (card.dataset.wtier as WorkspaceTier) || 'easy';
      document.querySelectorAll('.welcome-tier').forEach((c) => c.classList.toggle('active', c === card));
    });
  });
  const finishWelcome = (runGuide: boolean) => {
    if (el<HTMLInputElement>('welcomeDontShow').checked) localStorage.setItem('bf_hide_welcome', '1');
    closeModal('welcomeModal');
    setTier(selectedWelcomeTier, true);
    if (runGuide) startTour(selectedWelcomeTier);
  };
  el('skipWelcomeBtn').addEventListener('click', () => finishWelcome(false));
  el('startWelcomeBtn').addEventListener('click', () => finishWelcome(el<HTMLInputElement>('welcomeRunGuide').checked));

  el('cheatsheetBtn').addEventListener('click', () => {
    const allWrap = el('cheatAllCategories');
    const btn = el('toggleAllMoodsBtn');
    const collapse = state.tier === 'easy';
    allWrap.classList.toggle('hidden', collapse);
    btn.textContent = collapse ? 'Show all moods and FX' : 'Hide extra moods and FX';
    openModal('cheatsheetModal');
    markTourAction('cheat');
  });
  el('closeCheatBtn').addEventListener('click', () => closeModal('cheatsheetModal'));
  el('toggleAllMoodsBtn').addEventListener('click', () => {
    const hidden = el('cheatAllCategories').classList.toggle('hidden');
    el('toggleAllMoodsBtn').textContent = hidden ? 'Show all moods and FX' : 'Hide extra moods and FX';
  });

  el('openVideoBtn').addEventListener('click', () => openModal('videoModal'));
  el('closeVideoBtn').addEventListener('click', () => closeModal('videoModal'));
  el('startVideoRecBtn').addEventListener('click', startWebmVideoCapture);

  el('helpBtn').addEventListener('click', () => openModal('helpModal'));
  el('closeHelpBtn').addEventListener('click', () => closeModal('helpModal'));
  el('launchEasyGuideBtn').addEventListener('click', () => startTour('easy'));
  el('launchCreatorGuideBtn').addEventListener('click', () => startTour('creator'));
  el('launchLabGuideBtn').addEventListener('click', () => startTour('lab'));
  el('helpOpenCheatBtn').addEventListener('click', () => {
    closeModal('helpModal');
    el('cheatsheetBtn').click();
  });
  el('helpShowWelcomeBtn').addEventListener('click', () => {
    closeModal('helpModal');
    openModal('welcomeModal');
  });
  const getCurrentBugContext = (): BugReportContext => {
    const desktop = (window as unknown as { eightbleepDesktop?: { isDesktop?: boolean; platform?: string } }).eightbleepDesktop;
    return {
      isDesktop: Boolean(desktop?.isDesktop),
      platform: desktop?.platform || navigator.platform || 'unknown',
      tier: state.tier,
      sourceType: state.voice.sourceType,
      sampleRate: getAudioContext()?.sampleRate ?? null,
      userAgent: navigator.userAgent
    };
  };

  el('reportBugBtn').addEventListener('click', () => {
    const url = buildBugReportUrl(getCurrentBugContext());
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast('Opened pre-filled bug report on GitHub');
  });

  el('copyDebugInfoBtn').addEventListener('click', async () => {
    const info = buildDebugInfoText(getCurrentBugContext());
    try {
      await navigator.clipboard.writeText(info);
      showToast('Debug info copied to clipboard');
    } catch {
      showToast('Could not access clipboard');
    }
  });

  el('resetDraftBtn').addEventListener('click', () => {
    stopDialoguePlayback();
    clearWorkspaceDraft();
    resetAllCollapsedPanels();
    state.voice = cloneVoice(BUILTIN_PRESETS[0]);
    state.masterVolume = 0.7;
    const mg = getMasterGain();
    if (mg) mg.gain.value = state.masterVolume;
    el<HTMLInputElement>('masterVolSlider').value = '70';
    state.boxSkin = 'classic';
    state.dialogueFont = DEFAULT_DIALOGUE_FONT_ID;
    state.customTextColor = BOX_SKINS.classic.text;
    state.customBorderColor = BOX_SKINS.classic.border;
    state.captureBg = 'theme';
    el<HTMLSelectElement>('boxSkinSelect').value = 'classic';
    el<HTMLSelectElement>('bgModeSelect').value = 'theme';
    el<HTMLInputElement>('customTextColor').value = BOX_SKINS.classic.text;
    el<HTMLInputElement>('customBorderColor').value = BOX_SKINS.classic.border;
    el<HTMLInputElement>('nameplateInput').value = 'Skeleton';
    el<HTMLTextAreaElement>('scriptInput').value = BUILTIN_PRESETS[0].sampleLine || '';
    closeModal('helpModal');
    syncUI();
    showToast('Studio draft reset to defaults');
  });

  el('promptModalCancel').addEventListener('click', () => {
    promptCallback = null;
    closeModal('promptModal');
  });
  el('promptModalConfirm').addEventListener('click', confirmPromptModal);
  el<HTMLInputElement>('promptModalInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmPromptModal();
    }
  });

  // Tour & Tier Nudge controls
  el('tourSkipBtn').addEventListener('click', endTour);
  el('tourBackBtn').addEventListener('click', () => {
    state.tourStep--;
    renderTourStep();
  });
  el('tourNextBtn').addEventListener('click', () => {
    state.tourStep++;
    renderTourStep();
  });
  el('nudgeDismissBtn').addEventListener('click', hideNudgeToast);
  el('nudgeStartBtn').addEventListener('click', () => {
    if (pendingNudgeTier) startTour(pendingNudgeTier);
  });

  // Engine Bridge Drawer
  el('openBridgeBtn').addEventListener('click', () => {
    openModal('bridgeDrawer');
    refreshEngineCodePreview();
    markTourAction('bridge');
  });
  el('closeBridgeBtn').addEventListener('click', () => closeModal('bridgeDrawer'));
  document.querySelectorAll<HTMLButtonElement>('.bridge-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      document.querySelectorAll('.bridge-tab').forEach((t) => t.classList.toggle('active', t === tab));
      (['wav', 'engines', 'sync', 'mcp'] as const).forEach((k) => {
        el('bridgeTab' + k.charAt(0).toUpperCase() + k.slice(1)).classList.toggle('hidden', k !== target);
      });
    });
  });

  // WAV & Batch exports
  el('expSingleWavBtn').addEventListener('click', async () => {
    const { sampleRate, bitDepth } = getExportSettings();
    const wav = await renderOfflineBleepWav(state.voice, sampleRate, bitDepth, 0, state.activeSliceIndex);
    triggerDownload(wav, `${sanitizeSlug(state.voice.name, 'voice')}_bleep.wav`, 'audio/wav');
    showToast('Exported single normalized WAV bleep');
  });

  el('expDialogueWavBtn').addEventListener('click', async () => {
    const { sampleRate, bitDepth } = getExportSettings();
    const wav = await renderOfflineDialogueWav(getScriptText(), state.voice, sampleRate, bitDepth);
    triggerDownload(wav, `${sanitizeSlug(state.voice.name, 'voice')}_dialogue.wav`, 'audio/wav');
    showToast('Exported full dialogue WAV');
  });

  el('expFullSceneWavBtn').addEventListener('click', async () => {
    if (!state.sceneLines.length) {
      showToast('Add at least one line to the Scene Queue first.');
      return;
    }
    const { sampleRate, bitDepth } = getExportSettings();
    const wav = await renderOfflineSceneWav(state.sceneLines, sampleRate, bitDepth);
    triggerDownload(wav, '8bleep_full_scene.wav', 'audio/wav');
    showToast(`Exported ${state.sceneLines.length}-line multi-speaker scene WAV`);
  });

  el('expRoundRobinBtn').addEventListener('click', async () => {
    const offsets = [-120, -60, 0, 50, 100, 160];
    const slug = sanitizeSlug(el<HTMLInputElement>('packVoiceSlug').value, 'voice');
    const { sampleRate, bitDepth } = getExportSettings();
    const files: Array<{ name: string; data: Uint8Array | string }> = [];
    for (let i = 0; i < offsets.length; i++) {
      const wav = await renderOfflineBleepWav(
        state.voice,
        sampleRate,
        bitDepth,
        offsets[i],
        i % Math.max(1, state.slices.length)
      );
      files.push({ name: `${slug}_var_${i + 1}.wav`, data: wav });
    }
    files.push({ name: 'voice_profile.json', data: buildEngineProfileJson(state.voice, slug) });
    triggerDownload(buildZipBlob(files), `${slug}_round_robin_pack.zip`, 'application/zip');
    showToast('Exported 6-WAV round-robin ZIP pack');
  });

  // Godot 4 & Unity Packs
  el<HTMLInputElement>('packVoiceSlug').addEventListener('input', refreshEngineCodePreview);
  document.querySelectorAll<HTMLButtonElement>('.preview-code-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCodePreviewKind = (btn.dataset.kind as 'godot' | 'unity' | 'json') || 'godot';
      document.querySelectorAll('.preview-code-btn').forEach((b) => b.classList.toggle('btn-cyan', b === btn));
      refreshEngineCodePreview();
    });
  });

  async function downloadEnginePack(engine: 'godot' | 'unity'): Promise<void> {
    const slug = sanitizeSlug(el<HTMLInputElement>('packVoiceSlug').value);
    const { sampleRate, bitDepth } = getExportSettings();
    const wav = await renderOfflineBleepWav(state.voice, sampleRate, bitDepth, 0, 0);
    const files = [
      { name: `${slug}/${slug}_bleep_0.wav`, data: wav },
      { name: `${slug}/voice_profile.json`, data: buildEngineProfileJson(state.voice, slug) },
      engine === 'godot'
        ? { name: `${slug}/BleepDialoguePlayer.gd`, data: generateGodotScript(slug) }
        : { name: `${slug}/BleepDialoguePlayer.cs`, data: generateUnityScript(state.voice, slug) }
    ];
    triggerDownload(buildZipBlob(files), `${slug}_${engine}_pack.zip`, 'application/zip');
    showToast(`Exported ${engine === 'godot' ? 'Godot 4' : 'Unity TMP'} pack!`);
  }
  el('downloadGodotPackBtn').addEventListener('click', () => void downloadEnginePack('godot'));
  el('downloadUnityPackBtn').addEventListener('click', () => void downloadEnginePack('unity'));

  // Direct Project Folder Sync
  const winWithPicker = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof winWithPicker.showDirectoryPicker !== 'function') {
    el('fsApiWarning').classList.remove('hidden');
    el<HTMLButtonElement>('linkFolderBtn').disabled = true;
  }
  el('linkFolderBtn').addEventListener('click', async () => {
    if (typeof winWithPicker.showDirectoryPicker !== 'function') return;
    try {
      state.linkedDirHandle = await winWithPicker.showDirectoryPicker({ mode: 'readwrite' });
      el('linkedFolderName').textContent = state.linkedDirHandle.name;
      el<HTMLButtonElement>('syncNowBtn').disabled = false;
      el('syncLogBox').textContent = `Linked folder: ${state.linkedDirHandle.name}`;
    } catch {
      showToast('Folder selection cancelled.');
    }
  });

  async function runFolderSync(overrideSlug?: string): Promise<void> {
    if (!state.linkedDirHandle) {
      showToast('Link a project folder first, or download a .zip pack.');
      return;
    }
    const slug = sanitizeSlug(overrideSlug || el<HTMLInputElement>('syncSlugInput').value, 'voice');
    const engine = el<HTMLSelectElement>('syncEngineSelect').value;
    const sub = await state.linkedDirHandle.getDirectoryHandle(slug, { create: true });
    const writeFile = async (name: string, data: Uint8Array | string) => {
      const fh = await sub.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(data instanceof Uint8Array ? (data.buffer as ArrayBuffer) : data);
      await w.close();
    };
    const { sampleRate, bitDepth } = getExportSettings();
    const wav = await renderOfflineBleepWav(state.voice, sampleRate, bitDepth, 0, 0);
    await writeFile(`${slug}_bleep_0.wav`, wav);
    await writeFile('voice_profile.json', buildEngineProfileJson(state.voice, slug));
    if (engine === 'godot') await writeFile('BleepDialoguePlayer.gd', generateGodotScript(slug));
    else if (engine === 'unity') await writeFile('BleepDialoguePlayer.cs', generateUnityScript(state.voice, slug));
    el('syncLogBox').textContent = `[${new Date().toLocaleTimeString()}] Synced ${slug}/ (${engine}) to ${state.linkedDirHandle.name}`;
    showToast('Synced directly to project folder!');
  }
  el('syncNowBtn').addEventListener('click', () => void runFolderSync());

  // Antigravity MCP + WebSocket Bridge
  el('mcpConfigPreview').textContent = MCP_CONFIG_SNIPPET;
  el('downloadMcpScriptBtn').addEventListener('click', () => {
    triggerDownload(generateMcpBridgeScript(), '8bleep-mcp.mjs', 'text/javascript');
    showToast('Downloaded 8bleep-mcp.mjs');
  });
  el('copyMcpConfigBtn').addEventListener('click', () => {
    void copyTextSafe(MCP_CONFIG_SNIPPET, 'Copied mcp_config.json snippet');
  });
  el('copyPromptBtn').addEventListener('click', () => {
    void copyTextSafe(
      'Using the 8bleep MCP tool, set baseFreq to 165, waveform to pulse25, bitcrush to 25, play a preview, and sync the voice to my Godot project as "shopkeeper".',
      'Copied example Antigravity prompt'
    );
  });

  el('wsConnectBtn').addEventListener('click', () => {
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      state.ws.close();
      return;
    }
    const url = el<HTMLInputElement>('wsUrlInput').value.trim();
    try {
      const ws = new WebSocket(url);
      state.ws = ws;
      el('wsStatusReadout').textContent = 'Connecting...';
      ws.onopen = () => {
        el('wsStatusReadout').textContent = 'Connected';
        el('wsStatusReadout').className = 'readout readout-emerald';
        el('wsConnectBtn').textContent = 'Disconnect';
        el<HTMLButtonElement>('wsPingBtn').disabled = false;
        appendMcpLog(`Connected to ${url}`);
        pushStudioStateToWs();
      };
      ws.onmessage = (ev) => {
        appendMcpLog(`RX: ${String(ev.data)}`);
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            cmd?: string;
            params?: Record<string, unknown>;
          };
          if (msg.type === 'mcp_command') {
            if (msg.cmd === 'get_studio_state') {
              pushStudioStateToWs();
            } else if (msg.cmd === 'load_preset' && msg.params) {
              const targetId = String(msg.params.id || '').toLowerCase();
              const targetName = String(msg.params.name || '').toLowerCase();
              const found = allVoices().find(
                (v) =>
                  (targetId && v.id.toLowerCase() === targetId) ||
                  (targetName && v.name.toLowerCase().includes(targetName))
              );
              if (found) {
                recordUndoStep();
                state.voice = cloneVoice(found);
                applyVoiceSampleIfPresent(found);
                syncUI();
              }
            } else if (msg.cmd === 'set_voice_params' && msg.params) {
              recordUndoStep();
              if (msg.params.baseFreq) state.voice.baseFreq = Number(msg.params.baseFreq);
              if (msg.params.cps) state.voice.cps = Number(msg.params.cps);
              if (msg.params.bitcrush !== undefined) state.voice.bitcrush = Number(msg.params.bitcrush);
              if (msg.params.waveform) state.voice.waveform = msg.params.waveform as WaveformType;
              if (msg.params.text) el<HTMLTextAreaElement>('scriptInput').value = String(msg.params.text);
              syncUI();
            } else if (msg.cmd === 'play_preview') {
              startDialoguePlayback();
            } else if (msg.cmd === 'sync_to_project') {
              void runFolderSync(msg.params?.slug ? String(msg.params.slug) : undefined);
            }
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };
      ws.onclose = () => {
        el('wsStatusReadout').textContent = 'Disconnected';
        el('wsStatusReadout').className = 'readout';
        el('wsConnectBtn').textContent = 'Connect';
        el<HTMLButtonElement>('wsPingBtn').disabled = true;
        appendMcpLog('Disconnected');
      };
      ws.onerror = () => appendMcpLog('Connection failed. Start node 8bleep-mcp.mjs locally first.');
    } catch {
      appendMcpLog('Invalid WebSocket URL.');
    }
  });

  el('wsPingBtn').addEventListener('click', () => {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify({ type: 'ping', time: Date.now() }));
      appendMcpLog('TX: ping');
    }
  });

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openBackdrop = document.querySelector<HTMLElement>('.modal-backdrop.open, .drawer-backdrop.open');
      if (openBackdrop) {
        openBackdrop.classList.remove('open');
        if (openBackdrop.id === 'promptModal') promptCallback = null;
        return;
      }
      if (tipPop.classList.contains('open')) {
        closeTipPopover();
        return;
      }
      if (state.tourTier) {
        endTour();
        return;
      }
    }

    if (document.querySelector('.modal-backdrop.open, .drawer-backdrop.open')) return;

    const activeTag = document.activeElement?.tagName || '';
    const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inField) {
      e.preventDefault();
      if (e.shiftKey) doRedo();
      else doUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inField) {
      e.preventDefault();
      doRedo();
      return;
    }
    if (inField) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (e.shiftKey) playSliceContext1s();
      else if (state.isPlaying) stopDialoguePlayback();
      else startDialoguePlayback();
    } else if (e.key.toLowerCase() === 'b') {
      auditionSingleBleep();
    } else if (['1', '2', '3', '4'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx < state.slices.length) {
        state.activeSliceIndex = idx;
        renderSliceTabs();
        drawAllWaveforms();
        auditionSingleBleep(idx);
      }
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && state.sampleBuffer) {
      e.preventDefault();
      const delta = (e.shiftKey ? 0.01 : 0.001) * (e.key === 'ArrowLeft' ? -1 : 1);
      const sl = state.slices[state.activeSliceIndex];
      const len = sl.end - sl.start;
      sl.start = Math.max(0, Math.min(state.sampleBuffer.duration - len, sl.start + delta));
      sl.end = sl.start + len;
      drawAllWaveforms();
      updateSampleReadouts();
      auditionSingleBleep(state.activeSliceIndex);
    }
  });

  window.addEventListener('resize', () => {
    drawDialogueCanvas(performance.now());
    drawVibePad();
    drawAllWaveforms();
  });

  // Redraw canvas cleanly once Google Fonts (including default VT323) finish loading
  if (document.fonts && typeof document.fonts.load === 'function') {
    const spec = resolveDialogueFont(state.dialogueFont, state.customFonts);
    void document.fonts.load(`${spec.weight} 24px ${spec.family}`).then(() => {
      drawDialogueCanvas(performance.now());
    });
  }
  if (document.fonts && document.fonts.ready) {
    void document.fonts.ready.then(() => {
      drawDialogueCanvas(performance.now());
      drawVibePad();
      drawAllWaveforms();
    });
  }
}

/* =====================================================================
   INIT
   ===================================================================== */
export async function initStudioApp(): Promise<void> {
  registerScopeWakeCallback(ensureOscilloscopeLoop);
  buildCheatsheetUI();
  bindCollapsiblePanels();
  bindEvents();
  await loadPersistedData();

  const draft = loadWorkspaceDraft();
  if (draft) {
    state.voice = migrateVoiceProfile(draft.voice);
    state.masterVolume = typeof draft.masterVolume === 'number' ? draft.masterVolume : 0.7;
    state.boxSkin = draft.boxSkin || 'classic';
    state.dialogueFont = draft.dialogueFont || DEFAULT_DIALOGUE_FONT_ID;
    state.customTextColor = draft.customTextColor || BOX_SKINS[state.boxSkin].text;
    state.customBorderColor = draft.customBorderColor || BOX_SKINS[state.boxSkin].border;
    state.captureBg = draft.captureBg || 'theme';
    if (Array.isArray(draft.sceneLines) && draft.sceneLines.length) {
      state.sceneLines = draft.sceneLines;
      state.activeLineIndex = Math.max(0, Math.min(draft.activeLineIndex || 0, state.sceneLines.length - 1));
    }
    el<HTMLInputElement>('masterVolSlider').value = String(Math.round(state.masterVolume * 100));
    el<HTMLSelectElement>('boxSkinSelect').value = state.boxSkin;
    el<HTMLSelectElement>('bgModeSelect').value = state.captureBg;
    el<HTMLInputElement>('customTextColor').value = state.customTextColor;
    el<HTMLInputElement>('customBorderColor').value = state.customBorderColor;
    if (draft.nameplate !== undefined) el<HTMLInputElement>('nameplateInput').value = draft.nameplate;
    if (draft.script !== undefined) el<HTMLTextAreaElement>('scriptInput').value = draft.script;
    applyVoiceSampleIfPresent(state.voice);
    setTier(draft.tier || 'easy', true);
  } else {
    setTier('easy', true);
  }

  state.snapshots.A = cloneVoice(state.voice);
  state.snapshots.B = cloneVoice(state.voice);

  if (!localStorage.getItem('bf_hide_welcome')) {
    openModal('welcomeModal');
  }
}
