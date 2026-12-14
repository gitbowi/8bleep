# BleepForge Studio

An 8-bit RPG dialogue bleep synthesizer, sample slicer, multi-speaker scene director, and game-engine bridge — inspired by classic retro RPG character speech systems.

## Features

- **3 Progressive Workspace Tiers** (`Beginner`, `Creator`, `Lab`) with collapsible/minimizable panels persisted across reloads
- **Hardware 8-Bit Synth, Sample Slicer & Hybrid Mode** — NES pulse duty cycles (`50%`, `25%`, `12.5%`), LFSR noise, 2-band vowel formants, auto-detected clickable candidate pins, zero-crossing snap, and 1-Click Steal Voice (file or 2s mic)
- **All-Tier 2D Character Vibe Pad** — drag across Smooth/Crunchy and Deep/Squeaky axes with Undo/Redo and A/B snapshot comparison
- **Expressive Dialogue Engine** — 16 distinct audio-synced mood tags (`[happy]`, `[angry]`, `[whisper]`, `[shout]`, `[spooky]`, `[robot]`, `[glitch]`, etc.), 4 motion tags (`[shake]`, `[wave]`, `[bounce]`, `[tornado]`), pacing/color/pitch tags, live Type-to-Talk, and an interactive 6-lesson Dialogue Coach
- **Stage Customization & Video Export** — 6 built-in pixel/RPG dialogue fonts + custom `.ttf/.otf/.woff/.woff2` upload, custom idle/talk portraits, 4 box skins, chroma-key/transparent capture backgrounds, and `.webm` clip recording
- **Engine Bridge** — normalized WAV & round-robin ZIP exports, drop-in Godot 4 (`.gd`) and Unity TMP (`.cs`) scripts, Direct Folder Sync, and Antigravity MCP WebSocket bridge
- **Zero-Install Standalone Build** — also compiles into a single self-contained `bleepforge.html` file

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

You can also open [`bleepforge.html`](./bleepforge.html) directly in any modern browser with no build step.

## Scripts

```bash
npm run dev              # Start Vite dev server
npm run typecheck        # Run TypeScript type checks
npm test                 # Run Vitest unit test suite
npm run build            # Build production dist/
npm run build:standalone # Build single-file bundle (dist-standalone/index.html)
```
