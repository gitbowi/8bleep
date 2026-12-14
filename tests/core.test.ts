import indexHtml from '../index.html?raw';
import { describe, expect, it } from 'vitest';
import { makeBitcrushCurve, makeDriveCurve } from '../src/audio/curves';
import { buildBugReportUrl, buildDebugInfoText } from '../src/core/bugReport';
import { COACH_LESSONS } from '../src/core/coach';
import {
  buildEngineProfileJson,
  generateGodotScript,
  generateMcpBridgeScript,
  generateUnityScript,
  sanitizeSlug
} from '../src/core/engineDrivers';
import {
  getActiveTagContextAt,
  parseDialogueScript,
  parsePauseValueMs,
  stripTagsPlain,
  validateScriptTags
} from '../src/core/parser';
import {
  computeCharPitchCents,
  computeTokenStepSec,
  freqToNoteName,
  getMoodAudioDelta,
  quantizeCents
} from '../src/core/prosody';
import { encodeWav } from '../src/core/wav';
import { buildZipBytes, crc32 } from '../src/core/zip';
import { MOOD_LIST, MOTION_LIST, TIPS } from '../src/data/constants';
import { BUILTIN_DIALOGUE_FONTS, DEFAULT_DIALOGUE_FONT_ID, resolveDialogueFont } from '../src/data/fonts';
import {
  BUILTIN_PRESETS,
  decodeVoiceShareCode,
  defaultVoiceProfile,
  encodeVoiceShareCode,
  migrateVoiceProfile
} from '../src/data/presets';

describe('Expressive Tag Parser & Validator', () => {
  it('parses pause values in ms and seconds', () => {
    expect(parsePauseValueMs('400')).toBe(400);
    expect(parsePauseValueMs('400ms')).toBe(400);
    expect(parsePauseValueMs('0.5s')).toBe(500);
    expect(parsePauseValueMs('1.25s')).toBe(1250);
    expect(Number.isNaN(parsePauseValueMs('abc'))).toBe(true);
  });

  it('validates well-formed tags and catches broken brackets / unknown tags', () => {
    expect(validateScriptTags('[happy]Hello [pause: 0.5s][color:#38bdf8][shake]world[reset]!')).toBe('');
    expect(validateScriptTags('[shake hello')).toContain('Unclosed');
    expect(validateScriptTags('hello]')).toContain('Unmatched');
    expect(validateScriptTags('[nonexistent]hi')).toContain('Unknown tag');
    expect(validateScriptTags('[]hi')).toContain('Unknown tag');
  });

  it('replaces moods, stacks motions/color, resets cleanly, and tags punctuation prosody', () => {
    const tokens = parseDialogueScript('[happy][shake]Hi? [sad][color:yellow]Oh.[reset] ok', 24);
    expect(tokens[0].ch).toBe('H');
    expect(tokens[0].mood).toBe('happy');
    expect(tokens[0].motion.shake).toBe(true);
    expect(tokens[0].prosody).toBe('question');

    const oTok = tokens.find((t) => t.ch === 'O');
    expect(oTok?.mood).toBe('sad');
    expect(oTok?.motion.shake).toBe(true);
    expect(oTok?.color).toBe('yellow');
    expect(oTok?.prosody).toBe('period');

    const last = tokens[tokens.length - 1];
    expect(last.ch).toBe('k');
    expect(last.mood).toBeNull();
    expect(last.motion.shake).toBe(false);
    expect(last.color).toBeNull();
  });

  it('computes active tag context at cursor for live Type-to-Talk', () => {
    const text = '[angry][pitch:+200]Hey! [reset]calm';
    const insideAngry = getActiveTagContextAt(text, 22, 24);
    expect(insideAngry.mood).toBe('angry');
    expect(insideAngry.pitchOffset).toBe(200);

    const afterReset = getActiveTagContextAt(text, text.length, 24);
    expect(afterReset.mood).toBeNull();
    expect(afterReset.pitchOffset).toBe(0);
  });

  it('strips bracket tags cleanly', () => {
    expect(stripTagsPlain('[happy]Hello [pause:400][shake]world![reset]')).toBe('Hello world!');
  });
});

describe('Dialogue Coach Lessons (1-6)', () => {
  it('accepts every built-in example across all 6 lessons', () => {
    COACH_LESSONS.forEach((lesson) => {
      const res = lesson.validate(lesson.example);
      expect(res.ok, `${lesson.title} example should pass: ${res.msg}`).toBe(true);
    });
  });

  it('gives specific guidance for common mistakes', () => {
    expect(COACH_LESSONS[0].validate('(shake)hello').ok).toBe(false);
    expect(COACH_LESSONS[0].validate('(shake)hello').msg).toContain('square brackets');
    expect(COACH_LESSONS[0].validate('[shake]').ok).toBe(false);
    expect(COACH_LESSONS[1].validate('[shake][reset]calm').ok).toBe(false);
    expect(COACH_LESSONS[2].validate('Wait [pause] now').ok).toBe(false);
    expect(COACH_LESSONS[3].validate('[happy]only one mood').ok).toBe(false);
    expect(COACH_LESSONS[4].validate('[speed:10]').ok).toBe(false);
    expect(COACH_LESSONS[5].validate('[wave]only one tag').ok).toBe(false);
  });
});

describe('Overhauled 16 Mood & 4 Motion 8-Bit DSP Signatures', () => {
  it('gives every single one of the 16 moods a unique, unmistakably distinct DSP signature', () => {
    const fingerprints = new Set<string>();
    const fixedRng = () => 0.78;
    for (const mood of MOOD_LIST) {
      const d0 = getMoodAudioDelta(mood, {}, 0, 'normal', true, fixedRng, 'pulse50');
      const d1 = getMoodAudioDelta(mood, {}, 1, 'normal', true, fixedRng, 'pulse50');
      const sig = JSON.stringify({
        p0: Math.round(d0.pitchDelta),
        p1: Math.round(d1.pitchDelta),
        s0: Math.round(d0.slideDelta),
        so: d0.slideOverride,
        g: Number(d0.gainMult.toFixed(2)),
        dur: Number(d0.durationMult.toFixed(2)),
        ft: d0.filterType,
        ff: d0.filterFreqHz,
        rm: d0.ringModHz,
        vib: [d0.vibratoHz, Math.round(d0.vibratoCents)],
        echo: d0.subEchoMs,
        arp: d0.steppedArpCents,
        cps: Number(d0.cpsMult.toFixed(2))
      });
      fingerprints.add(sig);
    }
    expect(fingerprints.size).toBe(MOOD_LIST.length);
  });

  it('delivers dramatic acoustic separation between whisper, neutral, angry, shout, spooky, robot, and tired vs sad', () => {
    const whisper = getMoodAudioDelta('whisper', {}, 0, 'normal', true);
    const shout = getMoodAudioDelta('shout', {}, 0, 'normal', true);
    const angry = getMoodAudioDelta('angry', {}, 0, 'normal', true);
    const spooky = getMoodAudioDelta('spooky', {}, 0, 'normal', true);
    const robot = getMoodAudioDelta('robot', {}, 0, 'normal', true);
    const sad = getMoodAudioDelta('sad', {}, 0, 'normal', true);
    const tired = getMoodAudioDelta('tired', {}, 0, 'normal', true);

    expect(shout.gainMult / whisper.gainMult).toBeGreaterThan(3);
    expect(whisper.toneMixMult).toBeLessThan(0.5);
    expect(whisper.noiseBoost).toBeGreaterThan(30);
    expect(angry.driveAmount).toBeGreaterThan(0.3);
    expect(spooky.subEchoMs).toBeGreaterThan(50);
    expect(spooky.vibratoCents).toBeGreaterThan(50);
    expect(robot.ringModHz).toBeGreaterThan(0);
    expect(robot.slideOverride).toBe(0);
    expect(robot.lockZeroJitter).toBe(true);
    expect(tired.filterFreqHz!).toBeLessThan(sad.filterFreqHz!);
    expect(tired.cpsMult).toBeLessThan(sad.cpsMult);
  });

  it('caps stay musical even with all 4 motions stacked at dramatic intensity', () => {
    const allMotions = { shake: true, wave: true, bounce: true, tornado: true };
    for (const mood of MOOD_LIST) {
      const d = getMoodAudioDelta(mood, allMotions, 0, 'dramatic', true, () => 0.9, 'pulse50');
      expect(d.vibratoCents, `${mood} vibratoCents`).toBeLessThanOrEqual(140);
      expect(d.tremoloDepth, `${mood} tremoloDepth`).toBeLessThanOrEqual(0.5);
      expect(d.driveAmount, `${mood} driveAmount`).toBeLessThanOrEqual(0.7);
      expect(d.gainMult, `${mood} gainMult min`).toBeGreaterThanOrEqual(0.3);
      expect(d.gainMult, `${mood} gainMult max`).toBeLessThanOrEqual(1.6);
      expect(d.waveformOverride, `${mood} waveformOverride`).toBeNull();
      if (mood !== 'glitch') {
        expect(d.bypassScaleLock, `${mood} bypassScaleLock`).toBe(false);
      } else {
        expect(d.bypassScaleLock, 'glitch bypassScaleLock').toBe(true);
      }
    }
  });

  it('produces clean, monotonic bitcrush and soft-clip drive curves', () => {
    const crush14 = makeBitcrushCurve(14);
    const distinct14 = new Set(Array.from(crush14, (v) => v.toFixed(6)));
    expect(distinct14.size).toBeGreaterThanOrEqual(100);

    const crush100 = makeBitcrushCurve(100);
    const distinct100 = new Set(Array.from(crush100, (v) => v.toFixed(6)));
    expect(distinct100.size).toBeGreaterThanOrEqual(8);

    const drive = makeDriveCurve(0.45);
    let maxAbs = 0;
    for (let i = 0; i < drive.length; i++) {
      maxAbs = Math.max(maxAbs, Math.abs(drive[i]));
      if (i > 0) expect(drive[i]).toBeGreaterThanOrEqual(drive[i - 1] - 1e-6);
    }
    expect(maxAbs).toBeLessThanOrEqual(1.0001);
    const mid = Math.floor(drive.length / 2);
    expect(Math.abs(drive[mid])).toBeLessThan(0.01);
  });

  it('suppresses punctuation prosody & uppercase lift in robot mode and respects audioSync=false', () => {
    const v = { ...defaultVoiceProfile(), punctProsody: true, jitterCents: 120 };
    const robotTok = {
      mood: 'robot',
      motion: { shake: false, wave: false, bounce: false, tornado: false },
      pitchOffset: 0,
      prosody: 'question' as const
    };
    const r = computeCharPitchCents('A', robotTok, 0, v, () => 0.9);
    expect(r.cents).toBe(0);

    const unsynced = getMoodAudioDelta('angry', { shake: true }, 0, 'dramatic', false);
    expect(unsynced.pitchDelta).toBe(0);
    expect(unsynced.driveAmount).toBe(0);
    expect(unsynced.gainMult).toBe(1);
    expect(unsynced.cpsMult).toBe(1);
  });

  it('scales motion tags cleanly across Subtle / Normal / Dramatic and computes token step timing', () => {
    for (const mot of MOTION_LIST) {
      const sub = getMoodAudioDelta(null, { [mot]: true }, 0, 'subtle', true, () => 0.9);
      const dra = getMoodAudioDelta(null, { [mot]: true }, 0, 'dramatic', true, () => 0.9);
      expect(Math.abs(dra.pitchDelta) + dra.vibratoCents + Math.abs(dra.slideDelta)).toBeGreaterThan(
        Math.abs(sub.pitchDelta) + sub.vibratoCents + Math.abs(sub.slideDelta)
      );
    }

    const v = defaultVoiceProfile();
    const fast = getMoodAudioDelta('panic', {}, 0, 'normal', true, () => 0.5);
    const slow = getMoodAudioDelta('tired', {}, 0, 'normal', true, () => 0.5);
    const fastStep = computeTokenStepSec({ ch: 'a', cps: 24 }, v, fast, () => 0.5);
    const slowStep = computeTokenStepSec({ ch: 'a', cps: 24 }, v, slow, () => 0.5);
    expect(slowStep).toBeGreaterThan(fastStep * 1.8);
  });

  it('quantizes cents to scales and computes deterministic hash pitch & note names', () => {
    expect(quantizeCents(110, 'pentatonic')).toBe(0);
    expect(quantizeCents(680, 'major')).toBe(700);
    expect(quantizeCents(125, 'off')).toBe(125);

    const v = { ...defaultVoiceProfile(), pitchMode: 'hash' as const, jitterCents: 100 };
    const tok = {
      mood: null,
      motion: { shake: false, wave: false, bounce: false, tornado: false },
      pitchOffset: 0,
      prosody: null
    };
    const a = computeCharPitchCents('x', tok, 0, v, () => 0.5);
    const b = computeCharPitchCents('x', tok, 5, v, () => 0.5);
    expect(a.cents).toBe(b.cents);
    expect(freqToNoteName(440)).toBe('A4');
  });
});

describe('Dialogue Fonts & Explain Mode (?) Completeness', () => {
  it('resolves built-in and custom uploaded fonts with safe fallback', () => {
    expect(BUILTIN_DIALOGUE_FONTS.length).toBeGreaterThanOrEqual(6);
    const def = resolveDialogueFont(DEFAULT_DIALOGUE_FONT_ID, []);
    expect(def.id).toBe('vt323');
    expect(def.isCustom).toBe(false);

    const custom = resolveDialogueFont('font_custom_1', [
      { id: 'font_custom_1', name: 'Determination', family: 'BleepCustom_1', dataUrl: 'data:font/ttf;base64,AA==' }
    ]);
    expect(custom.isCustom).toBe(true);
    expect(custom.family).toContain('BleepCustom_1');

    const fallback = resolveDialogueFont('missing_font', []);
    expect(fallback.id).toBe('vt323');
  });

  it('has a matching TIPS entry for every data-tip attribute in index.html and >= 35 tips total', () => {
    const html = indexHtml;
    const matches = [...html.matchAll(/data-tip="([^"]+)"/g)].map((m) => m[1]);
    expect(matches.length).toBeGreaterThanOrEqual(35);
    for (const key of matches) {
      expect(TIPS[key], `Missing TIPS entry for data-tip="${key}"`).toBeDefined();
      expect(TIPS[key].title.length).toBeGreaterThan(2);
      expect(TIPS[key].body.length).toBeGreaterThan(10);
    }
    expect(html).toContain('>Beginner<');
    expect(html).not.toContain('>Easy<');
  });

  it('exposes standalone all-tier 2D Vibe Pad and minimize buttons on all workspace panels', () => {
    const requiredPanels = [
      'stagePanel',
      'stageStylePanel',
      'scenePanel',
      'scopePanel',
      'easyPanel',
      'vibePadPanel',
      'sourcePanel',
      'fxPanel',
      'labProsodyPanel',
      'labPresetPanel'
    ];
    for (const id of requiredPanels) {
      expect(indexHtml, `Missing data-collapsible="${id}"`).toContain(`data-collapsible="${id}"`);
      expect(indexHtml, `Missing data-collapse-target="${id}"`).toContain(`data-collapse-target="${id}"`);
    }
    // Confirm vibePadPanel is a sibling panel (not inside easyPanel) and has no default "hidden" class
    expect(indexHtml).toContain('<section id="vibePadPanel" class="panel" data-collapsible="vibePadPanel">');
    // Confirm v0.0.1 release tag & Forge Anvil mascot favicon/logo
    expect(indexHtml).toContain('v0.0.1');
    expect(indexHtml).toContain('<link rel="icon" type="image/svg+xml"');
  });
});

describe('WAV PCM Encoder & CRC32 ZIP Writer', () => {
  it('encodes valid 16-bit and 8-bit RIFF WAV headers with DC removal and -1 dB peak normalization', () => {
    const samples = new Float32Array(100);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = 0.4 + 0.2 * Math.sin((i / samples.length) * Math.PI * 4);
    }

    const wav16 = encodeWav(samples, 44100, 16);
    expect(wav16.length).toBe(44 + 100 * 2);
    expect(new TextDecoder().decode(wav16.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(wav16.slice(8, 12))).toBe('WAVE');
    const view16 = new DataView(wav16.buffer);
    expect(view16.getUint32(24, true)).toBe(44100);
    expect(view16.getUint16(34, true)).toBe(16);

    let maxInt = 0;
    for (let i = 44; i < wav16.length; i += 2) {
      maxInt = Math.max(maxInt, Math.abs(view16.getInt16(i, true)));
    }
    expect(maxInt).toBeGreaterThan(28500);
    expect(maxInt).toBeLessThanOrEqual(29300);

    const wav8 = encodeWav(samples, 22050, 8);
    expect(wav8.length).toBe(44 + 100);
    expect(new DataView(wav8.buffer).getUint16(34, true)).toBe(8);
  });

  it('computes standard IEEE CRC32 and produces a valid ZIP archive', () => {
    const check = crc32(new TextEncoder().encode('123456789'));
    expect(check).toBe(0xcbf43926);

    const zip = buildZipBytes([
      { name: 'hello.txt', data: 'world' },
      { name: 'bin.dat', data: new Uint8Array([1, 2, 3, 4]) }
    ]);
    const dv = new DataView(zip.buffer);
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
    expect(dv.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(dv.getUint16(zip.length - 12, true)).toBe(2);
  });
});

describe('Voice Presets, Share Codes & Engine Drivers', () => {
  it('migrates legacy v2 voice fields and round-trips UTF-8 share codes', () => {
    const migrated = migrateVoiceProfile({ name: 'Retro ★', waveform: 'square', scaleLock: 'free', baseFreq: 210 });
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.waveform).toBe('pulse50');
    expect(migrated.scaleLock).toBe('off');

    const code = encodeVoiceShareCode(migrated);
    const decoded = decodeVoiceShareCode(code);
    expect(decoded.name).toBe('Retro ★');
    expect(decoded.baseFreq).toBe(210);
  });

  it('generates valid Godot 4, Unity TMP, Profile JSON, and MCP bridge scripts', () => {
    const slug = sanitizeSlug('Chill Skeleton!!');
    expect(slug).toBe('chill_skeleton');

    const profile = JSON.parse(buildEngineProfileJson(BUILTIN_PRESETS[0], slug));
    expect(profile.schemaVersion).toBe(3);
    expect(profile.durationMs).toBeGreaterThan(0);
    expect(profile.expressiveAudioSync).toBe(true);

    const gd = generateGodotScript(slug);
    expect(gd).toContain('res://audio/voices/chill_skeleton/voice_profile.json');
    expect(gd).toContain('AudioEffectLowPassFilter');
    expect(gd).toContain('BleepVoice');

    const cs = generateUnityScript(BUILTIN_PRESETS[0], slug);
    expect(cs).toContain('public class BleepDialoguePlayer');
    expect(cs).toContain('DelayedEcho');
    expect(cs).toContain('AudioLowPassFilter');

    const mcp = generateMcpBridgeScript();
    expect(mcp).toContain('get_studio_state');
    expect(mcp).toContain('load_preset');
  });

  it('builds clean debug info and pre-filled GitHub bug report URLs', () => {
    const info = buildDebugInfoText({
      isDesktop: true,
      platform: 'win32',
      tier: 'easy',
      sourceType: 'synth',
      sampleRate: 48000
    });
    expect(info).toContain('8bleep v0.0.1');
    expect(info).toContain('Desktop app (8bleep.exe)');
    expect(info).toContain('Beginner');
    expect(info).toContain('48000 Hz');

    const url = buildBugReportUrl({
      isDesktop: false,
      platform: 'Win32',
      tier: 'lab',
      sourceType: 'hybrid',
      sampleRate: null
    });
    expect(url).toContain('github.com/gitbowi/Bleepforge/issues/new?');
    expect(url).toContain('labels=bug');
    expect(url).toContain('Browser');
    expect(url).toContain('Lab');
  });
});
