import type { OperatorPatch } from '../audio/patch';
import type { EnvelopeParams } from '../audio/envelope';
import { EnvelopeEditor } from './EnvelopeEditor';

interface Props {
  index: number;
  operator: OperatorPatch;
  isCarrier: boolean;
  hasFeedback: boolean;
  onChange: (partial: Partial<OperatorPatch>) => void;
  onEnvelopeChange: (env: EnvelopeParams) => void;
}

export function OperatorPanel({ index, operator, isCarrier, hasFeedback, onChange, onEnvelopeChange }: Props) {
  return (
    <div className={`op-panel ${isCarrier ? 'carrier' : 'modulator'}`}>
      <header>
        <h3>OP{index + 1}</h3>
        <div className="op-tags">
          {isCarrier && <span className="tag carrier">carrier</span>}
          {!isCarrier && <span className="tag modulator">modulator</span>}
          {hasFeedback && <span className="tag feedback">feedback</span>}
        </div>
      </header>

      <div className="op-row">
        <label>
          Level
          <input
            type="range"
            min={0}
            max={99}
            value={operator.level}
            onChange={(e) => onChange({ level: Number(e.target.value) })}
          />
          <span>{operator.level}</span>
        </label>
      </div>

      <div className="op-row">
        <label className="mode-toggle">
          <input
            type="checkbox"
            checked={operator.fixed}
            onChange={(e) => onChange({ fixed: e.target.checked })}
          />
          Fixed Hz
        </label>
      </div>

      {!operator.fixed ? (
        <div className="op-row">
          <label>
            Ratio
            <input
              type="number"
              min={0.5}
              max={31.5}
              step={0.01}
              value={operator.ratio}
              onChange={(e) => onChange({ ratio: Number(e.target.value) })}
            />
          </label>
        </div>
      ) : (
        <div className="op-row">
          <label>
            Hz
            <input
              type="number"
              min={1}
              max={9772}
              step={1}
              value={operator.fixedHz}
              onChange={(e) => onChange({ fixedHz: Number(e.target.value) })}
            />
          </label>
        </div>
      )}

      <div className="op-row">
        <label>
          Detune
          <input
            type="range"
            min={-50}
            max={50}
            value={operator.detune}
            onChange={(e) => onChange({ detune: Number(e.target.value) })}
          />
          <span>{operator.detune}¢</span>
        </label>
      </div>

      <EnvelopeEditor envelope={operator.envelope} onChange={onEnvelopeChange} />
    </div>
  );
}
