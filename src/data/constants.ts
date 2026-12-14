import type { BoxSkin, BoxSkinKey, FormantType, ScaleLock, TagCategory, TipEntry } from '../types';

export const TIPS: Record<string, TipEntry> = {
  // Header & Workspace
  tierMode: {
    title: 'Workspace tiers',
    body: 'Beginner shows presets, 2D Vibe Pad, and 1-Click Steal Voice. Creator adds sample slicing, Retro FX, and Scene Queue. Lab unlocks hardware synth, prosody, oscilloscope, and cast packs.',
    example: 'Switch tiers anytime without losing your active voice.'
  },
  abCompare: {
    title: 'A/B snapshots',
    body: 'Store and flip between two variations of your voice instantly so you can judge changes by ear.',
    example: 'Click Copy A->B before trying a wild new pitch or filter.'
  },
  engineBridge: {
    title: 'Engine Bridge & Exports',
    body: 'Export normalized WAVs, 6-WAV round-robin packs, Full Scene WAVs, Godot 4 (.gd) and Unity TMP (.cs) packs, Direct Folder Sync, or Antigravity MCP.',
    example: 'Use Godot 4 or Unity TMP packs for drop-in expressive dialogue.'
  },

  // Dialogue Stage & Fonts
  dialogueText: {
    title: 'Dialogue text',
    body: 'Type your character line and add bracket tags from Text Cheatsheet for expressive moods, motion, colors, and pauses.',
    example: 'Example: [happy]Hi! [pause:300][shake]Watch out![reset]'
  },
  typeToTalk: {
    title: 'Type to talk',
    body: 'Plays a live character bleep on every keystroke, reacting to whichever mood or pitch tag is active at your cursor.',
    example: 'Type right after [angry] or [whisper] to audition it live.'
  },
  audioSync: {
    title: 'Sync audio to tags',
    body: 'When ON, mood and motion tags reshape pitch, duration, volume, filters, vibrato, and grit in real time.',
    example: 'Turn OFF to keep [shake] and [wave] purely visual.'
  },
  intensity: {
    title: 'Expression intensity',
    body: 'Scales how strongly mood and motion tags affect the voice, from gentle Subtle acting to wild Dramatic cartoon swings.',
    example: 'Try Dramatic on [silly], [angry], or [spooky] for big RPG energy.'
  },
  boxSkin: {
    title: 'Dialogue box skin',
    body: 'Switch between Undertale Classic Black, Cozy RPG Cream, Neon Cyber, and Retro Game Boy stage themes.',
    example: 'Pair Classic Black with Undertale Pixel (VT323) for authentic RPG dialogue.'
  },
  dialogueFont: {
    title: 'Dialogue font & custom upload',
    body: 'Choose a built-in retro pixel font for the dialogue monitor or upload your own .ttf, .otf, .woff, or .woff2 font file (saved locally).',
    example: 'Upload Determination Mono or any pixel font for custom game mockups.'
  },
  portraitTray: {
    title: 'Reusable portrait tray',
    body: 'Pick built-in pixel characters or upload custom Idle and Talk (mouth-open) sprites saved locally for one-click reuse across scene lines.',
    example: 'Uploaded sprites auto-downscale to 96x96 max.'
  },

  // Beginner Panel
  stealVoice: {
    title: '1-Click Steal Voice',
    body: 'Drop any audio clip or record 2 seconds from your mic. 8bleep auto-trims silence, normalizes volume, picks the cleanest syllable, and plays it back.',
    example: 'Say "bah!" into your mic for an instant Animal Crossing / Undertale voice.'
  },
  vibePad: {
    title: '2D character vibe pad',
    body: 'Available in all tiers! Drag vertically from Deep to Squeaky pitch (Base frequency in Synth/Hybrid, Pitch detune in Sample mode), and horizontally from Smooth to Crunchy 8-bit grit with live preview.',
    example: 'Bottom-right makes a crusty villain; top-left makes a cute fairy. Minimize anytime via [-].'
  },

  // Creator & Lab: Source & Slicer
  sourceMode: {
    title: 'Synth, Sample, or Hybrid',
    body: '8-bit Synth uses pure retro oscillators. Sample slices recorded audio. Hybrid layers a snappy sample click onto an 8-bit synth body.',
    example: 'Use Hybrid with Mechanical Clicks for punchy speech consonants.'
  },
  waveform: {
    title: 'Hardware oscillator waveform',
    body: 'Variable pulse duty cycles (12.5%, 25%, 50%, 75%) recreate NES and Game Boy sound chips alongside Triangle, Sawtooth, and Sine.',
    example: 'Pulse 25% is a classic NES lead; Pulse 12.5% sounds thin and nasal.'
  },
  baseFreq: {
    title: 'Base frequency (Hz)',
    body: 'Sets the fundamental pitch of the 8-bit oscillator, displayed in both Hertz and nearest musical note.',
    example: '110-160 Hz for deep skeletons/bosses; 400-650 Hz for cute mascots.'
  },
  noiseMix: {
    title: '8-bit LFSR noise mix',
    body: 'Blends authentic 15-bit stepped retro chip noise (like the NES noise channel) into each bleep for breathy or raspy grit.',
    example: 'Add 15-30% noise for ghosts, robots, or gravelly voices.'
  },
  formant: {
    title: '2-band vowel formant filter',
    body: 'Applies dual resonant peaking filters tuned to human vowel frequencies (Ah, Eh, Ee, Oh, Oo) so square waves sound vocal.',
    example: 'Pick "Oo" on a Sine wave for a ghostly hollow voice.'
  },
  transientMix: {
    title: 'Hybrid sample transient mix',
    body: 'Controls the balance between the short percussive sample attack (<45 ms) and the sustained 8-bit synth tone in Hybrid mode.',
    example: 'Set around 50% for a crisp consonant snap + musical synth body.'
  },
  sampleSlicer: {
    title: 'Interactive waveform slicer',
    body: 'Scroll-wheel to zoom around your cursor, drag slice edges to trim, or click Auto-find bleeps to drop clickable numbered pins [1]-[5].',
    example: 'Use Left/Right arrow keys to nudge the active slice by 1 ms.'
  },
  windowScrub: {
    title: 'Window scrub lock',
    body: 'Locks your slice length so dragging anywhere on the waveform slides the fixed-size window smoothly across the audio.',
    example: 'Great for hunting the sweetest 70 ms syllable inside a long clip.'
  },
  zeroCross: {
    title: 'Zero-crossing snap',
    body: 'Automatically snaps slice start and end points to the nearest zero-amplitude wave crossing to prevent harsh digital clicks.',
    example: 'Keep ON unless you want intentional crunchy click transients.'
  },
  autoLoop: {
    title: 'Loop short slice',
    body: 'If your selected slice is shorter than the bleep duration, seamlessly loops the slice region so the bleep never cuts off early.',
    example: 'Useful when slicing tiny 25 ms vowel grains.'
  },
  sliceSlots: {
    title: 'Multi-slice pool & playback order',
    body: 'Store up to 4 different slices (Slot 1-4, triggered with keys 1-4) and cycle through them Round-robin, Random, or Single slot.',
    example: 'Slice 4 different vowels and use Round-robin for lively organic speech.'
  },

  // Creator & Lab: Tone, Envelope & Retro FX
  mutateVoice: {
    title: 'Mutate voice (+/-15%)',
    body: 'Gently nudges pitch, speed, duration, and sometimes waveform by +/-15% to spark fresh character variations.',
    example: 'Hit Undo (Ctrl+Z) or Copy A->B first if you want a safety net.'
  },
  detune: {
    title: 'Pitch detune (cents)',
    body: 'Fine-shifts pitch up or down in musical cents (100 cents = 1 semitone, 1200 cents = 1 octave). Works on both Synth and Sample sources.',
    example: '+300 cents raises a recorded voice by a minor third.'
  },
  jitter: {
    title: 'Pitch jitter (cents)',
    body: 'Adds per-letter random pitch variation so speech feels alive instead of monotonous.',
    example: 'Set 0 c for robotic speech; 25-60 c for natural RPG chatter.'
  },
  slide: {
    title: 'Pitch slide (cents)',
    body: 'Glides each individual bleep up or down over its duration. Negative slides sound relaxed/grumpy; positive slides sound chirpy.',
    example: '-40 c gives a laid-back skeleton droop; +140 c sounds upbeat.'
  },
  duration: {
    title: 'Bleep duration (ms)',
    body: 'Sets how long each character bleep rings in milliseconds. Short notes sound snappy and percussive; long notes sound sing-songy.',
    example: '45-65 ms for fast robots/heroes; 90-140 ms for ghosts.'
  },
  bitcrush: {
    title: 'Bitcrush grit',
    body: 'Reduces amplitude resolution into crunchy retro steps, getting exponentially gritty at higher values for Game Boy or lo-fi distortion.',
    example: 'Keep under 20% for clean chiptune; push 60%+ for corrupted glitch FX.'
  },
  retroFilter: {
    title: 'Retro speaker filter & cutoff',
    body: 'Shapes the voice through a warm bandpass speaker filter tuned to your cutoff frequency, mimicking handheld consoles or CRT speakers.',
    example: 'Enable at 1200-1800 Hz for classic telephone/Game Boy warmth.'
  },
  monophonicChoke: {
    title: 'Monophonic choke (4 ms)',
    body: 'Smoothly fades out the previous bleep over 4 ms whenever a new letter speaks, preventing muddy overlapping audio during fast typing.',
    example: 'Classic Undertale voices always use monophonic choke.'
  },

  // Lab: Prosody, Oscilloscope & Voice Manager
  pitchMode: {
    title: 'Pitch mapping mode',
    body: 'Vowel map assigns distinct pitches to A/E/I/O/U. Random jitter varies freely. Deterministic letter hash gives every letter a repeatable pitch.',
    example: 'Letter hash makes the exact same word always play the exact same melody.'
  },
  scaleLock: {
    title: 'Musical scale lock',
    body: 'Quantizes every bleep pitch to a chosen musical scale (Chromatic, Major, Minor, or Pentatonic) so dialogue sounds melodic.',
    example: 'Pentatonic makes heroic or cozy characters sound effortlessly musical.'
  },
  labCps: {
    title: 'Typing speed (cps)',
    body: 'Sets base characters printed per second. Individual lines can override this mid-sentence using [speed:N].',
    example: '16 cps for slow eerie ghosts; 32 cps for excitable sidekicks.'
  },
  bleepEveryN: {
    title: 'Bleep every N characters',
    body: 'Triggers a voice bleep once every 1, 2, 3, or 4 letters. Great for fast text speeds without sounding like a machine gun.',
    example: 'Set to 2 when typing above 35 cps.'
  },
  punctPause: {
    title: 'Punctuation pause (ms)',
    body: 'Adds natural breathing beats after periods, exclamation marks, question marks, and shorter beats after commas.',
    example: '180 ms gives clear dramatic RPG phrasing automatically.'
  },
  punctProsody: {
    title: 'Punctuation inflection',
    body: 'Automatically bends pitch upward before "?", downward before ".", excitedly before "!", and gives CAPITAL letters a subtle lift.',
    example: 'Hear the rising pitch on "Are you sure?" automatically.'
  },
  voiceManager: {
    title: 'Voice manager & Cast Packs',
    body: 'Save custom voices (including cropped sample slices) locally, share compact Base64 voice codes, or bundle your entire cast into a portable .bleeppack.json.',
    example: 'Commit cast.bleeppack.json to Git to share voices with teammates.'
  },
  sceneQueue: {
    title: 'Multi-speaker scene queue',
    body: 'Direct back-and-forth conversations with different voices, portraits, and inter-line delays. Click Update line to save edits in place.',
    example: 'Export the whole scene as WebM video or a single mixed WAV file.'
  },
  oscilloscope: {
    title: 'Live oscilloscope',
    body: 'Displays the real-time master audio waveform and peak dB level. Automatically sleeps when idle to save CPU.',
    example: 'Watch the peak LED: red means hitting the -2 dB safety limiter.'
  }
};

export const TAG_CATEGORIES: TagCategory[] = [
  {
    name: 'Upbeat and warm',
    tags: [
      { tag: '[happy]', desc: 'Bright upward chirp, sunny high-end lift, upbeat cadence', demo: '[happy]What a wonderful day to explore!' },
      { tag: '[excited]', desc: 'Racing chiptune major-triad arpeggios & fast energy', demo: '[excited]Whoa! Did you see that secret door?!' },
      { tag: '[silly]', desc: 'Cartoon boing-yoink pitch seesaw with playful swing', demo: '[silly]Boingy boingy, nothing serious here!' },
      { tag: '[proud]', desc: 'Regal brassy fanfare with bold 4-beat accents & vibrato', demo: '[proud]Behold my greatest 8-bit creation.' }
    ]
  },
  {
    name: 'Heavy and soft',
    tags: [
      { tag: '[sad]', desc: 'Weeping minor droop, muffled lowpass warmth & slow vibrato', demo: '[sad]Oh... I thought we had more time.' },
      { tag: '[tired]', desc: 'Exhausted yawning pitch slump, dark filter, half-speed', demo: '[tired]Just five more minutes... please...' },
      { tag: '[whisper]', desc: 'Hushed breathy highpass air-hiss with quiet voice tone', demo: '[whisper]Keep your voice down, it is listening.' },
      { tag: '[nervous]', desc: 'Shivering rapid vocal tremor with hesitant stammers', demo: '[nervous]U-um, are you sure this is safe?' }
    ]
  },
  {
    name: 'Intense and sharp',
    tags: [
      { tag: '[angry]', desc: 'Low guttural 52Hz snarl, overdrive bark & hard grit', demo: '[angry]Do not touch that button again!' },
      { tag: '[shout]', desc: 'Loud strained megaphone yell with upper-mid punch', demo: '[shout]HEY! GET BACK HERE!' },
      { tag: '[panic]', desc: 'Frantic climbing siren pitch, rapid tremor & hyper pace', demo: '[panic]Everything is melting! Run for it!' },
      { tag: '[sarcastic]', desc: 'Nasal eye-roll drawl with mocking pitch scoops', demo: '[sarcastic]Oh, sure. That went totally as planned.' }
    ]
  },
  {
    name: 'Stylized character FX',
    tags: [
      { tag: '[spooky]', desc: 'Haunted theremin wobble, hollow cavern filter & ghost echo', demo: '[spooky]ooooh... beware the haunted cartridge...' },
      { tag: '[robot]', desc: 'Dead-flat zero-glide 115Hz metallic ring-mod vocoder', demo: '[robot]SYSTEM ONLINE. EXECUTING DIALOGUE.' },
      { tag: '[glitch]', desc: 'Corrupted ROM pitch tears, heavy bitcrush & dropouts', demo: '[glitch]ERR_0x4F... signal corrupted!' },
      { tag: '[dizzy]', desc: 'Seasick warped-tape vibrato & swirling tempo swing', demo: '[dizzy]Whoa... why is the room spinning?' }
    ]
  },
  {
    name: 'Motion, color, and pacing',
    tags: [
      { tag: '[shake]', desc: 'Seismic text rattle + fast pitch/volume rattle & grit', demo: '[shake]The whole cavern is shaking!' },
      { tag: '[wave]', desc: 'Ocean-swell text + smooth floating legato pitch swell', demo: '[wave]Drifting smoothly through the clouds...' },
      { tag: '[bounce]', desc: 'Bouncing letters + springy upward boing chirp & swing', demo: '[bounce]Hop, skip, and jump across the stage!' },
      { tag: '[tornado]', desc: 'Swirling letters + whooshing Doppler wind vortex', demo: '[tornado]Caught in a pixelated whirlwind!' },
      { tag: '[color:yellow]', desc: 'Highlight text (visual-only, hex supported)', demo: 'Press [color:yellow]Z[reset] to inspect the [color:#38bdf8]crystal[reset].' },
      { tag: '[rainbow]', desc: 'Animated rainbow text (visual-only)', demo: '[rainbow]Legendary 8-bit treasure unlocked![reset]' },
      { tag: '[pause:400]', desc: 'Hold typing in ms (200 beat, 600 comedic, or 0.5s)', demo: 'Wait for it...[pause:500] NOW!' },
      { tag: '[speed:12]', desc: 'Set chars/sec (8 slow, 40 fast)', demo: '[speed:9]Slowly...[reset] [speed:42]and suddenly super fast![reset]' },
      { tag: '[pitch:+250]', desc: 'Shift pitch in cents (-1200 to +1200)', demo: '[pitch:-300]Deep voice[reset] or [pitch:+350]high voice![reset]' },
      { tag: '[reset]', desc: 'Clear active mood, motion, color, speed', demo: '[angry][shake]NO![reset] ...ahem, excuse me.' }
    ]
  }
];

export const TOP6_TAGS = ['[happy]', '[sad]', '[angry]', '[shake]', '[wave]', '[pause:400]'] as const;

export const MOOD_LIST = [
  'happy', 'excited', 'silly', 'proud',
  'sad', 'tired', 'whisper', 'nervous',
  'angry', 'shout', 'panic', 'sarcastic',
  'spooky', 'robot', 'glitch', 'dizzy'
] as const;

export const MOTION_LIST = ['shake', 'wave', 'bounce', 'tornado'] as const;

export const BOX_SKINS: Record<BoxSkinKey, BoxSkin> = {
  classic: { bg: '#000000', boxBg: '#000000', border: '#ffffff', text: '#ffffff', nameBg: '#000000' },
  cozy: { bg: '#231b15', boxBg: '#f6eedc', border: '#5c4033', text: '#2b1e16', nameBg: '#e8d8b7' },
  neon: { bg: '#050814', boxBg: '#0a1024', border: '#00d8ff', text: '#e0f2fe', nameBg: '#0d1530' },
  gameboy: { bg: '#0f380f', boxBg: '#9bbc0f', border: '#0f380f', text: '#0f380f', nameBg: '#8bac0f' }
};

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const VOWEL_OFFSETS: Record<string, number> = {
  a: 0,
  e: 55,
  i: 110,
  o: -65,
  u: -115
};

export const SCALES: Record<ScaleLock, number[] | null> = {
  off: null,
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9]
};

export const FORMANTS: Record<FormantType, [number, number] | null> = {
  off: null,
  ah: [730, 1090],
  eh: [530, 1840],
  ee: [270, 2290],
  oh: [570, 840],
  oo: [300, 870]
};

export const SLICE_COLORS = ['#ff9900', '#00d8ff', '#00e436', '#ff2a42'] as const;
