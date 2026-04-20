# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

Browser-based 6-operator FM synthesizer in the spirit of the Yamaha DX7 / Native Instruments FM7. Playable via connected MIDI controller (Web MIDI), computer keyboard, or on-screen piano. DSP runs in an `AudioWorklet` for sample-accurate, low-latency synthesis.

## Tech stack

- **DSP**: Web Audio API + `AudioWorklet` (no Tone.js — we need real 6-op routing)
- **UI**: React 18 + TypeScript
- **State**: Zustand (keep audio-param state out of React re-renders where possible)
- **MIDI**: `webmidi` (npm) wrapping the Web MIDI API
- **On-screen keyboard**: custom SVG component (see `src/ui/Keyboard.tsx`)
- **Build**: Vite
- **Testing**: Vitest for pure-JS logic (envelopes, algorithm routing); manual/visual testing for audio

## Architecture

Two threads. Do not confuse them.

**Main thread** owns: React UI, Zustand store, MIDI event dispatch, patch loading, `AudioContext` lifecycle.

**Audio thread** (AudioWorklet) owns: all per-sample DSP — operators, envelopes, algorithm routing, voice mixing. Nothing in the worklet should allocate, log, or call into main-thread APIs during `process()`.

Communication:
- **Continuous values** (operator levels, ratios, feedback, filter cutoff): `AudioParam`s declared via `parameterDescriptors`. Set from main thread with `param.setValueAtTime` / `linearRampToValueAtTime`.
- **Discrete events** (note on/off, patch change, algorithm change): `port.postMessage({ type, ... })`.

## Worklet design

Single `FMVoiceProcessor` worklet that manages a **pool of N voices internally** (default 16). This is more efficient than one worklet node per voice — fewer message-port hops, better cache locality, shared patch data.

Per voice:
- 6 operators, each with: phase accumulator, frequency (ratio × note freq, or fixed Hz), output level, 4-rate/4-level envelope, optional feedback buffer (one sample delay).
- Current note, velocity, gate state, age counter (for voice stealing).

Operator sample computation (pseudocode):
```
out = level * envelope.tick() * sin(phase + modulation_input)
phase += 2π * frequency / sampleRate
```

Algorithm routing is a static table: for each of the 32 DX7 algorithms, which operators are carriers (sum to output) and which operator's output modulates which operator's phase. Store as `algorithms.ts` — a lookup, not branching logic in the hot loop.

Voice stealing: when all voices are active and a new note arrives, steal the oldest voice in release phase first; fall back to oldest overall.

## Envelopes

DX7-style **4-rate, 4-level**, not ADSR. Each operator has its own envelope. Rates 0–99 map non-linearly to per-sample increments (see DX7 service manual tables or the Dexed source for the curve — don't guess).

Key-on advances through rates 1→2→3 (sustain); key-off jumps to rate 4 (release).

## DX7 parity notes

Aim for authentic behavior, not perfect emulation:
- Operators are sine (not wavetable). Phase modulation, not true frequency modulation.
- Feedback uses a one-sample delayed average of the last two output samples (DX7 behavior — reduces aliasing on feedback).
- Fixed-frequency mode per operator (independent of note pitch).
- Modulation index scales with operator output level × envelope × 2π (approximately — tune to taste).

## File layout

```
src/
  audio/
    fm-worklet.js          # runs in AudioWorkletGlobalScope
    synth-engine.ts        # main-thread wrapper, owns AudioContext + worklet node
    algorithms.ts          # 32 DX7 algorithm routing tables
    envelope.ts            # envelope math (shared between worklet and tests)
    patch.ts               # Patch type + default patches
  midi/
    midi-input.ts          # webmidi.js setup, dispatches to engine
    computer-keyboard.ts   # QWERTY → MIDI note mapping
  ui/
    Keyboard.tsx           # on-screen SVG keyboard
    OperatorPanel.tsx      # per-op controls
    AlgorithmSelector.tsx  # 32-algorithm picker with diagrams
    EnvelopeEditor.tsx
  state/
    synth-store.ts         # zustand — patch, UI state, NOT per-note audio state
  App.tsx
  main.tsx
public/
  worklets/
    fm-worklet.js          # built worklet (Vite plugin handles this)
```

## Conventions

- **No allocations in `process()`.** Pre-allocate all buffers in `constructor`. Reuse. No `.map`, no `.filter`, no destructuring that creates objects per sample.
- **Float32 math.** Watch for denormals on long release tails — add a tiny DC offset or flush-to-zero if CPU spikes appear.
- **AudioParam for knobs, port.postMessage for events.** Don't abuse the port with per-frame updates.
- **Zustand selectors** should be narrow. Knob-turn-heavy panels should subscribe to only the param they edit to avoid re-render storms.
- **Patch application**: on patch load, send full patch over port once; worklet updates its internal state. Don't drive every op param via `setValueAtTime` on load.
- **TypeScript strict mode** on. Worklet file is `.js` (AudioWorklet loader doesn't handle TS directly); share types via a `.d.ts` or duplicate the small `Patch` interface.

## Gotchas

- `audioContext.resume()` must be called from a user gesture (click/keydown). The engine has a `start()` method — always call it from an event handler.
- Vite + AudioWorklet: use `new URL('./fm-worklet.js', import.meta.url)` with `audioContext.audioWorklet.addModule(url)`. Do **not** import the worklet file as a module.
- `latencyHint: 'interactive'` on the `AudioContext` constructor. Consider `sampleRate: 44100` explicitly for consistent tuning across devices.
- Web MIDI is Chromium-only in practice; Safari has partial support. Feature-detect and fall back gracefully to computer keyboard + on-screen only.
- Computer keyboard: handle `event.repeat` (ignore), track held keys in a Set, send note-off on `keyup`. Don't retrigger on OS key repeat.
- SysEx (for loading `.syx` DX7 patches) requires `requestMIDIAccess({ sysex: true })` and a user permission prompt.

## Scripts

- `npm run dev` — Vite dev server
- `npm run build` — production build
- `npm run test` — Vitest (covers `envelope.ts`, `algorithms.ts`, `patch.ts`)
- `npm run typecheck` — `tsc --noEmit`

## What to ask before making changes

- Touching the worklet hot loop? Benchmark before/after; CPU budget is ~2ms per 128-sample block at 44.1kHz.
- Adding a dependency? Prefer zero-dep for anything in `src/audio/`.
- Changing the patch format? It's versioned — bump the version and add a migration, don't break existing saved patches.
