import { ALGORITHMS } from '../audio/algorithms';

interface Props {
  selected: number; // 1..32
  onSelect: (id: number) => void;
}

// Tiny stacked-box diagram: lines up the six operators by how the graph organizes them,
// using a column-per-stack layout derived from the mod table.
function diagram(id: number): JSX.Element {
  const alg = ALGORITHMS[id - 1];
  const carriers = new Set(alg.carriers);
  const feedback = alg.feedback;

  // Depth = number of edges from any carrier upward. Modulators of modulators sit higher.
  const depth = new Array<number>(6).fill(0);
  const incoming: number[][] = Array.from({ length: 6 }, () => []);
  for (const [m, c] of alg.modulations) {
    incoming[c].push(m);
  }
  // BFS from carriers.
  const queue: number[] = [...alg.carriers];
  const visited = new Set<number>(alg.carriers);
  while (queue.length) {
    const c = queue.shift()!;
    for (const m of incoming[c]) {
      if (depth[m] < depth[c] + 1) depth[m] = depth[c] + 1;
      if (!visited.has(m)) {
        visited.add(m);
        queue.push(m);
      }
    }
  }

  const boxW = 14;
  const boxH = 12;
  const gap = 3;
  const cols = 6;
  const w = cols * (boxW + gap);
  const h = 4 * (boxH + gap);

  // Layout operator i at (column = opIndex, row = depth[i]) — one per column.
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="alg-svg">
      {alg.modulations.map(([m, c], i) => {
        const x1 = m * (boxW + gap) + boxW / 2;
        const y1 = h - (depth[m] + 1) * (boxH + gap) + boxH / 2;
        const x2 = c * (boxW + gap) + boxW / 2;
        const y2 = h - (depth[c] + 1) * (boxH + gap) + boxH / 2;
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="alg-edge" />;
      })}
      {Array.from({ length: 6 }, (_, i) => {
        const x = i * (boxW + gap);
        const y = h - (depth[i] + 1) * (boxH + gap);
        const isCarrier = carriers.has(i);
        const isFb = feedback === i;
        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={boxW}
              height={boxH}
              className={`alg-box ${isCarrier ? 'carrier' : ''} ${isFb ? 'fb' : ''}`}
              rx={2}
            />
            <text x={x + boxW / 2} y={y + boxH / 2 + 3} textAnchor="middle" className="alg-label">
              {i + 1}
            </text>
            {isFb && (
              <path
                d={`M${x + boxW} ${y + 2} q 5 0 0 ${boxH - 4}`}
                className="alg-fb-path"
                fill="none"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function AlgorithmSelector({ selected, onSelect }: Props) {
  return (
    <div className="alg-grid">
      {ALGORITHMS.map((a) => (
        <button
          key={a.id}
          className={`alg-cell ${a.id === selected ? 'active' : ''}`}
          onClick={() => onSelect(a.id)}
          title={`Algorithm ${a.id}`}
        >
          <span className="alg-num">{a.id}</span>
          {diagram(a.id)}
        </button>
      ))}
    </div>
  );
}
