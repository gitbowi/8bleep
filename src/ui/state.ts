import { DEFAULT_DIALOGUE_FONT_ID, type CustomFontRecord } from '../data/fonts';
import { BUILTIN_PRESETS, cloneVoice } from '../data/presets';
import type {
  BoxSkinKey,
  CaptureBgMode,
  CustomPortraitRecord,
  DetectedPin,
  ParsedToken,
  PlaybackEvent,
  SavedScene,
  SceneLine,
  SliceRegion,
  VideoAspect,
  VideoScope,
  VoiceProfile,
  WorkspaceTier
} from '../types';

export interface StudioState {
  tier: WorkspaceTier;
  explainMode: boolean;
  masterVolume: number;
  boxSkin: BoxSkinKey;
  dialogueFont: string;
  customTextColor: string;
  customBorderColor: string;
  captureBg: CaptureBgMode;
  videoAspect: VideoAspect;
  typeToTalk: boolean;
  autoPixelate: boolean;
  talkHop: boolean;

  voice: VoiceProfile;
  snapshots: { A: VoiceProfile | null; B: VoiceProfile | null };
  activeSnap: 'A' | 'B';
  undoStack: VoiceProfile[];
  redoStack: VoiceProfile[];

  sampleName: string;
  sampleBuffer: AudioBuffer | null;
  slices: SliceRegion[];
  activeSliceIndex: number;
  detectedPins: DetectedPin[];
  sliceCycleCounter: number;
  zoom: number;
  pan: number;
  windowScrubLock: boolean;
  snapZeroCrossing: boolean;
  flashSliceUntil: number;
  flashSliceIndex: number;

  sceneLines: SceneLine[];
  activeLineIndex: number;
  isPlayingScene: boolean;
  scenePlayIndex: number;

  customPresets: VoiceProfile[];
  customPortraits: CustomPortraitRecord[];
  customFonts: CustomFontRecord[];
  savedScenes: SavedScene[];

  isPlaying: boolean;
  isRecordingMic: boolean;
  isExportingVideo: boolean;
  videoRecordScope: VideoScope;
  videoEstTotalSec: number;
  videoStartMs: number;
  parsedTokens: ParsedToken[];
  scheduleIndex: number;
  nextNoteTime: number;
  displayedCount: number;
  bleepCounter: number;
  bleepPlayedCount: number;
  eventQueue: PlaybackEvent[];
  mouthOpenUntil: number;
  hopUntil: number;
  scopeActiveUntil: number;

  linkedDirHandle: FileSystemDirectoryHandle | null;
  ws: WebSocket | null;

  tourTier: WorkspaceTier | null;
  tourStep: number;
  tourEl: HTMLElement | null;

  coachOpen: boolean;
  coachIndex: number;
  coachCompleted: Set<number>;
  coachStashedScript: string | null;
}

export function createInitialState(): StudioState {
  return {
    tier: 'easy',
    explainMode: false,
    masterVolume: 0.7,
    boxSkin: 'classic',
    dialogueFont: DEFAULT_DIALOGUE_FONT_ID,
    customTextColor: '#ffffff',
    customBorderColor: '#ffffff',
    captureBg: 'theme',
    videoAspect: '16:9',
    typeToTalk: true,
    autoPixelate: true,
    talkHop: true,

    voice: cloneVoice(BUILTIN_PRESETS[0]),
    snapshots: { A: null, B: null },
    activeSnap: 'A',
    undoStack: [],
    redoStack: [],

    sampleName: 'Vocal Vowels',
    sampleBuffer: null,
    slices: [{ start: 0.02, end: 0.09 }],
    activeSliceIndex: 0,
    detectedPins: [],
    sliceCycleCounter: 0,
    zoom: 1,
    pan: 0,
    windowScrubLock: false,
    snapZeroCrossing: true,
    flashSliceUntil: 0,
    flashSliceIndex: 0,

    sceneLines: [
      {
        id: 'l1',
        speaker: 'Skeleton',
        voiceId: 'builtin-skeleton',
        portrait: 'skeleton',
        delayMs: 350,
        text: '[happy]heya! [pause:260]welcome to [color:yellow]BleepForge[reset]. [shake]Try clicking Text cheatsheet![reset]'
      },
      {
        id: 'l2',
        speaker: 'Excited Hero',
        voiceId: 'builtin-hero',
        portrait: 'knight',
        delayMs: 350,
        text: '[excited]Let us export this straight to Godot 4 or Unity!'
      }
    ],
    activeLineIndex: 0,
    isPlayingScene: false,
    scenePlayIndex: 0,

    customPresets: [],
    customPortraits: [],
    customFonts: [],
    savedScenes: [],

    isPlaying: false,
    isRecordingMic: false,
    isExportingVideo: false,
    videoRecordScope: 'line',
    videoEstTotalSec: 3,
    videoStartMs: 0,
    parsedTokens: [],
    scheduleIndex: 0,
    nextNoteTime: 0,
    displayedCount: 0,
    bleepCounter: 0,
    bleepPlayedCount: 0,
    eventQueue: [],
    mouthOpenUntil: 0,
    hopUntil: 0,
    scopeActiveUntil: 0,

    linkedDirHandle: null,
    ws: null,

    tourTier: null,
    tourStep: -1,
    tourEl: null,

    coachOpen: false,
    coachIndex: 0,
    coachCompleted: new Set<number>(),
    coachStashedScript: null
  };
}

export const state: StudioState = createInitialState();

export function allVoices(): VoiceProfile[] {
  return [...BUILTIN_PRESETS, ...state.customPresets];
}

export function pushHistory(onUpdate?: () => void): void {
  state.undoStack.push(cloneVoice(state.voice));
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack = [];
  if (onUpdate) onUpdate();
}

export function pickSliceIndex(voice: VoiceProfile): number {
  if (!state.slices.length) return 0;
  if (voice.sliceOrder === 'single') return Math.min(state.activeSliceIndex, state.slices.length - 1);
  if (voice.sliceOrder === 'random') return Math.floor(Math.random() * state.slices.length);
  const idx = state.sliceCycleCounter % state.slices.length;
  state.sliceCycleCounter++;
  return idx;
}
