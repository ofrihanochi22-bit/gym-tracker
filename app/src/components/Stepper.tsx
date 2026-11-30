interface Props {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min?: number;
  unit?: string;
}

/** Big −/+ control for gym use; the number itself is also editable. */
export default function Stepper({ label, value, onChange, step, min = 0, unit }: Props) {
  const set = (v: number) => onChange(Math.max(min, Math.round(v * 100) / 100));
  return (
    <div className="stepper">
      <span className="stepper__label">{label}</span>
      <div className="stepper__row">
        <button type="button" className="stepper__btn" onClick={() => set(value + step)} aria-label={`הוספה ל${label}`}>
          +
        </button>
        <label className="stepper__value">
          <input
            type="number"
            inputMode="decimal"
            value={Number.isFinite(value) ? value : ''}
            min={min}
            step={step}
            onChange={(e) => set(e.target.value === '' ? min : Number(e.target.value))}
            aria-label={label}
          />
          {unit && <span className="stepper__unit">{unit}</span>}
        </label>
        <button type="button" className="stepper__btn" onClick={() => set(value - step)} aria-label={`הורדה מ${label}`}>
          −
        </button>
      </div>
    </div>
  );
}
