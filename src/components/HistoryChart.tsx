import { useState, type PointerEvent } from 'react';

export interface Point {
  label: string;
  value: number;
}

interface Props {
  title: string;
  points: Point[];
  format: (v: number) => string;
  /** Fixed y-domain; defaults to [0, max]. */
  domain?: [number, number];
}

const W = 440;
const H = 150;
const PAD = { l: 36, r: 10, t: 10, b: 20 };

function niceCeil(v: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

/** Single-series line chart with hover tooltip. Hand-rolled SVG, no chart lib. */
export function HistoryChart({ title, points, format, domain }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return null;

  const max = domain ? domain[1] : niceCeil(Math.max(...points.map((p) => p.value), 1e-9) * 1.1);
  const min = domain ? domain[0] : 0;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => PAD.t + ih - ((v - min) / (max - min)) * ih;
  const ticks = [min, (min + max) / 2, max];
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const last = points.length - 1;

  const track = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    });
    setHover(best);
  };

  return (
    <figure className="chart" style={{ margin: 0 }}>
      <div className="section-label">{title}</div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ touchAction: 'pan-y' }}
        role="img"
        aria-label={`${title}: ${points.map((p) => `${p.label} ${format(p.value)}`).join(', ')}`}
        onPointerLeave={() => setHover(null)}
        onPointerMove={track}
        onPointerDown={track}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize={10} fill="var(--faint)">
              {format(t)}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--faint)" strokeWidth={1} />}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(p.value)}
            r={hover === i || i === last ? 4.5 : points.length > 30 ? 0 : 2.5}
            fill={i === last ? 'var(--accent)' : 'var(--bg)'}
            stroke="var(--accent)"
            strokeWidth={2}
          />
        ))}
        <text x={x(last)} y={y(points[last].value) - 10} textAnchor="end" fontSize={11} fill="var(--text)">
          {format(points[last].value)}
        </text>
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `calc(${(y(points[hover].value) / H) * 100}% + 26px)` }}>
          {format(points[hover].value)}
          <small>{points[hover].label}</small>
        </div>
      )}
    </figure>
  );
}
