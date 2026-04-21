import { useCallback, useMemo, useRef } from 'react';

interface KeyboardProps {
  lowNote?: number;
  highNote?: number;
  heldNotes: number[];
  onNoteOn: (note: number) => void;
  onNoteOff: (note: number) => void;
}

const WHITE_WIDTH = 28;
const WHITE_HEIGHT = 140;
const BLACK_WIDTH = 18;
const BLACK_HEIGHT = 90;

const isBlack = (note: number): boolean => {
  const pc = ((note % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
};

interface KeyRect {
  note: number;
  black: boolean;
  x: number;
  width: number;
  height: number;
}

function buildKeys(lowNote: number, highNote: number): { keys: KeyRect[]; width: number } {
  const keys: KeyRect[] = [];
  let x = 0;
  for (let n = lowNote; n <= highNote; n++) {
    if (!isBlack(n)) {
      keys.push({ note: n, black: false, x, width: WHITE_WIDTH, height: WHITE_HEIGHT });
      x += WHITE_WIDTH;
    }
  }
  const totalWidth = x;
  // Second pass: place black keys anchored between their neighboring whites.
  for (let n = lowNote; n <= highNote; n++) {
    if (!isBlack(n)) continue;
    const leftWhite = keys.find((k) => !k.black && k.note === n - 1);
    if (!leftWhite) continue;
    const bx = leftWhite.x + WHITE_WIDTH - BLACK_WIDTH / 2;
    keys.push({ note: n, black: true, x: bx, width: BLACK_WIDTH, height: BLACK_HEIGHT });
  }
  return { keys, width: totalWidth };
}

export function Keyboard({
  lowNote = 36,
  highNote = 84,
  heldNotes,
  onNoteOn,
  onNoteOff,
}: KeyboardProps) {
  const { keys, width } = useMemo(() => buildKeys(lowNote, highNote), [lowNote, highNote]);
  const heldSet = useMemo(() => new Set(heldNotes), [heldNotes]);
  const activePointer = useRef<Map<number, number>>(new Map());

  const press = useCallback(
    (note: number, pointerId: number) => {
      activePointer.current.set(pointerId, note);
      onNoteOn(note);
    },
    [onNoteOn],
  );

  const release = useCallback(
    (pointerId: number) => {
      const note = activePointer.current.get(pointerId);
      if (note !== undefined) {
        activePointer.current.delete(pointerId);
        onNoteOff(note);
      }
    },
    [onNoteOff],
  );

  return (
    <svg
      className="keyboard"
      viewBox={`0 0 ${width} ${WHITE_HEIGHT}`}
      width={width}
      height={WHITE_HEIGHT}
      preserveAspectRatio="xMinYMin meet"
    >
      {keys
        .filter((k) => !k.black)
        .map((k) => (
          <rect
            key={k.note}
            x={k.x}
            y={0}
            width={k.width - 1}
            height={k.height}
            rx={2}
            className={`key white ${heldSet.has(k.note) ? 'held' : ''}`}
            onPointerDown={(e) => {
              (e.target as Element).setPointerCapture(e.pointerId);
              press(k.note, e.pointerId);
            }}
            onPointerUp={(e) => release(e.pointerId)}
            onPointerCancel={(e) => release(e.pointerId)}
            onPointerLeave={(e) => release(e.pointerId)}
          />
        ))}
      {keys
        .filter((k) => k.black)
        .map((k) => (
          <rect
            key={k.note}
            x={k.x}
            y={0}
            width={k.width}
            height={k.height}
            rx={2}
            className={`key black ${heldSet.has(k.note) ? 'held' : ''}`}
            onPointerDown={(e) => {
              (e.target as Element).setPointerCapture(e.pointerId);
              press(k.note, e.pointerId);
            }}
            onPointerUp={(e) => release(e.pointerId)}
            onPointerCancel={(e) => release(e.pointerId)}
            onPointerLeave={(e) => release(e.pointerId)}
          />
        ))}
    </svg>
  );
}
