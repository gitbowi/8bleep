import type { BoxSkinKey, CaptureBgMode, SceneLine, VoiceProfile, WorkspaceTier } from '../types';

const DB_NAME = '8bleepDB_v3';
const DB_VERSION = 2;
const DRAFT_KEY = 'eightbleep_workspace_draft_v3';

export type StoreName = 'voices' | 'portraits' | 'scenes' | 'fonts';

export interface WorkspaceDraft {
  tier: WorkspaceTier;
  masterVolume: number;
  boxSkin: BoxSkinKey;
  dialogueFont: string;
  customTextColor: string;
  customBorderColor: string;
  captureBg: CaptureBgMode;
  nameplate: string;
  script: string;
  voice: VoiceProfile;
  sceneLines: SceneLine[];
  activeLineIndex: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('voices')) db.createObjectStore('voices', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('portraits')) db.createObjectStore('portraits', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('scenes')) db.createObjectStore('scenes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('fonts')) db.createObjectStore('fonts', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAll<T>(store: StoreName): Promise<T[]> {
  try {
    const db = await openDB();
    return await new Promise<T[]>((res, rej) => {
      const req = db.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => res((req.result as T[]) || []);
      req.onerror = () => rej(req.error);
    });
  } catch {
    return [];
  }
}

export async function dbPut<T>(store: StoreName, rec: T): Promise<void> {
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(rec);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function dbDel(store: StoreName, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export function saveWorkspaceDraft(draft: WorkspaceDraft): void {
  try {
    const slimVoice = { ...draft.voice };
    delete slimVoice.croppedSample;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, voice: slimVoice }));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadWorkspaceDraft(): WorkspaceDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceDraft>;
    if (!parsed || typeof parsed !== 'object' || !parsed.voice) return null;
    return parsed as WorkspaceDraft;
  } catch {
    return null;
  }
}

export function clearWorkspaceDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore
  }
}
