<div align="center">

# 🔊 BleepForge Studio

**Give your characters an unforgettable 8-bit voice — right in your browser.**

*No voice actors. No music theory. No scary software setup. Just pure retro RPG charm.*

[![Download BleepForge.exe](https://img.shields.io/badge/Download-BleepForge.exe%20(Windows)-10b981?style=flat-square)](https://github.com/gitbowi/Bleepforge/releases/latest)
[![Standalone HTML](https://img.shields.io/badge/No--Install-Single%20HTML-f59e0b?style=flat-square)](#launch-in-10-seconds)
[![Web Audio API](https://img.shields.io/badge/Audio-Native%20Web%20Audio-38bdf8?style=flat-square)](#under-the-hood-for-engineers--sound-nerds)
[![Game Engines](https://img.shields.io/badge/Export-Godot%204%20%7C%20Unity%20TMP%20%7C%20WAV%20%7C%20WebM-f43f5e?style=flat-square)](#take-your-voice-anywhere-video-audio--game-engines)

</div>

```text
+-----------------------------------------------------------------------+
|  [o_o]  * heya. welcome to BleepForge Studio.                         |
|         * press play, drag a dot, or yell "bah!" into your mic —      |
|           and boom: instant retro RPG character voice.                |
+-----------------------------------------------------------------------+
```

**Jump to:**
[Wait, what is this?](#wait-what-is-a-dialogue-bleep) ·
[Launch in 10 Seconds](#launch-in-10-seconds) ·
[Your First Voice in 60s](#your-first-character-voice-in-60-seconds) ·
[Dialogue Tags](#make-your-characters-act-dialogue-tags) ·
[3 Workspace Tiers](#choose-your-adventure-3-workspace-tiers) ·
[Exports & Engines](#take-your-voice-anywhere-video-audio--game-engines) ·
[Jargon Decoder](#no-shame-audio-jargon-decoder) ·
[Tech Architecture](#under-the-hood-for-engineers--sound-nerds)

---

## Wait, What Is a Dialogue Bleep?

Ever played ***Undertale***, ***Animal Crossing***, ***Ace Attorney***, or ***Banjo-Kazooie*** and noticed how characters don't speak real words — yet you can *instantly* tell who is grumpy, who is a chaotic gremlin, and who is a spooky ghost?

That's the magic of **dialogue bleeps**: every time a letter types onto the screen, a tiny signature sound (*bip-bop-bep!*) plays in sync.

**BleepForge Studio** is a free, offline-friendly creative toybox and sound studio that lets you:
- 🎨 **Design character voices in seconds** by dragging a dot on a pad — or by "stealing" a voice from your own microphone or any audio clip.
- 🎭 **Direct expressive scenes** where `[happy]`, `[angry]`, `[whisper]`, `[spooky]`, and `[shake]` actually change both the **text animation** *and* the **way the voice sounds**.
- 🎬 **Record dialogue videos** (including Green Screen & Transparent backgrounds) for YouTube, TikTok, VTuber streams, and OC animatics.
- 🎮 **Ship straight to your game** with normalized `.wav` packs and drop-in **Godot 4** and **Unity (TextMeshPro)** scripts.

Whether you've **never touched audio software in your life** or you **dream in Web Audio DSP graphs**, BleepForge meets you right where you are.

---

## Launch in 10 Seconds

Pick whichever path feels comfiest:

### Option A: One-Click Windows Desktop App (Easiest!)
No zip to extract. No browser tabs. No address bar. Just download, double-click, and go!

1. Download **`BleepForge.exe`** straight from the **[Latest GitHub Release](https://github.com/gitbowi/Bleepforge/releases/latest)** *(or build it locally with `npm run build:exe`)*.
2. Double-click **`BleepForge.exe`** — it opens in its own standalone desktop window with its own private save folder for your custom voices, portraits, fonts, and scenes.

> 💡 **First-time Windows tip:** Because this is a free, unsigned indie app, Windows Defender SmartScreen may pop up once saying *"Windows protected your PC"*. Click **More info → Run anyway** to launch.
>
> *(Want a Start Menu shortcut installer instead of a single portable `.exe`? Run `npm run build:installer`.)*

### Option B: Zero-Install Browser File (Tiny & Works on Mac/Linux Too!)
No terminal. No downloads. No accounts.

1. Double-click **[`bleepforge.html`](./bleepforge.html)** to open it in any modern browser (Chrome, Edge, Firefox, or Safari).
2. Start making noise! Everything saves privately in your browser.

### Option C: Developer Mode (Live Reload & Tests)
If you want to tinker with the TypeScript source code ([requires Node.js](https://nodejs.org/)):

```bash
npm install
npm run dev        # Web dev server (http://localhost:5173)
npm run desktop    # Launch in a standalone Electron desktop window
```

---

## Your First Character Voice in 60 Seconds

Never used a synthesizer before? Awesome — you're in the right place. Here's your starter quest:

### Quest 1: Pick a Buddy (or Steal a Voice!)
When BleepForge opens, you start in **Beginner** mode. You have two instant ways to get a voice:
- **Click one of the 6 starter characters:** *Chill Skeleton*, *Excited Hero*, *Spooky Ghost*, *Tiny Robot*, *Grumpy Boss*, or *Squeaky Mascot*.
- **Or try `1-Click Steal Voice`:** Drop in any audio file (`.wav`, `.mp3`, `.ogg`) — or click the mic button and say *"bah!"*, *"meep!"*, or *"hrmm!"* for 2 seconds. BleepForge automatically trims the silence, levels the volume, finds the cleanest syllable, and turns it into a playable RPG voice.

### Quest 2: Drag the 2D Vibe Pad
Forget 40 mysterious knobs. Just grab the glowing dot on the **2D Character Vibe Pad**:
- **Drag UP** for tiny, squeaky mascots · **Drag DOWN** for deep, rumbling bosses.
- **Drag LEFT** for smooth, cozy tones · **Drag RIGHT** for crunchy, crusty 8-bit grit.

> 💡 **Fearless Experimenting:** Hate what you just changed? Hit **Undo** (`Ctrl+Z`). Want to compare two ideas side-by-side? Click **Copy A->B** in the header and flip between **A** and **B** to judge by ear!

### Quest 3: Type and Hear Them Talk Back
Make sure **Type to talk** is switched **ON**, click inside the **Dialogue text** box, and start typing. Every keystroke plays your character's voice live! Press `Space` (or click **Play**) to watch and hear the full line roll across the retro monitor.

### Quest 4: Dress the Stage
Open **Stage style, font & portrait** to give your dialogue box its own vibe:
- **4 Box Skins:** *Classic Black*, *Cozy RPG Cream*, *Neon Cyber*, and *Retro Game Boy* (plus custom text/border colors and an optional Speaker Nameplate).
- **6 Built-In Retro Fonts + Custom Upload:** Switch between *Undertale Pixel (VT323)*, *RPG Pixel (Pixelify Sans)*, *8-Bit NES (Silkscreen)*, *Arcade Chunky (Press Start 2P)*, *Studio Mono*, and *Skeleton Comic* — or upload your own `.ttf`, `.otf`, `.woff`, or `.woff2` font.
- **Talking Portraits:** Pick from 6 animated pixel sprites (*Skeleton, Knight, Cat, Robot, Ghost, Slime*) or upload your own **Idle** and **Talk (mouth open)** images! You can even toggle **Auto-pixelate (24×24)** and **Talk hop**.

### Built-In Safety Nets (You Can't Break Anything!)
- **🤔 `Explain: Off/On` button (top bar):** Flip it ON and click the `?` icon next to *any* slider or button to get a plain-English explanation + real example.
- **🧭 Guided Spotlight Tours (`Help` button):** Interactive step-by-step tours tailored to *Beginner*, *Creator*, and *Lab* modes.
- **🎓 `Need help with dialogue?` (6-Lesson Interactive Coach):** Opens a friendly side-by-side trainer right next to your script box that teaches you tags with live checks, hints, and zero judgment.

---

## Make Your Characters Act! (Dialogue Tags)

Want your character to yell, tremble, whisper a secret, or pause for comedic timing? Put invisible stage directions inside **`[square brackets]`** right in your sentence.

When **Audio sync** is ON (the default), tags don't just animate the letters — they **reshape the voice in real time**:

```text
[happy]I baked you a giant cake! [pause:400][sad]Wait... I dropped it.
```

```text
[angry][shake]WHO ATE MY SNACKS?![reset] [pause:0.5s][whisper]...oh, it was me.
```

```text
[excited]You found the [color:yellow][bounce]Golden Key[reset]!
```

### The Beginner's Top 6 Starter Tags
You can click **Text cheatsheet** anytime to preview or insert tags (pro tip: **highlight words first** and click a tag to automatically wrap them with `[reset]`!).

| Tag | What It Does (Screen + Sound) | Try It Like This |
| :--- | :--- | :--- |
| `[happy]` | Bright upward chirp & sunny cadence | `[happy]What a wonderful day!` |
| `[sad]` | Droopy, muffled, slower delivery | `[sad]Oh... I missed the bus.` |
| `[angry]` | Low snarly growl with extra grit | `[angry]Do NOT press that button!` |
| `[shake]` | Trembling letters + rattling voice | `[shake]The whole cavern is shaking!` |
| `[wave]` | Floating ocean letters + smooth pitch swell | `[wave]Drifting through the clouds...` |
| `[pause:400]` | Holds typing for dramatic timing | `Wait for it...[pause:400] NOW!` |

**Two Golden Rules (That's Basically the Whole System!):**
1. **Moods automatically swap out.** Going from `[happy]` to `[sad]` replaces the mood cleanly — no `[reset]` needed between moods.
2. **`[reset]` returns everything to normal.** Motion (`[shake]`), color (`[color:yellow]`), speed, and pitch stay on until the end of the line unless you add `[reset]`.

> **Wait — what does `400` in `[pause:400]` mean?**
> It's **milliseconds** (`1000` = 1 second, `500` = half a second, `200` = a quick beat). Hate math? Just write **`[pause:0.5s]`** instead — BleepForge understands both! (Commas and periods also add natural breathing pauses automatically.)

<details>
<summary><strong>📖 Open the Full Tag Grimoire (All 16 Moods + Motion, Color & Pacing)</strong></summary>

#### Upbeat & Warm Moods
- `[happy]` — Bright upward chirp, sunny lift, upbeat cadence
- `[excited]` — Racing chiptune major-triad arpeggios & fast energy
- `[silly]` — Cartoon boing-yoink pitch seesaw with playful swing
- `[proud]` — Regal brassy fanfare with bold accents & vibrato

#### Heavy & Soft Moods
- `[sad]` — Weeping minor droop, warm lowpass filter & slow vibrato
- `[tired]` — Exhausted yawning pitch slump, dark tone, half-speed
- `[whisper]` — Hushed breathy air-hiss with quiet voice tone
- `[nervous]` — Shivering rapid vocal tremor with hesitant stammers

#### Intense & Sharp Moods
- `[angry]` — Low guttural 52 Hz snarl, overdrive bark & hard grit
- `[shout]` — Loud strained megaphone yell with upper-mid punch
- `[panic]` — Frantic climbing siren pitch, rapid tremor & hyper pace
- `[sarcastic]` — Nasal eye-roll drawl with mocking pitch scoops

#### Stylized Character FX Moods
- `[spooky]` — Haunted theremin wobble, hollow cavern filter & ghost echo
- `[robot]` — Dead-flat zero-glide 115 Hz metallic ring-mod vocoder
- `[glitch]` — Corrupted ROM pitch tears, heavy bitcrush & dropouts
- `[dizzy]` — Seasick warped-tape vibrato & swirling tempo swing

#### Motion, Color & Pacing (Stackable!)
- `[shake]` · `[wave]` · `[bounce]` · `[tornado]` — Audio-synced kinetic text motion
- `[color:yellow]` or `[color:#38bdf8]` — Colored text *(visual-only, never distorts voice)*
- `[rainbow]` — Animated rainbow text *(visual-only)*
- `[pause:400]` or `[pause:0.5s]` — Timed beat pause (`0`–`5000 ms`)
- `[speed:12]` — Typing speed in characters per second (`8` slow-mo, `24` normal, `45` hyper)
- `[pitch:+250]` — Shift pitch in musical cents (`+100` = 1 piano key up, `-1200` = 1 octave down)
- `[reset]` — Clears all active mood, motion, color, speed, and pitch overrides

*(Creator & Lab modes also let you switch **Expression Intensity** between `Subtle`, `Normal`, and `Dramatic`.)*

</details>

---

## Choose Your Adventure: 3 Workspace Tiers

BleepForge grows with you instead of burying you in buttons on day one. **Switch tiers anytime in the top header — you'll never lose your active voice!** (And every panel can be collapsed with `[-]` and remembers its state across reloads.)

| Tier | Best For | What Unlocks |
| :--- | :--- | :--- |
| 🌱 **Beginner** | First-timers, storytellers, quick experiments | 6 character presets, **2D Vibe Pad**, 4 plain-English sliders, **1-Click Steal Voice** (file or 2s mic), Stage Customization, Text Cheatsheet, and the 6-lesson Dialogue Coach. |
| 🎨 **Creator** | Animatic makers, YouTubers, indie hobbyists | **Interactive Waveform Slicer** (scroll-wheel zoom, clickable **Auto-Find Bleeps** pins `#1–#5`, 4-slot Multi-Slice Pool, Window Scrub, Zero-Crossing Snap, Normalize & Reverse), **Retro FX**, **Mutate Voice (±15%)**, Expression Intensity, and the **Multi-Speaker Scene Queue** (direct full back-and-forth conversations!). |
| 🧪 **Lab** | Sound designers, chiptune nerds, game devs | Hardware NES/Game Boy **Pulse Duty Cycles** (`12.5%`, `25%`, `50%`, `75%`), **15-bit LFSR chip noise**, **2-Band Vowel Formants** (`Ah/Eh/Ee/Oh/Oo`), **Hybrid Mode** (sample click + synth body), **Musical Prosody** (Scale Lock, Deterministic Letter Hash, Punctuation Inflection), Live **Oscilloscope + Peak LED**, shareable **Base64 Voice Codes**, and portable **Cast Packs (`.bleeppack.json`)**. |

---

## Take Your Voice Anywhere (Video, Audio & Game Engines)

Made a voice you love? Click **Record video** or open **Engine Bridge** to take it into the real world:

### 🎬 For Animatics, YouTube, TikTok & Streams
- Click **Record video** to capture either the **Current Line** or your entire **Multi-Speaker Scene** as a `.webm` clip with synced audio.
- Choose **16:9 Widescreen** or **1:1 Square**, and pick **Theme BG**, **Green Screen**, or **Transparent** capture background so you can drop dialogue boxes straight onto your video timeline.

### 🎵 For Audio Editors & General Sound Effects
- Export a **Single Bleep `.wav`**, a **Full Dialogue / Full Scene `.wav`**, or a **6-WAV Pre-Baked Round-Robin `.zip`** (so your character never sounds robotic or repetitive).
- Choose sample rate (`22.05 / 44.1 / 48 kHz`) and bit depth (`8-bit unsigned` or `16-bit PCM`), with automatic DC-offset removal and `-1 dB` peak normalization.

### 🎮 For Godot 4 & Unity (TextMeshPro)
- Export a **Godot 4 Pack (`.zip`)** or **Unity TMP Pack (`.zip`)** containing your normalized `.wav` bleeps, a `voice_profile.json` (`schemaVersion: 3`), and a ready-to-drop script:
  - **`BleepDialoguePlayer.gd` (Godot 4):** Drives `RichTextLabel` BBCode + `AudioStreamPlayer` with mood/prosody parity and a dedicated `BleepVoice` audio bus.
  - **`BleepDialoguePlayer.cs` (Unity TMP):** Drives TextMeshPro with a built-in vertex-mesh animator in `Update()` for true `[shake]`, `[wave]`, `[bounce]`, `[tornado]`, and `[rainbow]` parity.
- **Direct Folder Sync:** In supported browsers (Chromium), write `.wav`, `voice_profile.json`, and driver scripts directly into your local Godot/Unity project folder in one click (automatic `.zip` fallback elsewhere).

### 🤖 For AI & IDE Workflows (Antigravity MCP)
- Connect BleepForge to a local WebSocket MCP bridge (`ws://127.0.0.1:8765`) with a live bridge console, **Test Ping**, downloadable `bleepforge-mcp.mjs`, and copy-paste `mcp_config.json` snippet.

---

## No-Shame Audio Jargon Decoder

Seeing words like *Formant* or *Cents* in Creator/Lab mode? Here's the plain-English cheat sheet:

- **Hz (Frequency):** How low or high the base voice is. Think `110–160 Hz` for grumpy bosses/skeletons, `400–650 Hz` for tiny energetic mascots.
- **Cents:** Tiny musical pitch steps. `100 cents` = 1 piano key (1 semitone). `1200 cents` = 1 full octave.
- **Pitch Jitter:** Adds tiny random pitch wiggles per letter so speech sounds alive instead of like a microwave beep.
- **Pitch Slide:** Makes each bleep glide up (*chirpy!*) or droop down (*chill/sleepy*) as it plays.
- **Bitcrush:** Makes the audio crunchier and more pixelated, like an old handheld game cartridge.
- **Duty Cycle (`12.5%`, `25%`, `50%`):** The classic NES/Game Boy waveform thickness — `50%` is hollow and woody, `25%` is bright classic chiptune, `12.5%` is thin and nasal.
- **Vowel Formants (`Ah/Eh/Ee/Oh/Oo`):** Dual tone filters that make a simple beep sound uncannily like a human mouth shaping a vowel.
- **Monophonic Choke:** Smoothly cuts off the previous letter's bleep (over 4 ms) when the next letter speaks, keeping fast typing crisp instead of muddy.
- **Zero-Crossing Snap:** Automatically places sample cuts where the wave crosses zero volume so your sliced audio doesn't make harsh clicking pops.
- **Prosody:** The musical rhythm of speech — raising pitch before a `?`, dropping at a `.`, or locking every letter to a musical scale like **Pentatonic** so your character practically sings.

---

## Handy Keyboard Shortcuts

*(Active whenever your cursor isn't inside a text input)*

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Stop dialogue |
| `Shift + Space` | Play a 1-second context preview around your active sample slice |
| `B` | Audition a single bleep |
| `1` – `4` | Switch to and audition Sample Slice Slots 1–4 |
| `←` / `→` | Nudge the active sample slice by `1 ms` (`Shift + ←/→` for `10 ms`) |
| `Ctrl + Z` | Undo voice edit (`Cmd + Z` on macOS) |
| `Ctrl + Y` or `Ctrl + Shift + Z` | Redo voice edit |
| `Esc` | Close active modal, drawer, tooltip, or spotlight tour |

---

## Under the Hood (For Engineers & Sound Nerds)

BleepForge's core web app has **zero runtime dependencies** — pure TypeScript, HTML5 Canvas, IndexedDB, and the native Web Audio API — and ships in three formats: a standard Vite web app, a single self-contained HTML bundle (`bleepforge.html`), and a standalone **Electron** Windows desktop app (`release/BleepForge.exe`).

In desktop mode (`electron/main.cjs`), BleepForge serves `dist/` over a fixed, privileged custom origin (`bleepforge://app`) so `IndexedDB`, `localStorage`, microphone capture (`1-Click Steal Voice`), and File System Access (`Direct Folder Sync`) persist reliably even across portable `.exe` launches.

<details>
<summary><strong>⚙️ Audio Engine, DSP Graph & Storage Architecture</strong></summary>

### Timing & Visual Sync
- Uses a **sample-accurate Web Audio lookahead scheduler** (scheduling ahead on `audioCtx.currentTime`) paired with an event queue drained inside `requestAnimationFrame` so dialogue glyphs, portrait mouth frames, and bleeps stay tightly locked without `setInterval` drift.

### Signal Chain
```text
Source (8-bit PeriodicWave Synth / Sample Slicer / Hybrid Transient+Synth)
  └─► 15-bit Stepped LFSR Noise Blend (optional)
       └─► Gain Envelope + 4 ms Monophonic Choke
            └─► Per-Note Expressive Mood Filter / Ring-Mod / Overdrive
                 └─► 2-Band Vowel Formant BiquadFilters (Ah/Eh/Ee/Oh/Oo)
                      └─► WaveShaper Bitcrusher
                           └─► Retro Speaker Bandpass Filter
                                └─► Master Gain
                                     └─► Safety Peak Limiter (DynamicsCompressor, -3 dB)
                                          ├─► Idle-Aware AnalyserNode (Oscilloscope) ─► Destination
                                          └─► MediaStreamAudioDestinationNode (WebM Capture)
```

### Offline Rendering, Packaging & Persistence
- **Offline WAV Export (`src/core/wav.ts`):** Renders via `OfflineAudioContext` with DC-offset removal, `-1 dB` peak normalization, and `8-bit unsigned` or `16-bit PCM` RIFF WAV encoding.
- **Pure-TS ZIP Writer (`src/core/zip.ts`):** Zero-dependency CRC32 Store-mode `.zip` builder for Round-Robin, Godot 4, and Unity TMP packs.
- **Client-Side Storage (`src/storage/db.ts`):** IndexedDB (`BleepForgeDB_v3`) persists custom voices (storing cropped sample PCM + padding), custom portraits (auto-downscaled to max `96×96`), saved multi-speaker scenes, and uploaded fonts; `localStorage` auto-saves the active workspace draft and collapsed panel layout.

</details>

<details>
<summary><strong>📁 Repository Map</strong></summary>

```text
Bleepforge/
├── bleepforge.html          # Zero-install standalone single-file browser build
├── index.html               # App shell & studio layout
├── electron/
│   ├── main.cjs             # Desktop window, bleepforge:// protocol & permissions
│   └── preload.cjs          # Sandboxed desktop bridge
├── scripts/
│   ├── generate-icon.mjs    # Generates crisp multi-size pixel-art icon.ico / icon.png
│   └── launch-desktop.mjs   # Clean Electron dev launcher
├── build/                   # Generated desktop app icons (icon.ico, icon.png)
├── release/                 # Built desktop binaries (BleepForge.exe, gitignored)
├── src/
│   ├── main.ts              # Entrypoint
│   ├── types.ts             # Shared TypeScript interfaces & schema v3 types
│   ├── audio/
│   │   ├── engine.ts        # Web Audio synth, sample slicer, lookahead & offline render
│   │   └── curves.ts        # Bitcrush & overdrive WaveShaper transfer curves
│   ├── core/
│   │   ├── parser.ts        # Forgiving dialogue tag parser, validator & cursor context
│   │   ├── prosody.ts       # Pitch mapping, scale quantization & mood audio deltas
│   │   ├── coach.ts         # 6-lesson interactive dialogue coach & mistake diagnostics
│   │   ├── engineDrivers.ts # Godot 4 (.gd), Unity TMP (.cs), voice_profile & MCP bridge generators
│   │   ├── wav.ts           # 8-bit / 16-bit PCM WAV encoder
│   │   └── zip.ts           # Zero-dependency CRC32 ZIP builder
│   ├── data/
│   │   ├── constants.ts     # Tooltips, 16 moods, 4 motions, box skins, scales & formants
│   │   ├── presets.ts       # 6 built-in character voices + Base64 share-code codec
│   │   ├── fonts.ts         # 6 built-in pixel/RPG fonts + custom FontFace loader
│   │   └── portraits.ts     # 6 built-in pixel portraits + image downscaler/pixelator
│   ├── storage/
│   │   └── db.ts            # IndexedDB (BleepForgeDB_v3) & workspace auto-save draft
│   ├── styles/
│   │   └── main.css         # Deep-slate studio UI styling
│   └── ui/
│       ├── app.ts           # Studio controller, tours, shortcuts & export workflows
│       ├── canvas.ts        # High-DPI dialogue stage, 2D Vibe Pad, waveform & oscilloscope
│       └── state.ts         # Centralized reactive studio state
└── tests/
    └── core.test.ts         # Vitest unit test suite (parser, prosody, coach, WAV, ZIP, drivers)
```

</details>

<details>
<summary><strong>🛠️ Developer Scripts</strong></summary>

```bash
npm run dev              # Start Vite dev server with hot reload
npm run desktop          # Build dist/ and launch Electron desktop app
npm run build:exe        # Build single-file portable Windows release/BleepForge.exe
npm run build:installer  # Build Windows NSIS installer in release/
npm run build:icon       # Regenerate build/icon.ico & build/icon.png from pixel art
npm run typecheck        # Run TypeScript type checks (tsc --noEmit)
npm test                 # Run Vitest unit test suite once
npm run test:watch       # Run Vitest in watch mode
npm run build            # Typecheck + build production bundle to dist/
npm run build:standalone # Build single-file HTML bundle to dist-standalone/index.html
npm run preview          # Preview the production dist/ build locally
```

</details>

---

<div align="center">

`* You are filled with DETERMINATION... and 8-bit pulse waves.`

Download **[`BleepForge.exe`](https://github.com/gitbowi/Bleepforge/releases/latest)** (or open [`bleepforge.html`](./bleepforge.html)), press **Play**, and give your next character a voice!

</div>
