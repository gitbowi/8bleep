import { MOOD_LIST, MOTION_LIST } from '../data/constants';
import type { MotionFlags, ParsedToken } from '../types';

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c] || c));
}

export function stripTagsPlain(s: string): string {
  return s.replace(/\[[^\]]*\]/g, '').trim();
}

export function parsePauseValueMs(rawVal: string): number {
  const cleaned = rawVal.trim().toLowerCase();
  const secMatch = /^(\d+(?:\.\d+)?)s$/.exec(cleaned);
  if (secMatch) return Math.round(parseFloat(secMatch[1]) * 1000);
  const msMatch = /^(\d+)(?:ms)?$/.exec(cleaned);
  if (msMatch) return parseInt(msMatch[1], 10);
  return NaN;
}

export function validateScriptTags(text: string): string {
  let open = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '[') open++;
    else if (text[i] === ']') {
      open--;
      if (open < 0) return 'Unmatched closing bracket "]" detected.';
    }
  }
  if (open > 0) return 'Unclosed opening bracket "[" detected.';

  const regex = /\[([^\]]*)\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const raw = m[1].trim().toLowerCase();
    const ok =
      raw === 'reset' ||
      raw === 'rainbow' ||
      (MOOD_LIST as readonly string[]).includes(raw) ||
      (MOTION_LIST as readonly string[]).includes(raw) ||
      /^pause\s*:\s*(\d+(?:\.\d+)?s|\d+(?:ms)?)$/.test(raw) ||
      /^speed\s*:\s*\d+$/.test(raw) ||
      /^pitch\s*:\s*[+-]?\d+$/.test(raw) ||
      /^color\s*:\s*[a-z0-9#]+$/.test(raw);
    if (!ok) return `Unknown tag [${m[1]}]. Check Text cheatsheet.`;
  }
  return '';
}

export function parseDialogueScript(text: string, baseCps: number): ParsedToken[] {
  const tokens: ParsedToken[] = [];
  let mood: string | null = null;
  let motion: MotionFlags = { shake: false, wave: false, bounce: false, tornado: false };
  let color: string | null = null;
  let rainbow = false;
  let speed = baseCps;
  let pitchOffset = 0;
  let pendingPause = 0;

  let i = 0;
  while (i < text.length) {
    if (text[i] === '[') {
      const end = text.indexOf(']', i);
      if (end !== -1) {
        const inner = text.slice(i + 1, end).trim();
        const lower = inner.toLowerCase();
        const colonIdx = lower.indexOf(':');
        const key = colonIdx !== -1 ? lower.slice(0, colonIdx).trim() : lower;
        const val = colonIdx !== -1 ? inner.slice(colonIdx + 1).trim() : '';

        if (lower === 'reset') {
          mood = null;
          motion = { shake: false, wave: false, bounce: false, tornado: false };
          color = null;
          rainbow = false;
          speed = baseCps;
          pitchOffset = 0;
        } else if ((MOOD_LIST as readonly string[]).includes(lower)) {
          mood = lower;
        } else if ((MOTION_LIST as readonly string[]).includes(lower)) {
          motion = { ...motion, [lower]: true };
        } else if (lower === 'rainbow') {
          rainbow = true;
        } else if (key === 'color' && val) {
          color = val;
        } else if (key === 'pause' && val) {
          const ms = parsePauseValueMs(val);
          if (!Number.isNaN(ms)) pendingPause += Math.max(0, Math.min(5000, ms));
        } else if (key === 'speed' && val) {
          const s = parseInt(val, 10);
          if (!Number.isNaN(s)) speed = Math.max(4, Math.min(80, s));
        } else if (key === 'pitch' && val) {
          const p = parseInt(val, 10);
          if (!Number.isNaN(p)) pitchOffset = Math.max(-2400, Math.min(2400, p));
        }
        i = end + 1;
        continue;
      }
    }

    // Store base/[speed:N] cps here; mood cadence scaling is applied dynamically
    // via computeTokenStepSec() so expressiveAudioSync & expressiveIntensity are honored.
    tokens.push({
      ch: text[i],
      mood,
      motion: { ...motion },
      color,
      rainbow,
      cps: Math.max(4, speed),
      pitchOffset,
      pauseBeforeMs: pendingPause,
      prosody: null
    });
    pendingPause = 0;
    i++;
  }

  for (let k = 0; k < tokens.length; k++) {
    const c = tokens[k].ch;
    if (c === '?' || c === '!' || c === '.') {
      const pType = c === '?' ? 'question' : c === '!' ? 'exclaim' : 'period';
      for (let b = Math.max(0, k - 3); b < k; b++) {
        tokens[b].prosody = pType;
      }
    }
  }

  return tokens;
}

export function getActiveTagContextAt(
  text: string,
  cursorPos: number,
  baseCps: number
): Pick<ParsedToken, 'mood' | 'motion' | 'pitchOffset' | 'prosody'> {
  const prefix = text.slice(0, Math.max(0, cursorPos));
  const tokens = parseDialogueScript(prefix + 'a', baseCps);
  const last = tokens[tokens.length - 1];
  if (!last) {
    return {
      mood: null,
      motion: { shake: false, wave: false, bounce: false, tornado: false },
      pitchOffset: 0,
      prosody: null
    };
  }
  return {
    mood: last.mood,
    motion: last.motion,
    pitchOffset: last.pitchOffset,
    prosody: null
  };
}
