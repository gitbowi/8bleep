import type { BuiltinPortrait, CustomPortraitRecord, HydratedPortrait } from '../types';

export const PALETTE: Record<string, string> = {
  W: '#f1f5f9',
  K: '#000000',
  A: '#f59e0b',
  C: '#38bdf8',
  E: '#10b981',
  R: '#f43f5e'
};

export const BUILTIN_PORTRAITS: Record<string, BuiltinPortrait> = {
  skeleton: {
    name: 'Skeleton',
    closed: ['..WWWWWWWW..', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWKKWWWWKKWW', 'WWKKWWWWKKWW', 'WWWWWKKWWWWW', '.WWWWWWWWWW.', '..WWKKKKWW..', '..WWWWWWWW..', '...WWWWWW...'],
    open: ['..WWWWWWWW..', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWKKWWWWKKWW', 'WWKKWWWWKKWW', 'WWWWWKKWWWWW', '.WWWWWWWWWW.', '..WKWKKWKW..', '..WKKKKKKW..', '...WWWWWW...']
  },
  knight: {
    name: 'Knight',
    closed: ['....AAAA....', '...AAAAAA...', '..WWWWWWWW..', '.WWWWWWWWWW.', '.WWKKKKKKWW.', '.WWWWWWWWWW.', '..WWWWWWWW..', '..WWKKKKWW..', '..WWWWWWWW..', '...WWWWWW...'],
    open: ['....AAAA....', '...AAAAAA...', '..WWWWWWWW..', '.WWWWWWWWWW.', '.WWKKKKKKWW.', '.WWWWWWWWWW.', '..WWKKKKWW..', '..WWKKKKWW..', '..WWWWWWWW..', '...WWWWWW...']
  },
  cat: {
    name: 'Cat',
    closed: ['.WW......WW.', '.WWW....WWW.', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWKKWWWWKKWW', 'WWWWWRRWWWWW', 'WWWWWWWWWWWW', '.WWWKKKKWWW.', '..WWWWWWWW..', '...WWWWWW...'],
    open: ['.WW......WW.', '.WWW....WWW.', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWKKWWWWKKWW', 'WWWWWRRWWWWW', '.WWWKKKKWWW.', '.WWWRRRRWWW.', '..WWWWWWWW..', '...WWWWWW...']
  },
  robot: {
    name: 'Robot',
    closed: ['.....CC.....', '.....WW.....', '.WWWWWWWWWW.', '.WKKKKKKKKW.', '.WKCKKKKCKW.', '.WKKKKKKKKW.', '.WKKKCCCKKW.', '.WKKKKKKKKW.', '.WWWWWWWWWW.', '...WWWWWW...'],
    open: ['.....AA.....', '.....WW.....', '.WWWWWWWWWW.', '.WKKKKKKKKW.', '.WKCKKKKCKW.', '.WKKKKKKKKW.', '.WKKAAAAKKW.', '.WKKAAAAKKW.', '.WWWWWWWWWW.', '...WWWWWW...']
  },
  ghost: {
    name: 'Ghost',
    closed: ['...WWWWWW...', '..WWWWWWWW..', '.WWWWWWWWWW.', '.WWKKWWKKWW.', '.WWKKWWKKWW.', '.WWWWWWWWWW.', '.WWWWKKWWWW.', '.WWWWWWWWWW.', '.WW.WWWW.WW.', '.W...WW...W.'],
    open: ['...WWWWWW...', '..WWWWWWWW..', '.WWWWWWWWWW.', '.WWKKWWKKWW.', '.WWKKWWKKWW.', '.WWWWWWWWWW.', '.WWWWKKWWWW.', '.WWWKKKKWWW.', '.WW.WWWW.WW.', '.W...WW...W.']
  },
  slime: {
    name: 'Slime',
    closed: ['............', '....EEEE....', '..EEEEEEEE..', '.EEEEEEEEEE.', '.EEKKWWKKEE.', '.EEKKWWKKEE.', 'EEEEEEEEEEEE', 'EEEEKKKKKEEE', 'EEEEEEEEEEEE', '.EEEEEEEEEE.'],
    open: ['............', '....EEEE....', '..EEEEEEEE..', '.EEEEEEEEEE.', '.EEKKWWKKEE.', '.EEKKWWKKEE.', 'EEEEKKKKKEEE', 'EEEEKKKKKEEE', 'EEEEEEEEEEEE', '.EEEEEEEEEE.']
  }
};

export const customPortraitCache = new Map<string, HydratedPortrait>();

export function drawPortraitMatrix(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  size: number,
  isOpen: boolean
): void {
  const p = BUILTIN_PORTRAITS[key];
  if (!p) return;
  const rows = isOpen ? p.open : p.closed;
  const cell = size / 12;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.') continue;
      ctx.fillStyle = PALETTE[ch] || '#f1f5f9';
      ctx.fillRect(Math.round(x + c * cell), Math.round(y + (r + 1) * cell), Math.ceil(cell), Math.ceil(cell));
    }
  }
}

export function downscaleImageToDataUrl(file: File, maxDim = 96): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      if (g) g.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

export function pixelateImage(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  const g = c.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, 24, 24);
  }
  return c;
}

export function hydrateCustomPortrait(rec: CustomPortraitRecord): Promise<HydratedPortrait> {
  return new Promise((resolve) => {
    const entry: HydratedPortrait = { idleImg: null, talkImg: null, idlePix: null, talkPix: null };
    const loadOne = (dataUrl: string | null, cb: (img: HTMLImageElement | null) => void) => {
      if (!dataUrl) return cb(null);
      const img = new Image();
      img.onload = () => cb(img);
      img.onerror = () => cb(null);
      img.src = dataUrl;
    };
    loadOne(rec.idleDataUrl, (idle) => {
      entry.idleImg = idle;
      entry.idlePix = idle ? pixelateImage(idle) : null;
      loadOne(rec.talkDataUrl, (talk) => {
        entry.talkImg = talk;
        entry.talkPix = talk ? pixelateImage(talk) : null;
        customPortraitCache.set(rec.id, entry);
        resolve(entry);
      });
    });
  });
}
