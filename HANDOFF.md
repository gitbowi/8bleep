# Project Handoff: BleepForge v3

> **Instructions for the new chat:** I am continuing development on **BleepForge v3** (currently a single-file web app in `bleepforge.html`). Read this summary to understand the full vision, architecture, implemented features, and recent fixes before we continue. *(I will also attach or paste `bleepforge.html` if we are making direct code edits.)*

---

## 1. Core Concept
**BleepForge** is a zero-backend, browser-based **Undertale-style 8-bit dialogue bleep studio**, interactive audio sample slicer, expressive scene director, and game-engine asset bridge. As each letter types out on a retro dialogue monitor, a customizable 8-bit synth bleep or sliced audio sample plays in sync—with optional audio-reactive emotion/motion tags and direct export to **Godot 4**, **Unity (TextMeshPro)**, and **Antigravity MCP**.

---

## 2. Tech Stack & Architecture (`bleepforge.html`)
- **Format:** Single standalone HTML file (vanilla HTML, CSS, JavaScript; zero external JS dependencies).
- **Audio Engine:** Native **Web Audio API** using a sample-accurate lookahead scheduler (scheduling 75 ms ahead on `audioCtx.currentTime` with a `requestAnimationFrame` queue for visual sync).
- **DSP Chain:** `Source (Synth / Sample / Hybrid)` → `Gain Envelope (4 ms Monophonic Choke)` → `2-Band Vowel Formant BiquadFilter` → `WaveShaper Bitcrusher` → `Retro Speaker Bandpass Filter` → `Master Gain` → `Safety DynamicsCompressor Limiter` → `Idle-Aware AnalyserNode` → `Destination` + `MediaStreamAudioDestinationNode`.
- **Rendering & Storage:** High-DPI HTML5 `<canvas>` (dialogue stage, 2D Vibe Pad, waveform slicer, oscilloscope), **IndexedDB (`BleepForgeDB_v3`)** for custom voices (strictly storing cropped slices + 50 ms padding), portraits (auto-downscaled to max `96×96`), and saved scenes, plus a pure-JS **CRC32 Store-mode ZIP writer**.
- **Visual Direction:** Deep slate studio workstation (`#0b0e14` / `#131822` / `#1a2130`) with amber, emerald, cyan, and rose accents; `Space Grotesk` + `JetBrains Mono` typography.

---

## 3. Implemented Features (v3)

### A. 3-Tier Progressive Workspace (`Easy` | `Creator` | `Lab`)
Designed around three user personas (complete beginner, intermediate hobbyist/animatic creator, technical sound designer/game dev):
- **Easy:** 6 visual character presets, interactive **2D Character Vibe Pad** (Deep–Squeaky vs. Smooth–Crunchy with live drag preview), 4 plain-English sliders, and **1-Click Steal Voice** (file drop or 2-second mic recording → auto-trims silence, peak-normalizes, runs Auto-Find Bleeps, locks best slice, and plays a test sentence).
- **Creator:** Interactive waveform slicer with scroll-wheel cursor zoom, **Auto-Find Bleeps** clickable numbered Candidate Pins (`#1–#5`), 4-slot Multi-Slice Pool (`1–4` keys, Round-Robin/Random/Single), Window Scrub, Zero-Crossing Snap, `Shift+Space` 1-second context preview, Left/Right arrow nudging (`1 ms` / `Shift = 10 ms`), Normalize & Reverse buffer toggles, Retro FX, **Mutate Voice** (±15%), Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), A/B Snapshots, and **Multi-Speaker Scene Queue**.
- **Lab:** Hardware-accurate synth with **Variable Pulse Duty Cycles** (`12.5%`, `25%`, `50%`, `75%` via `PeriodicWave`), **8-bit Stepped LFSR Noise**, **2-Band Vowel Formant Filter**, **Hybrid Synth + Sample Transient Layering**, Musical Prosody (**Scale Lock**, **Deterministic Letter Hash**, **Punctuation Inflection**), idle-aware **Live Oscilloscope + Peak LED**, shareable Base64 voice codes, and portable **Cast Packs (`.bleeppack.json`)**.

### B. Onboarding, Guides & Side-by-Side Dialogue Coach
- **Skippable Welcome Card** (pick Easy/Creator/Lab, optional guide launch, *"Do not show again"*) + **Tier-Upgrade Nudge Toast** when switching up to Creator/Lab.
- **3-Track Spotlight Guided Tours** (Easy 4 steps, Creator 5 steps, Lab 5 steps) with live action detection + **Help Hub** + opt-in **Explain Mode (`?` popovers)**.
- **Interactive Text Cheatsheet:** Pinned **Top 6 Starters** strip (`[happy]`, `[sad]`, `[angry]`, `[shake]`, `[wave]`, `[pause:400]`) plus all 5 categories below with **Insert** (wraps selection automatically with `[reset]`) and **Demo** buttons.
- **Side-by-Side Dialogue Coach** (*"Need help with dialogue?"*): Non-blocking 6-lesson interactive trainer right beside the script box teaching `[shake]`, `[reset]`, `[pause:400]` / `[pause:0.5s]` (explaining ms vs. seconds), mood swapping, `[speed:10]` / `[pitch:+250]`, and tag combos. Validates on **Test and check** with mistake-specific corrections (wrong brackets, missing `]`, misplaced `[reset]`, missing words), **Try example**, jumpable lesson pills (`1–6`), and automatic stash/restore of the user's previous script.

### C. Expressive Tag Engine & Audio Sync
- **5 Assorted Categories:**
  - *Upbeat & Warm:* `[happy]`, `[excited]`, `[silly]`, `[proud]`
  - *Heavy & Soft:* `[sad]`, `[tired]`, `[whisper]`, `[nervous]`
  - *Intense & Sharp:* `[angry]`, `[shout]`, `[panic]`, `[sarcastic]`
  - *Stylized FX:* `[spooky]`, `[robot]`, `[glitch]`, `[dizzy]`
  - *Motion, Color & Pacing:* `[shake]`, `[wave]`, `[bounce]`, `[tornado]`, `[color:yellow/#hex]`, `[rainbow]`, `[pause:400 / 0.5s]`, `[speed:12]`, `[pitch:+250]`, `[reset]`
- **Stacking Rules:** Mood tags replace each other automatically (`[happy]` → `[sad]`). Motion, Color, and Pacing stack cleanly. Everything resets on `[reset]` or at line end.
- **Sync Audio to Tags (defaults ON) + Intensity (`Subtle` / `Normal` / `Dramatic`):** Applies relative audio deltas (pitch chirps/droops, tremble, sinusoidal sway, speed multiplier, volume, LFSR noise, bitcrush, zero-jitter robot lock) on top of the active voice. `[color:...]` and `[rainbow]` remain visual-only.
- **Forgiving Parser & Validator:** Accepts `[pause:0.5s]` and extra spaces (`[pause: 400]`), flags broken brackets/unknown tags, and includes a **Strip tags** button.

### D. Stage Personalization, Scene Queue & Video Capture
- **Box Skins:** Classic Black, Cozy RPG Cream, Neon Cyber, Retro Game Boy + custom Text/Border color pickers + optional Speaker Nameplate.
- **Reusable Portrait Tray:** 6 built-in pixel-art sprites (Skeleton, Knight, Cat, Robot, Ghost, Slime) with open/closed mouth frames + custom **Idle** and **Talk (mouth open)** sprite uploads (saved in IndexedDB at max `96×96`), **Auto-pixelate (24×24)**, and **Talk hop**.
- **Multi-Speaker Scene Queue:** Add, duplicate, reorder (`Up`/`Dn`), delete, set per-line portrait & inter-line delay, and save/load full scenes via IndexedDB or `.json`.
- **WebM Video Capture:** Record **Current Line** or **Full Scene**, in **16:9 Widescreen** or **1:1 Square**, with Theme BG, **Green Screen**, or **Transparent** background and a live recording progress bar.

### E. Engine Bridge (WAV, Godot 4, Unity TMP, Folder Sync & Antigravity MCP)
- **Offline WAV & Batch:** Selectable Sample Rate (`22.05 / 44.1 / 48 kHz`) and Bit Depth (`8-bit unsigned` / `16-bit PCM`), DC-offset removal, `-1 dB` peak normalization. Exports Single Bleep `.wav`, Full Dialogue `.wav`, and a 6-WAV Pre-Baked Round-Robin `.zip`.
- **Godot 4 & Unity Drop-in Packs (`.zip`):** Includes normalized `.wav` bleeps, `voice_profile.json` (`schemaVersion: 3`, including `expressiveAudioSync` and `expressiveIntensity`), and pre-wired drivers:
  - `BleepDialoguePlayer.gd` (Godot 4 `RichTextLabel` BBCode + prosody/tag parity).
  - `BleepDialoguePlayer.cs` (Unity TextMeshPro + built-in TMP vertex-mesh animator in `Update()` for true `[shake]`, `[wave]`, `[bounce]`, `[tornado]`, and `[rainbow]` parity).
- **Direct Project Folder Sync:** Uses the File System Access API (`showDirectoryPicker`) to write `.wav`, `voice_profile.json`, and driver scripts straight into local Unity/Godot folders (with `.zip` fallback).
- **Antigravity MCP + WebSocket Bridge:** Connects locally to `ws://127.0.0.1:8765` with a Live Bridge Console, **Test Ping**, downloadable `bleepforge-mcp.mjs`, copyable `mcp_config.json` snippet (`~/.gemini/config/mcp_config.json` / `.agents/mcp_config.json`), and example Antigravity prompts.

---

## 4. Current Status & Recent Fixes
- **Current artifact:** `bleepforge.html` (complete v3 build).
- **Recent fixes already applied:**
  1. Completed a truncated JS block and restored missing stage/scene DOM controls and audio/export modules.
  2. Fixed a runtime `TypeError` in `drawDialogueCanvas` when swapping or shortening text mid-playback (especially when opening/closing or switching lessons in the Dialogue Coach) by clamping `visibleCount`, `displayedCount`, `scheduleIndex`, and `eventQueue`, and stopping playback cleanly on coach transitions.

## 5. Next Steps / Open Direction
Ready for user testing, bug hunting, new features, or splitting `bleepforge.html` into a multi-file Vite/React/TypeScript repository if desired.
