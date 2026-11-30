import { formatKg } from '../logic';

export interface ChartPoint {
  date: string; // ISO
  value: number;
}

const W = 340;
const H = 180;
const PAD = { top: 16, right: 12, bottom: 28, left: 40 };

/** Minimal line chart (D16: no chart library). Time runs left to right, oldest first, as charts usually do even in Hebrew. */
export default function ProgressChart({ points, unit }: { points: ChartPoint[]; unit: string }) {
  if (points.length === 0) return null;
  const values = points.map((p) => p.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => (points.length === 1 ? PAD.left + innerW / 2 : PAD.left + (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - ((v - min) / (max - min)) * innerH;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const shortDate = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`גרף התקדמות (${unit})`}>
      {[min, (min + max) / 2, max].map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="chart__grid" />
          <text x={PAD.left - 6} y={y(v) + 4} className="chart__label" textAnchor="end">
            {formatKg(v)}
          </text>
        </g>
      ))}
      <path d={path} className="chart__line" />
      {points.map((p, i) => (
        <circle key={p.date} cx={x(i)} cy={y(p.value)} r={4} className="chart__dot">
          <title>{`${shortDate(p.date)}: ${formatKg(p.value)} ${unit}`}</title>
        </circle>
      ))}
      <text x={x(0)} y={H - 8} className="chart__label" textAnchor="middle">{shortDate(points[0].date)}</text>
      {points.length > 1 && (
        <text x={x(points.length - 1)} y={H - 8} className="chart__label" textAnchor="middle">
          {shortDate(points[points.length - 1].date)}
        </text>
      )}
    </svg>
  );
}
