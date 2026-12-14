import { MOOD_LIST } from '../data/constants';
import type { CoachLesson } from '../types';
import { escapeHtml, stripTagsPlain, validateScriptTags } from './parser';

export function checkCommonBracketMistakes(raw: string, expectedTagName: string): string {
  const parenRe = new RegExp(`[({<]\\s*${expectedTagName}(?:\\s*[:\\s][^)}>]*)?[)}>]`, 'i');
  if (parenRe.test(raw)) {
    return `Almost! Use square brackets like <code>[${expectedTagName}]</code> instead of parentheses or curly braces.`;
  }
  let open = 0;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '[') open++;
    else if (raw[i] === ']') {
      open--;
      if (open < 0) return 'Not quite! You have an extra closing <code>]</code> bracket without a matching <code>[</code>.';
    }
  }
  if (open > 0) return 'Not quite! You are missing a closing <code>]</code> bracket.';
  const syntaxErr = validateScriptTags(raw);
  if (syntaxErr) return 'Close! ' + escapeHtml(syntaxErr);
  return '';
}

export const COACH_LESSONS: CoachLesson[] = [
  {
    title: 'Lesson 1 of 6: Shaky dialogue',
    prompt: 'Want SHAKY dialogue? Type <code>[shake]</code> and then write any words you want in the box on the right, then click <strong>Test and check</strong>.',
    hint: 'Tags inside square brackets <code>[...]</code> are invisible stage directions. With Audio sync ON, the 8-bit voice trembles too!',
    starter: '',
    example: '[shake]WHOA! THE FLOOR IS SHAKING!',
    validate(raw) {
      const common = checkCommonBracketMistakes(raw, 'shake');
      if (common) return { ok: false, msg: common };
      const m = /\[shake\]/i.exec(raw);
      if (!m) {
        if (/shake/i.test(raw)) return { ok: false, msg: 'Almost! Wrap the word shake in square brackets: <code>[shake]</code>.' };
        return { ok: false, msg: 'Not quite! Start by adding <code>[shake]</code> before your words.' };
      }
      const after = stripTagsPlain(raw.slice(m.index + m[0].length));
      if (!after) return { ok: false, msg: 'Nice tag! Now type some words after <code>[shake]</code> so you can see and hear them shake.' };
      return { ok: true, msg: 'Great job! Notice how <code>[shake]</code> disappeared from the screen and made your text and voice tremble.' };
    }
  },
  {
    title: 'Lesson 2 of 6: Turning effects off with [reset]',
    prompt: 'Make the first part shake with <code>[shake]</code>, then turn it off with <code>[reset]</code> so the rest of your sentence stays calm!',
    hint: 'Motion and color tags stay active until the end of the line unless you add <code>[reset]</code>. Pro tip: highlight words and click a tag to auto-wrap them!',
    starter: '[shake]HEY STOP RIGHT THERE! ',
    example: '[shake]HEY STOP RIGHT THERE![reset] ...oh, sorry about yelling.',
    validate(raw) {
      const common = checkCommonBracketMistakes(raw, 'reset');
      if (common) return { ok: false, msg: common };
      const sIdx = raw.search(/\[shake\]/i);
      const rIdx = raw.search(/\[reset\]/i);
      if (sIdx === -1) return { ok: false, msg: 'Make sure your line still has <code>[shake]</code> at the start.' };
      if (rIdx === -1) return { ok: false, msg: 'Almost! Add <code>[reset]</code> after your shaky words, then write a calm ending.' };
      if (rIdx < sIdx) return { ok: false, msg: 'Put <code>[reset]</code> after <code>[shake]</code>, not before it.' };
      const middle = stripTagsPlain(raw.slice(sIdx + 7, rIdx));
      if (!middle) return { ok: false, msg: 'Oops! <code>[reset]</code> turned off the shake before any words appeared. Put your shaky words between <code>[shake]</code> and <code>[reset]</code>.' };
      const after = stripTagsPlain(raw.slice(rIdx + 7));
      if (!after) return { ok: false, msg: 'Good placement! Now write a few calm words after <code>[reset]</code> so you can see the contrast.' };
      return { ok: true, msg: 'Great job! <code>[reset]</code> cleanly calmed down the second half of your sentence.' };
    }
  },
  {
    title: 'Lesson 3 of 6: Comedic pauses (what is 400?)',
    prompt: 'Add a dramatic pause between two phrases using <code>[pause:400]</code> or <code>[pause:0.5s]</code>.',
    hint: '<strong>What does 400 mean?</strong> It is milliseconds! <code>1000</code> = 1 full second, <code>500</code> = half a second, <code>200</code> = a quick beat. You can also write <code>[pause:0.5s]</code>. (Commas and periods already pause automatically!)',
    starter: 'Wait for it... ',
    example: 'Wait for it...[pause:500] SURPRISE!',
    validate(raw) {
      if (/\[pause\]/i.test(raw) || /\[pause\s+\d/i.test(raw)) {
        return { ok: false, msg: 'Almost! Add a colon and a time, like <code>[pause:400]</code> (0.4 sec) or <code>[pause:0.5s]</code>.' };
      }
      const common = checkCommonBracketMistakes(raw, 'pause');
      if (common) return { ok: false, msg: common };
      const m = /\[pause\s*:\s*(\d+(?:\.\d+)?s|\d+(?:ms)?)\]/i.exec(raw);
      if (!m) return { ok: false, msg: 'Not quite! Add <code>[pause:400]</code> (or <code>[pause:0.5s]</code>) between two phrases.' };
      const before = stripTagsPlain(raw.slice(0, m.index));
      const after = stripTagsPlain(raw.slice(m.index + m[0].length));
      if (!before || !after) return { ok: false, msg: `Nice pause tag! Put words both before and after <code>${escapeHtml(m[0])}</code> so you can hear the beat.` };
      return { ok: true, msg: 'Awesome timing! Now you know how pause numbers work in both milliseconds and seconds.' };
    }
  },
  {
    title: 'Lesson 4 of 6: Switching voice moods',
    prompt: 'Switch moods mid-sentence! Start with <code>[happy]</code> and some words, then switch to <code>[sad]</code> (or <code>[angry]</code>, <code>[whisper]</code>, <code>[spooky]</code>) with more words.',
    hint: '<strong>Grammar rule:</strong> Mood tags automatically replace the previous mood, so you do not even need <code>[reset]</code> between <code>[happy]</code> and <code>[sad]</code>.',
    starter: '',
    example: '[happy]I baked you a giant cake! [sad]Wait... I dropped it.',
    validate(raw) {
      const common = checkCommonBracketMistakes(raw, 'happy');
      if (common) return { ok: false, msg: common };
      const matches = [...raw.matchAll(/\[([a-z]+)\]/gi)].filter((m) =>
        (MOOD_LIST as readonly string[]).includes(m[1].toLowerCase())
      );
      if (matches.length === 0) return { ok: false, msg: 'Start by typing a mood tag like <code>[happy]</code> before your first phrase.' };
      if (matches.length === 1) return { ok: false, msg: 'Nice first mood! Now add a second mood like <code>[sad]</code> or <code>[angry]</code> later in the sentence.' };
      const first = matches[0];
      const second = matches[1];
      const text1 = stripTagsPlain(raw.slice((first.index ?? 0) + first[0].length, second.index ?? 0));
      const text2 = stripTagsPlain(raw.slice((second.index ?? 0) + second[0].length));
      if (!text1 || !text2) return { ok: false, msg: 'Put some words after each mood tag so you can hear the character switch feelings!' };
      return { ok: true, msg: 'Great job! Hear how the voice smoothly shifted mood while keeping your character tone?' };
    }
  },
  {
    title: 'Lesson 5 of 6: Speed and pitch numbers',
    prompt: 'Try controlling delivery numbers! Use <code>[speed:10]</code> for slow drama OR <code>[pitch:+250]</code> to shift pitch higher/lower.',
    hint: '<strong>Speed</strong> = letters per second (<code>8</code> slow-mo, <code>24</code> normal, <code>45</code> hyper). <strong>Pitch</strong> = musical cents (<code>+100</code> = 1 piano key up, <code>-300</code> = 3 keys down, <code>+1200</code> = 1 octave).',
    starter: '',
    example: '[speed:9][pitch:-250]Do not open that door...[reset]',
    validate(raw) {
      if (/\[(speed|pitch)\]/i.test(raw) || /\[(speed|pitch)\s+[+-]?\d/i.test(raw)) {
        return { ok: false, msg: 'Almost! Include a colon before the number, like <code>[speed:10]</code> or <code>[pitch:+250]</code>.' };
      }
      const common = checkCommonBracketMistakes(raw, 'speed');
      if (common) return { ok: false, msg: common };
      const m = /\[(speed\s*:\s*\d+|pitch\s*:\s*[+-]?\d+)\]/i.exec(raw);
      if (!m) return { ok: false, msg: 'Add either <code>[speed:10]</code> or <code>[pitch:+250]</code> before your words.' };
      const after = stripTagsPlain(raw.slice(m.index + m[0].length));
      if (!after) return { ok: false, msg: `Now write some words after <code>${escapeHtml(m[0])}</code> so you can hear the change!` };
      return { ok: true, msg: 'Nailed it! Those two tags give you exact director control over pacing and tone.' };
    }
  },
  {
    title: 'Lesson 6 of 6: Final combo',
    prompt: 'Combine at least <strong>2 different tags</strong> in one creative line! Try mixing a color like <code>[color:yellow]</code> with <code>[wave]</code>, <code>[bounce]</code>, or any mood.',
    hint: 'Colors like <code>[color:yellow]</code> or <code>[rainbow]</code> are visual-only so highlighting item names never distorts the voice. Stack as many as you like!',
    starter: '',
    example: '[excited]You found the [color:yellow][bounce]Golden Key[reset]! [pause:300][whisper]Hide it quickly...',
    validate(raw) {
      const common = checkCommonBracketMistakes(raw, 'color');
      if (common) return { ok: false, msg: common };
      const tags = [...raw.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim().toLowerCase());
      const unique = new Set(tags);
      if (unique.size < 2) return { ok: false, msg: 'Mix at least 2 different tags (for example <code>[color:yellow]</code> and <code>[wave]</code>, or <code>[angry]</code> and <code>[shake]</code>)!' };
      if (!stripTagsPlain(raw)) return { ok: false, msg: 'Add some dialogue words along with your tags so your character has something to say!' };
      return { ok: true, msg: 'You mastered BleepForge dialogue tags! Click Done to keep this line or Restore old text anytime.' };
    }
  }
];
