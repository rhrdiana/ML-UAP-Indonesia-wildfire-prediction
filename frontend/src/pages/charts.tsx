import { useState } from "react";
import type React from "react";

export const MODEL_COLOR: Record<string, string> = { transformer: "#ff8a2b", gru: "#ffd7a1", mlp: "#b9541a", random_forest: "#93847a" };
export const MODEL_NAME: Record<string, string> = { transformer: "Transformer", gru: "GRU", mlp: "MLP", random_forest: "Random Forest" };

export function Donut({ parts, center, label }: { parts: { name: string; value: number; color: string }[]; center: string; label: string }) {
  const total = parts.reduce((t, p) => t + p.value, 0) || 1;
  let start = 0;
  return (
    <div className="d-donut">
      <svg viewBox="0 0 120 120" role="img" aria-label={label}>
        <circle cx="60" cy="60" r="48" fill="none" stroke="var(--line)" strokeWidth="14" />
        {parts.map((p) => {
          const len = (p.value / total) * 100;
          const node = <circle key={p.name} className="d-draw" cx="60" cy="60" r="48" fill="none" stroke={p.color} strokeWidth="14" pathLength={100} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-start} transform="rotate(-90 60 60)" />;
          start += len;
          return node;
        })}
        <text x="60" y="62" textAnchor="middle" fill="currentColor" fontSize="24" fontWeight="700">{center}</text>
        <text x="60" y="77" textAnchor="middle" fill="currentColor" fontSize="9" opacity=".7">{label}</text>
      </svg>
      <ul>{parts.map((p) => <li key={p.name}><i style={{ background: p.color }} />{p.name}: <b>{p.value}</b></li>)}</ul>
    </div>
  );
}

/** Batang horizontal 0..max, opsional dengan garis batas. */
export function HBars({ rows, max }: { rows: { name: string; value: number; color: string; text: string; mark?: number }[]; max: number }) {
  return (
    <div>
      {rows.map((r) => (
        <div className="d-hbar" key={r.name}>
          <span>{r.name}</span>
          <div><i style={{ width: `${(r.value / (max || 1)) * 100}%`, background: r.color }} />{r.mark !== undefined && <b style={{ left: `${(r.mark / (max || 1)) * 100}%` }} />}</div>
          <span>{r.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Batang vertikal dengan sumbu mulai dari 0 agar perbandingannya jujur. */
export function VBars({ rows }: { rows: { name: string; value: number; color: string }[] }) {
  const y = (v: number) => 16 + 190 * (1 - v);
  const step = 540 / rows.length;
  return (
    <svg viewBox="0 0 580 240" className="d-plot" role="img" aria-label="Perbandingan model">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1="36" x2="576" y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray="4 4" />
          <text x="28" y={y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const cx = 36 + step * i + step / 2;
        return (
          <g key={r.name}>
            <rect className="d-grow-up" x={cx - 26} y={y(r.value)} width="52" height={y(0) - y(r.value)} rx="8" fill={r.color} />
            <text x={cx} y={y(r.value) - 6} textAnchor="middle" className="d-val">{r.value.toFixed(3)}</text>
            <text x={cx} y="228" textAnchor="middle">{r.name}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Nilai y kurva pada posisi x tertentu (interpolasi linear). */
function at(points: number[][], x: number) {
  const i = points.findIndex((p) => p[0] >= x);
  if (i <= 0) return (i === 0 ? points[0] : points[points.length - 1])[1];
  const [x0, y0] = points[i - 1], [x1, y1] = points[i];
  return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

export function LineChart({ series, x, y, base }: { series: { name: string; color: string; points: number[][] }[]; x: string; y: string; base: { label: string; from: number; to: number } }) {
  const [hover, setHover] = useState<number | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const shown = series.filter((s) => !off.includes(s.name));
  const px = (v: number) => 48 + v * 532, py = (v: number) => 14 + (1 - v) * 260;
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const v = (((e.clientX - box.left) / box.width) * 600 - 48) / 532;
    setHover(Math.min(1, Math.max(0, v)));
  };

  return (
    <div>
      <svg viewBox="0 0 600 320" className="d-plot" role="img" aria-label={`${y} terhadap ${x}`} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={px(0)} x2={px(1)} y1={py(v)} y2={py(v)} stroke="var(--line)" />
            <line x1={px(v)} x2={px(v)} y1={py(0)} y2={py(1)} stroke="var(--line)" />
            <text x={px(0) - 8} y={py(v) + 4} textAnchor="end">{v}</text>
            <text x={px(v)} y={py(0) + 18} textAnchor="middle">{v}</text>
          </g>
        ))}
        <line x1={px(0)} y1={py(base.from)} x2={px(1)} y2={py(base.to)} stroke="var(--muted)" strokeDasharray="5 5" />
        {shown.map((s) => <polyline key={s.name} className="d-draw-line" pathLength={1} points={s.points.map(([a, b]) => `${px(a)},${py(b)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" />)}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={px(hover)} x2={px(hover)} y1={py(0)} y2={py(1)} stroke="var(--text)" opacity=".5" />
            {shown.map((s) => <circle key={s.name} cx={px(hover)} cy={py(at(s.points, hover))} r="4" fill={s.color} />)}
          </g>
        )}
        <text x={px(0.5)} y="314" textAnchor="middle">{x}</text>
        <text transform={`translate(12 ${py(0.5)}) rotate(-90)`} textAnchor="middle">{y}</text>
      </svg>
      <div className="d-readout">{hover === null ? `Arahkan kursor ke grafik untuk membaca nilai. Garis putus-putus: ${base.label}.` : `${x} = ${hover.toFixed(2)}`}</div>
      <div className="d-legend">
        {series.map((s) => (
          <button type="button" key={s.name} className={off.includes(s.name) ? "off" : ""} aria-pressed={!off.includes(s.name)}
            onClick={() => setOff(off.includes(s.name) ? off.filter((n) => n !== s.name) : [...off, s.name])}>
            <i style={{ background: s.color }} />{s.name}{hover !== null && !off.includes(s.name) && <b>{at(s.points, hover).toFixed(3)}</b>}
          </button>
        ))}
      </div>
    </div>
  );
}
