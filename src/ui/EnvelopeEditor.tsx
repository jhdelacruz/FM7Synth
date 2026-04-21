import { useMemo } from 'react';
import type { EnvelopeParams } from '../audio/envelope';
import { rateToSeconds } from '../audio/envelope';

interface Props {
  envelope: EnvelopeParams;
  onChange: (next: EnvelopeParams) => void;
}

const W = 240;
const H = 80;

function buildPath(env: EnvelopeParams): string {
  // Visualize as four segments with widths proportional to rate-implied time, clamped.
  const times = env.rates.map((r) => Math.min(rateToSeconds(r), 4));
  const levels = env.levels.map((l) => Math.max(0, Math.min(99, l)) / 99);
  const total = times.reduce((a, b) => a + b, 0) || 1;
  const points: Array<[number, number]> = [];
  let t = 0;
  points.push([0, H]);
  // Attack to L1
  t += times[0];
  points.push([(t / total) * W, H - levels[0] * H]);
  // Decay1 to L2
  t += times[1];
  points.push([(t / total) * W, H - levels[1] * H]);
  // Decay2 to L3 (sustain)
  t += times[2];
  points.push([(t / total) * W, H - levels[2] * H]);
  // Release to L4
  t += times[3];
  points.push([(t / total) * W, H - levels[3] * H]);
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

export function EnvelopeEditor({ envelope, onChange }: Props) {
  const path = useMemo(() => buildPath(envelope), [envelope]);

  const update = (kind: 'rate' | 'level', index: number, value: number) => {
    const v = Math.max(0, Math.min(99, Math.round(value)));
    if (kind === 'rate') {
      const rates = [...envelope.rates] as EnvelopeParams['rates'];
      rates[index] = v;
      onChange({ ...envelope, rates });
    } else {
      const levels = [...envelope.levels] as EnvelopeParams['levels'];
      levels[index] = v;
      onChange({ ...envelope, levels });
    }
  };

  return (
    <div className="envelope-editor">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="env-graph">
        <rect x={0} y={0} width={W} height={H} className="env-bg" />
        <path d={path} className="env-line" />
      </svg>
      <div className="env-rows">
        <div className="env-row">
          {envelope.rates.map((r, i) => (
            <label key={`r${i}`}>
              R{i + 1}
              <input
                type="range"
                min={0}
                max={99}
                value={r}
                onChange={(e) => update('rate', i, Number(e.target.value))}
              />
              <span>{r}</span>
            </label>
          ))}
        </div>
        <div className="env-row">
          {envelope.levels.map((l, i) => (
            <label key={`l${i}`}>
              L{i + 1}
              <input
                type="range"
                min={0}
                max={99}
                value={l}
                onChange={(e) => update('level', i, Number(e.target.value))}
              />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
