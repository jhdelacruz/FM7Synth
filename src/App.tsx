import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSynthStore } from './state/synth-store';
import { SynthEngine } from './audio/synth-engine';
import { MidiInput } from './midi/midi-input';
import { ComputerKeyboard } from './midi/computer-keyboard';
import { Keyboard } from './ui/Keyboard';
import { OperatorPanel } from './ui/OperatorPanel';
import { AlgorithmSelector } from './ui/AlgorithmSelector';
import { getAlgorithm } from './audio/algorithms';
import './styles.css';

export function App() {
  const engineRef = useRef<SynthEngine | null>(null);
  const midiRef = useRef<MidiInput | null>(null);
  const kbdRef = useRef<ComputerKeyboard | null>(null);

  const patch = useSynthStore((s) => s.patch);
  const started = useSynthStore((s) => s.started);
  const midiStatus = useSynthStore((s) => s.midiStatus);
  const keyboardHeld = useSynthStore((s) => s.keyboardHeld);
  const setStarted = useSynthStore((s) => s.setStarted);
  const setPatchName = useSynthStore((s) => s.setPatchName);
  const setAlgorithm = useSynthStore((s) => s.setAlgorithm);
  const setFeedback = useSynthStore((s) => s.setFeedback);
  const setMasterLevel = useSynthStore((s) => s.setMasterLevel);
  const updateOperator = useSynthStore((s) => s.updateOperator);
  const updateOperatorEnvelope = useSynthStore((s) => s.updateOperatorEnvelope);
  const setMidiStatus = useSynthStore((s) => s.setMidiStatus);
  const setKeyboardState = useSynthStore((s) => s.setKeyboardState);

  const [showAlgPicker, setShowAlgPicker] = useState(false);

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
