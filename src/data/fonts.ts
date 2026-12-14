export interface BuiltinFontSpec {
  id: string;
  label: string;
  family: string;
  weight: string;
  sizeScale: number;
  lineHeightScale: number;
}

export interface CustomFontRecord {
  id: string;
  name: string;
  family: string;
  dataUrl: string;
}

export interface ResolvedDialogueFont {
  id: string;
  family: string;
  weight: string;
  sizeScale: number;
  lineHeightScale: number;
  isCustom: boolean;
}

export const BUILTIN_DIALOGUE_FONTS: BuiltinFontSpec[] = [
  {
    id: 'vt323',
    label: 'Undertale Pixel (VT323)',
    family: '"VT323", monospace',
    weight: '400',
    sizeScale: 1.52,
    lineHeightScale: 1.18
  },
  {
    id: 'pixelify',
    label: 'RPG Pixel (Pixelify Sans)',
    family: '"Pixelify Sans", sans-serif',
    weight: '700',
    sizeScale: 1.12,
    lineHeightScale: 1.35
  },
  {
    id: 'silkscreen',
    label: '8-Bit NES (Silkscreen)',
    family: '"Silkscreen", monospace',
    weight: '400',
    sizeScale: 0.88,
    lineHeightScale: 1.45
  },
  {
    id: 'pressstart',
    label: 'Arcade Chunky (Press Start 2P)',
    family: '"Press Start 2P", monospace',
    weight: '400',
    sizeScale: 0.72,
    lineHeightScale: 1.6
  },
  {
    id: 'jetbrains',
    label: 'Studio Mono (JetBrains Mono)',
    family: '"JetBrains Mono", monospace',
    weight: '700',
    sizeScale: 0.98,
    lineHeightScale: 1.42
  },
  {
    id: 'comic',
    label: 'Skeleton Comic (Comic Neue)',
    family: '"Comic Neue", cursive',
    weight: '700',
    sizeScale: 1.1,
    lineHeightScale: 1.36
  }
];

export const DEFAULT_DIALOGUE_FONT_ID = 'vt323';

const loadedCustomFontIds = new Set<string>();

export function readFontFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read font file'));
    reader.readAsDataURL(file);
  });
}

export async function registerCustomFontFace(rec: CustomFontRecord): Promise<void> {
  if (loadedCustomFontIds.has(rec.id)) return;
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  const face = new FontFace(rec.family, `url("${rec.dataUrl}")`);
  const loaded = await face.load();
  document.fonts.add(loaded);
  loadedCustomFontIds.add(rec.id);
}

export function resolveDialogueFont(fontId: string, customFonts: CustomFontRecord[]): ResolvedDialogueFont {
  const builtin = BUILTIN_DIALOGUE_FONTS.find((f) => f.id === fontId);
  if (builtin) {
    return {
      id: builtin.id,
      family: builtin.family,
      weight: builtin.weight,
      sizeScale: builtin.sizeScale,
      lineHeightScale: builtin.lineHeightScale,
      isCustom: false
    };
  }
  const custom = customFonts.find((f) => f.id === fontId);
  if (custom) {
    return {
      id: custom.id,
      family: `"${custom.family}", monospace`,
      weight: '400',
      sizeScale: 1.0,
      lineHeightScale: 1.42,
      isCustom: true
    };
  }
  const fallback = BUILTIN_DIALOGUE_FONTS[0];
  return {
    id: fallback.id,
    family: fallback.family,
    weight: fallback.weight,
    sizeScale: fallback.sizeScale,
    lineHeightScale: fallback.lineHeightScale,
    isCustom: false
  };
}
