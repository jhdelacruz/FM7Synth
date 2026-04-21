import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSynthStore } from './state/synth-store';
import { SynthEngine } from './audio/synth-engine';
import { MidiInput } from './midi/midi-input';
import { ComputerKeyboard } from './midi/computer-keyboard';
import { Keyboard } from './ui/Keyboard';
import { OperatorPanel } from './ui/OperatorPanel';
import { AlgorithmSelector } from './ui/AlgorithmSelector';
import { getAlgorithm } from './audio/algorithms';
import { PATCHES, PATCH_NAMES } from './audio/patches';
import { DEMO_SONGS } from './audio/demo-songs';
import { Sequencer, type Song } from './audio/sequencer';
import './styles.css';

export function App() {
  const engineRef = useRef<SynthEngine | null>(null);
  const midiRef = useRef<MidiInput | null>(null);
  const kbdRef = useRef<ComputerKeyboard | null>(null);
  const seqRef = useRef<Sequencer | null>(null);

  const patch = useSynthStore((s) => s.patch);
  const started = useSynthStore((s) => s.started);
  const midiStatus = useSynthStore((s) => s.midiStatus);
  const keyboardHeld = useSynthStore((s) => s.keyboardHeld);
  const setStarted = useSynthStore((s) => s.setStarted);
  const setPatch = useSynthStore((s) => s.setPatch);
  const setPatchName = useSynthStore((s) => s.setPatchName);
  const setAlgorithm = useSynthStore((s) => s.setAlgorithm);
  const setFeedback = useSynthStore((s) => s.setFeedback);
  const setMasterLevel = useSynthStore((s) => s.setMasterLevel);
  const updateOperator = useSynthStore((s) => s.updateOperator);
  const updateOperatorEnvelope = useSynthStore((s) => s.updateOperatorEnvelope);
  const setMidiStatus = useSynthStore((s) => s.setMidiStatus);
  const setKeyboardState = useSynthStore((s) => s.setKeyboardState);

  const [showAlgPicker, setShowAlgPicker] = useState(false);
  const [playingSong, setPlayingSong] = useState<string | null>(null);

  // Lazily create engine on first render; start() requires a user gesture.
  if (!engineRef.current) engineRef.current = new SynthEngine();
  const engine = engineRef.current;

  const startEngine = useCallback(async () => {
    await engine.start();
    engine.applyPatch(patch);
    setStarted(true);
    if (!midiRef.current) midiRef.current = new MidiInput(engine);
    if (!kbdRef.current) {
      kbdRef.current = new ComputerKeyboard(engine);
      kbdRef.current.attach();
      kbdRef.current.onChange(({ octave, held }) => setKeyboardState(octave, held));
    }
    midiRef.current.subscribe(setMidiStatus);
  }, [engine, patch, setStarted, setKeyboardState, setMidiStatus]);

  const enableMidi = useCallback(async () => {
    if (!midiRef.current) return;
    await midiRef.current.enable(false);
  }, []);

  const loadPatch = useCallback(
    (name: string) => {
      const p = PATCHES[name];
      if (!p) return;
      // Deep-ish clone so store updates don't mutate the factory patch.
      setPatch({
        ...p,
        operators: p.operators.map((op) => ({
          ...op,
          envelope: {
            rates: [...op.envelope.rates] as [number, number, number, number],
            levels: [...op.envelope.levels] as [number, number, number, number],
          },
        })) as typeof p.operators,
      });
    },
    [setPatch],
  );

  const playSong = useCallback(
    async (song: Song) => {
      if (!engineRef.current) return;
      if (!started) await startEngine();
      if (!seqRef.current) seqRef.current = new Sequencer(engineRef.current);
      loadPatch(song.patch);
      // Let the patch reach the worklet before the first noteOn.
      setTimeout(() => {
        setPlayingSong(song.name);
        seqRef.current!.play(song, () => setPlayingSong(null));
      }, 30);
    },
    [loadPatch, started, startEngine],
  );

  const stopSong = useCallback(() => {
    seqRef.current?.stop();
    setPlayingSong(null);
  }, []);

  // Push patch-derived state to the worklet on changes.
  useEffect(() => {
    if (!started) return;
    engine.setAlgorithm(patch.algorithm);
  }, [engine, started, patch.algorithm]);

  useEffect(() => {
    if (!started) return;
    engine.setFeedback(patch.feedback);
  }, [engine, started, patch.feedback]);

  useEffect(() => {
    if (!started) return;
    engine.setMasterLevel(patch.masterLevel);
  }, [engine, started, patch.masterLevel]);

  // Per-operator sync. Each operator sent individually so unrelated operators don't re-send.
  useEffect(() => {
    if (!started) return;
    for (let i = 0; i < 6; i++) engine.setOperator(i, patch.operators[i]);
    // Intentionally depend on each operator; stringify is cheap for six ops of ~50 fields.
  }, [engine, started, patch.operators]);

  const alg = useMemo(() => getAlgorithm(patch.algorithm), [patch.algorithm]);
  const carrierSet = useMemo(() => new Set(alg.carriers), [alg]);

  return (
    <div className="app">
      <header className="top">
        <h1>FM7</h1>
        <div className="patch-info">
          <input
            type="text"
            value={patch.name}
            maxLength={16}
            onChange={(e) => setPatchName(e.target.value)}
            className="patch-name"
          />
          <button
            className="alg-btn"
            onClick={() => setShowAlgPicker((v) => !v)}
            title="Choose algorithm"
          >
            Algo {patch.algorithm}
          </button>
          <label className="master">
            Master
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={patch.masterLevel}
              onChange={(e) => setMasterLevel(Number(e.target.value))}
            />
          </label>
          <label className="feedback">
            FB
            <input
              type="range"
              min={0}
              max={99}
              value={patch.feedback}
              onChange={(e) => setFeedback(Number(e.target.value))}
            />
            <span>{patch.feedback}</span>
          </label>
        </div>
        <div className="controls">
          {!started ? (
            <button className="start-btn" onClick={startEngine}>
              Start Audio
            </button>
          ) : (
            <>
              <span className="status running">audio: on</span>
              {midiStatus.supported ? (
                midiStatus.enabled ? (
                  <span className="status">
                    MIDI: {midiStatus.activeInput ?? 'no input'}
                  </span>
                ) : (
                  <button onClick={enableMidi}>Enable MIDI</button>
                )
              ) : (
                <span className="status">MIDI not supported</span>
              )}
            </>
          )}
        </div>
      </header>

      <section className="bank-row">
        <div className="bank-group">
          <span className="bank-label">Patches</span>
          {PATCH_NAMES.map((name) => (
            <button
              key={name}
              className={`bank-btn ${patch.name === name ? 'active' : ''}`}
              onClick={() => loadPatch(name)}
              disabled={playingSong !== null}
              title={`Load ${name} patch`}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="bank-group">
          <span className="bank-label">Demos</span>
          {DEMO_SONGS.map((song) => {
            const active = playingSong === song.name;
            return (
              <button
                key={song.name}
                className={`bank-btn demo ${active ? 'active' : ''}`}
                onClick={() => (active ? stopSong() : playSong(song))}
                title={`${song.name} — ${song.patch} @ ${song.bpm} BPM`}
              >
                {active ? `■ ${song.name}` : `▶ ${song.name}`}
              </button>
            );
          })}
          {playingSong && (
            <span className="playing-indicator">playing: {playingSong}</span>
          )}
        </div>
      </section>

      {showAlgPicker && (
        <section className="alg-section">
          <AlgorithmSelector
            selected={patch.algorithm}
            onSelect={(id) => {
              setAlgorithm(id);
              setShowAlgPicker(false);
            }}
          />
        </section>
      )}

      <section className="operators">
        {patch.operators.map((op, i) => (
          <OperatorPanel
            key={i}
            index={i}
            operator={op}
            isCarrier={carrierSet.has(i)}
            hasFeedback={alg.feedback === i}
            onChange={(partial) => updateOperator(i, partial)}
            onEnvelopeChange={(env) => updateOperatorEnvelope(i, env)}
          />
        ))}
      </section>

      <section className="kbd-section">
        <div className="kbd-hint">
          {started
            ? 'Play with mouse, computer keys (A S D F G... + Z/X to shift octave), or MIDI.'
            : 'Click Start Audio to begin.'}
        </div>
        <Keyboard
          lowNote={36}
          highNote={84}
          heldNotes={keyboardHeld}
          onNoteOn={(n) => engine.noteOn(n, 100)}
          onNoteOff={(n) => engine.noteOff(n)}
        />
      </section>
    </div>
  );
}
