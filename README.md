<div align="center">

<img src="./build/icon.png" alt="8bleep icon" width="72" height="72" />

# 8bleep

**An 8-bit RPG dialogue voice maker that runs offline on Windows or straight in your browser.**

[![Download 8bleep.exe](https://img.shields.io/badge/Download-8bleep.exe%20(Windows)-10b981?style=flat-square)](https://github.com/gitbowi/Bleepforge/releases/latest)
[![Standalone HTML](https://img.shields.io/badge/All%20OS-8bleep.html-f59e0b?style=flat-square)](#getting-started)
[![Web Audio](https://img.shields.io/badge/Audio-Web%20Audio%20API-38bdf8?style=flat-square)](#technical-details)
[![Exports](https://img.shields.io/badge/Export-Godot%204%20%7C%20Unity%20TMP%20%7C%20WAV%20%7C%20WebM-f43f5e?style=flat-square)](#exporting-video-audio-and-game-assets)

</div>

```text
+-----------------------------------------------------------------------+
|  [o_o]  * heya. welcome to 8bleep.                                    |
|         * press play, drag the pad, or yell "bah!" into your mic      |
|           to make a retro RPG character voice in a few seconds.       |
+-----------------------------------------------------------------------+
```

**Quick links:**
[What is a dialogue bleep?](#what-is-a-dialogue-bleep) ·
[Getting started](#getting-started) ·
[Making your first voice](#making-your-first-voice) ·
[Dialogue tags](#dialogue-tags) ·
[Workspace modes](#workspace-modes) ·
[Exporting](#exporting-video-audio-and-game-assets) ·
[Audio glossary](#audio-terms-in-plain-english) ·
[Technical details](#technical-details)

---

## What is a dialogue bleep?

In games like *Undertale*, *Animal Crossing*, *Ace Attorney*, and *Banjo-Kazooie*, characters don't have full voice acting. Instead, every letter that appears in the dialogue box plays a tiny signature sound ("bip-bop-bep"), and somehow you immediately know who's grumpy, who's panicking, and who's a ghost.

**8bleep** lets you build those voices yourself without needing music theory or a DAW:

- **Make voices by feel:** Drag a dot on a 2D pad, tweak a preset, or record 2 seconds into your mic and turn it into a playable voice.
- **Add acting with simple text tags:** Write `[happy]`, `[angry]`, `[whisper]`, `[spooky]`, or `[shake]` inside your dialogue to animate the letters *and* change how the voice sounds at the same time.
- **Record video clips:** Export dialogue boxes straight to `.webm` (with Green Screen or Transparent backgrounds) for animatics, YouTube, TikTok, or streams.
- **Drop straight into games:** Export normalized `.wav` packs along with ready-to-use **Godot 4** (`.gd`) and **Unity TextMeshPro** (`.cs`) scripts.

---

## Getting started

### Windows app (easiest)
1. Download **`8bleep.exe`** from the **[Latest Release](https://github.com/gitbowi/Bleepforge/releases/latest)** (no zip to extract, no installer required).
2. Double-click **`8bleep.exe`** to open it in its own desktop window. Your custom voices, portraits, fonts, and scenes save locally in the app's own folder.

> **Note for Windows SmartScreen:** Since this is a free, unsigned indie app, Windows Defender may show *"Windows protected your PC"* the first time you open it. Click **More info -> Run anyway** to run it.
>
> Want a traditional installer with Start Menu shortcuts instead? Build one locally with `npm run build:installer`.

### Single HTML file (Windows, macOS, Linux)
1. Download or open **[`8bleep.html`](./8bleep.html)** in Chrome, Edge, Firefox, or Safari.
2. That's it. Everything runs locally and saves in your browser.

### Run from source (for developers)
Requires [Node.js](https://nodejs.org/):

```bash
npm install
npm run dev        # Web dev server (http://localhost:5173)
npm run desktop    # Launch in the Electron desktop window
```

---

## Making your first voice

If you've never touched synth software before, start in **Beginner** mode (the default) and try these 4 steps:

1. **Pick a preset or steal a voice.**
   Click one of the 6 starter voices (*Chill Skeleton*, *Excited Hero*, *Spooky Ghost*, *Tiny Robot*, *Grumpy Boss*, *Squeaky Mascot*), or click **1-Click Steal Voice** and either drop an audio file or say *"bah!"* / *"meep!"* into your mic for 2 seconds. 8bleep trims the silence, evens out the volume, grabs the cleanest syllable, and turns it into a voice.

2. **Drag the 2D Vibe Pad.**
   Move the dot **Up/Down** to go from deep bosses to squeaky mascots, and **Left/Right** to go from smooth tones to crunchy 8-bit grit.
   *Tip:* Hit **Undo** (`Ctrl+Z`) if you go too far, or click **Copy A->B** in the top bar to compare two versions of your voice side by side.

3. **Type and listen.**
   Leave **Type to talk** turned ON, click in the dialogue box, and type anything. Every key plays your voice live. Press `Space` (or click **Play**) to play the whole line on the dialogue screen.

4. **Style the dialogue box.**
   Open **Stage style, font & portrait** to switch between 4 box skins (*Classic Black*, *Cozy RPG Cream*, *Neon Cyber*, *Retro Game Boy*), pick from 6 built-in retro fonts (or upload `.ttf/.otf/.woff/.woff2`), and choose a built-in animated pixel portrait or upload your own **Idle** and **Talk (mouth open)** images.

### Built-in help if you get stuck
- **Explain mode (`Explain: Off/On` in the top bar):** Turns on clickable `?` buttons next to every slider and setting with plain-English explanations and examples.
- **Guided tours (`Help` button):** Short interactive walkthroughs for Beginner, Creator, and Lab modes.
- **Dialogue coach (`Need help with dialogue?`):** A 6-lesson interactive trainer right beside the text box that checks your tags and gives hints as you type.

---

## Dialogue tags

Wrap stage directions in **`[square brackets]`** anywhere inside your line. When **Audio sync** is ON, tags change both the text animation and the voice delivery:

```text
[happy]I baked you a giant cake! [pause:400][sad]Wait... I dropped it.
```

```text
[angry][shake]WHO ATE MY SNACKS?![reset] [pause:0.5s][whisper]...oh, it was me.
```

```text
[excited]You found the [color:yellow][bounce]Golden Key[reset]!
```

### Top 6 starter tags
Click **Text cheatsheet** inside the app to test or insert tags. If you highlight words first and click a tag, 8bleep wraps the selection and adds `[reset]` at the end automatically.

| Tag | Effect (visual + audio) | Example |
| :--- | :--- | :--- |
| `[happy]` | Upward pitch chirp and upbeat rhythm | `[happy]What a wonderful day!` |
| `[sad]` | Droopy pitch, softer tone, slower pace | `[sad]Oh... I missed the bus.` |
| `[angry]` | Low growl with extra grit | `[angry]Do NOT press that button!` |
| `[shake]` | Rattling letters and trembling voice | `[shake]The whole cavern is shaking!` |
| `[wave]` | Floating wave letters and smooth pitch swell | `[wave]Drifting through the clouds...` |
| `[pause:400]` | Pauses typing for dramatic timing | `Wait for it...[pause:400] NOW!` |

**Two quick rules:**
1. **Moods replace each other.** Putting `[sad]` after `[happy]` switches moods cleanly without needing `[reset]`.
2. **`[reset]` clears everything back to normal.** Motion (`[shake]`), colors (`[color:yellow]`), speed, and pitch stay on until the end of the line unless you write `[reset]`.

> **What does `400` in `[pause:400]` mean?**
> Milliseconds (`1000` = 1 second, `500` = half a second, `200` = a quick beat). If you'd rather think in seconds, write **`[pause:0.5s]`** instead. Commas and periods also add short natural pauses on their own.

<details>
<summary><strong>Full tag reference (all 16 moods, motion, color, and pacing)</strong></summary>

#### Upbeat & Warm
- `[happy]`: Bright upward chirp, sunny lift, upbeat cadence
- `[excited]`: Fast chiptune major-triad arpeggios and high energy
- `[silly]`: Cartoon boing-yoink pitch seesaw with playful swing
- `[proud]`: Bold brassy fanfare accents and vibrato

#### Heavy & Soft
- `[sad]`: Minor pitch droop, warm lowpass filter, slow vibrato
- `[tired]`: Yawning pitch slump, dark filter, half speed
- `[whisper]`: Quiet breathy highpass air-hiss
- `[nervous]`: Fast vocal tremor with hesitant stammers

#### Intense & Sharp
- `[angry]`: Low 52 Hz snarl, overdrive bark, heavy grit
- `[shout]`: Loud strained megaphone yell
- `[panic]`: Climbing siren pitch, fast tremor, frantic speed
- `[sarcastic]`: Nasal drawl with mocking pitch scoops

#### Character FX
- `[spooky]`: Haunted theremin wobble, hollow filter, ghost echo
- `[robot]`: Flat zero-glide 115 Hz metallic ring-mod vocoder
- `[glitch]`: Corrupted pitch tears, heavy bitcrush, audio dropouts
- `[dizzy]`: Warped-tape vibrato and swaying tempo

#### Motion, Color & Pacing (stackable)
- `[shake]`, `[wave]`, `[bounce]`, `[tornado]`: Audio-synced text motion
- `[color:yellow]` or `[color:#38bdf8]`: Text color *(visual-only)*
- `[rainbow]`: Animated rainbow text *(visual-only)*
- `[pause:400]` or `[pause:0.5s]`: Timed hold (`0` to `5000 ms`)
- `[speed:12]`: Typing speed in characters per second (`8` slow, `24` normal, `45` fast)
- `[pitch:+250]`: Pitch shift in cents (`+100` = 1 piano key up, `-1200` = 1 octave down)
- `[reset]`: Clears active mood, motion, color, speed, and pitch overrides

*(Creator and Lab modes also include an **Expression Intensity** selector: `Subtle`, `Normal`, or `Dramatic`.)*

</details>

---

## Workspace modes

You can switch between **Beginner**, **Creator**, and **Lab** in the top header anytime without losing your current voice. Every panel can also be collapsed with `[-]` and remembers its layout across reloads.

| Mode | Best for | What's included |
| :--- | :--- | :--- |
| **Beginner** | First-timers, writers, quick voice sketching | 6 character presets, 2D Vibe Pad, 4 simple sliders, 1-Click Steal Voice (file or 2s mic), stage styling, Text Cheatsheet, and the 6-lesson Dialogue Coach. |
| **Creator** | Animatics, YouTube/TikTok videos, indie projects | Interactive waveform slicer (scroll-wheel zoom, clickable **Auto-Find Bleeps** pins `#1-#5`, 4-slot Multi-Slice Pool, Window Scrub, Zero-Crossing Snap, Normalize & Reverse), Retro FX, **Mutate Voice (+/-15%)**, Expression Intensity, and the **Multi-Speaker Scene Queue**. |
| **Lab** | Sound designers, chiptune fans, game devs | NES/Game Boy **Pulse Duty Cycles** (`12.5%`, `25%`, `50%`, `75%`), 15-bit LFSR chip noise, 2-Band Vowel Formants (`Ah/Eh/Ee/Oh/Oo`), **Hybrid Mode** (sample click + synth tone), Musical Prosody (Scale Lock, Deterministic Letter Hash, Punctuation Inflection), Live Oscilloscope + Peak LED, Base64 voice share codes, and portable **Cast Packs (`.bleeppack.json`)**. |

---

## Exporting video, audio, and game assets

### Video clips (`.webm`)
Click **Record video** to capture either the **Current Line** or your full **Multi-Speaker Scene** with synced audio. Pick **16:9** or **1:1**, and choose **Theme BG**, **Green Screen**, or **Transparent** background for easy video editing.

### Audio files (`.wav` & round-robin `.zip`)
Open **Engine Bridge** to export:
- Single Bleep `.wav`
- Full Dialogue or Full Scene `.wav`
- 6-WAV Pre-Baked Round-Robin `.zip` (avoids repetitive machine-gun bleeps)

Supports `22.05 / 44.1 / 48 kHz` and `8-bit unsigned` or `16-bit PCM`, with automatic DC-offset removal and `-1 dB` peak normalization.

### Godot 4 and Unity (TextMeshPro)
Export a drop-in **Godot 4 Pack (`.zip`)** or **Unity TMP Pack (`.zip`)** with normalized `.wav` bleeps, `voice_profile.json` (`schemaVersion: 3`), and pre-wired scripts:
- **`BleepDialoguePlayer.gd` (Godot 4):** Drives `RichTextLabel` BBCode + `AudioStreamPlayer` with mood/prosody parity and a `BleepVoice` audio bus.
- **`BleepDialoguePlayer.cs` (Unity TMP):** Drives TextMeshPro with a built-in vertex-mesh animator in `Update()` for `[shake]`, `[wave]`, `[bounce]`, `[tornado]`, and `[rainbow]`.

On Chromium browsers and the Windows desktop app, **Direct Folder Sync** can write these files straight into your local project folder in one click.

### Local WebSocket MCP bridge
Connect 8bleep to a local WebSocket MCP bridge (`ws://127.0.0.1:8765`) with a live console, **Test Ping**, downloadable `8bleep-mcp.mjs`, and copy-paste `mcp_config.json`.

---

## Audio terms in plain English

If you switch into Creator or Lab mode and run into unfamiliar audio words, here's what they mean:

- **Hz (Frequency):** How low or high the base voice is. Around `110-160 Hz` sounds like a deep boss or skeleton; `400-650 Hz` sounds like a tiny mascot.
- **Cents:** Small musical pitch steps. `100 cents` = 1 piano key (semitone). `1200 cents` = 1 octave.
- **Pitch Jitter:** Tiny random pitch variations per letter so speech sounds natural instead of robotic.
- **Pitch Slide:** Glides each bleep up (chirpy) or down (relaxed/grumpy) as it plays.
- **Bitcrush:** Lowers audio resolution for crunchy retro handheld grit.
- **Duty Cycle (`12.5%`, `25%`, `50%`):** Classic NES/Game Boy square-wave thickness. `50%` is hollow and woody, `25%` is bright classic chiptune, `12.5%` is thin and nasal.
- **Vowel Formants (`Ah/Eh/Ee/Oh/Oo`):** Dual filters tuned to human vowel frequencies so synth waves sound vocal.
- **Monophonic Choke:** Fades out the previous letter over 4 ms when the next letter plays, keeping fast dialogue crisp instead of muddy.
- **Zero-Crossing Snap:** Places sample cuts where the wave crosses zero volume so slices don't click or pop.
- **Prosody:** Speech melody, such as bending pitch up before `?`, dropping at `.`, or locking notes to a musical scale like **Pentatonic**.

---

## Keyboard shortcuts

*(Works whenever your cursor isn't inside a text field)*

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Stop dialogue |
| `Shift + Space` | Play 1-second context preview around active sample slice |
| `B` | Audition a single bleep |
| `1` to `4` | Switch to and audition Sample Slice Slots 1 to 4 |
| `Left` / `Right` | Nudge active sample slice by `1 ms` (`Shift` for `10 ms`) |
| `Ctrl + Z` | Undo voice edit (`Cmd + Z` on macOS) |
| `Ctrl + Y` or `Ctrl + Shift + Z` | Redo voice edit |
| `Esc` | Close active modal, drawer, tooltip, or tour |

---

## Technical details

The web app itself has zero runtime dependencies (TypeScript, HTML5 Canvas, IndexedDB, and the Web Audio API). It builds into a standard Vite bundle, a single standalone HTML file (`8bleep.html`), and a portable Windows Electron app (`release/8bleep.exe`).

In desktop mode (`electron/main.cjs`), 8bleep serves `dist/` from a fixed privileged origin (`app://8bleep`) so `IndexedDB`, `localStorage`, microphone capture, and File System Access persist reliably across portable `.exe` launches.

<details>
<summary><strong>Audio engine, DSP chain, and storage</strong></summary>

### Timing & Sync
- Uses a sample-accurate Web Audio lookahead scheduler (`audioCtx.currentTime`) paired with an event queue drained in `requestAnimationFrame` so glyphs, portrait mouth frames, and bleeps stay in sync without timer drift.

### Signal Chain
```text
Source (8-bit PeriodicWave Synth / Sample Slicer / Hybrid Transient+Synth)
  -> 15-bit Stepped LFSR Noise Blend (optional)
     -> Gain Envelope + 4 ms Monophonic Choke
        -> Per-Note Expressive Mood Filter / Ring-Mod / Overdrive
           -> 2-Band Vowel Formant BiquadFilters (Ah/Eh/Ee/Oh/Oo)
              -> WaveShaper Bitcrusher
                 -> Retro Speaker Bandpass Filter
                    -> Master Gain
                       -> Safety Peak Limiter (DynamicsCompressor, -3 dB)
                          +-> Idle-Aware AnalyserNode (Oscilloscope) -> Destination
                          +-> MediaStreamAudioDestinationNode (WebM Capture)
```

### Offline Rendering & Storage
- **Offline WAV (`src/core/wav.ts`):** Renders via `OfflineAudioContext` with DC-offset removal, `-1 dB` peak normalization, and `8-bit unsigned` or `16-bit PCM` RIFF WAV encoding.
- **Pure-TS ZIP (`src/core/zip.ts`):** Zero-dependency CRC32 Store-mode `.zip` writer for Round-Robin, Godot 4, and Unity TMP packs.
- **Local Storage (`src/storage/db.ts`):** IndexedDB (`8bleepDB_v3`) stores custom voices (cropped sample PCM + padding), custom portraits (downscaled to max `96x96`), saved scenes, and uploaded fonts. `localStorage` auto-saves the active workspace draft and collapsed panel states.

</details>

<details>
<summary><strong>Project structure</strong></summary>

```text
8bleep/
├── 8bleep.html              # Standalone single-file browser build
├── index.html               # App shell & layout
├── electron/
│   ├── main.cjs             # Desktop window, app://8bleep protocol & permissions
│   └── preload.cjs          # Sandboxed desktop bridge
├── scripts/
│   ├── generate-icon.mjs    # Generates multi-size pixel-art icon.ico / icon.png
│   └── launch-desktop.mjs   # Local Electron launcher
├── build/                   # Generated desktop app icons (icon.ico, icon.png)
├── release/                 # Built desktop binaries (8bleep.exe, gitignored)
├── src/
│   ├── main.ts              # Entrypoint
│   ├── types.ts             # Shared TypeScript interfaces & schema v3 types
│   ├── audio/
│   │   ├── engine.ts        # Web Audio synth, sample slicer, lookahead & offline render
│   │   └── curves.ts        # Bitcrush & overdrive WaveShaper transfer curves
│   ├── core/
│   │   ├── parser.ts        # Dialogue tag parser, validator & cursor context
│   │   ├── prosody.ts       # Pitch mapping, scale quantization & mood audio deltas
│   │   ├── coach.ts         # 6-lesson interactive dialogue coach & mistake checks
│   │   ├── engineDrivers.ts # Godot 4 (.gd), Unity TMP (.cs), profile JSON & MCP bridge
│   │   ├── wav.ts           # 8-bit / 16-bit PCM WAV encoder
│   │   └── zip.ts           # Zero-dependency CRC32 ZIP builder
│   ├── data/
│   │   ├── constants.ts     # Tooltips, 16 moods, 4 motions, box skins, scales & formants
│   │   ├── presets.ts       # 6 built-in character voices + Base64 share-code codec
│   │   ├── fonts.ts         # 6 built-in pixel/RPG fonts + custom FontFace loader
│   │   └── portraits.ts     # 6 built-in pixel portraits + image downscaler/pixelator
│   ├── storage/
│   │   └── db.ts            # IndexedDB (8bleepDB_v3) & workspace auto-save draft
│   ├── styles/
│   │   └── main.css         # Dark slate UI styles
│   └── ui/
│       ├── app.ts           # Main app controller, tours, shortcuts & export workflows
│       ├── canvas.ts        # High-DPI dialogue stage, 2D Vibe Pad, waveform & oscilloscope
│       └── state.ts         # Centralized reactive app state
└── tests/
    └── core.test.ts         # Vitest unit tests (parser, prosody, coach, WAV, ZIP, drivers)
```

</details>

<details>
<summary><strong>npm scripts</strong></summary>

```bash
npm run dev              # Start Vite dev server
npm run desktop          # Build dist/ and launch Electron desktop window
npm run build:exe        # Build portable Windows release/8bleep.exe
npm run build:installer  # Build Windows NSIS installer in release/
npm run build:icon       # Regenerate build/icon.ico & build/icon.png
npm run typecheck        # Run TypeScript checks (tsc --noEmit)
npm test                 # Run Vitest unit tests
npm run test:watch       # Run Vitest in watch mode
npm run build            # Typecheck + build production bundle to dist/
npm run build:standalone # Build single-file HTML bundle to dist-standalone/index.html
npm run preview          # Preview production dist/ build locally
```

</details>

---

## Found a bug?

Click **Help -> Report a bug on GitHub** inside 8bleep to open a pre-filled issue with your app version and environment info, or open one directly on the [Issues page](https://github.com/gitbowi/Bleepforge/issues/new/choose).

