import { useState } from "react";
import { HBars, MODEL_NAME } from "./charts";

type Group = { key: string; tp: number; fp: number; fn: number; tn: number };
export type Errors = { month: Group[]; province: Group[]; history: Group[] };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
/** Bagian api yang tidak terdeteksi, dan bagian non-api yang salah ditandai. */
const missed = (g: Group) => g.fn / (g.tp + g.fn || 1);
const alarm = (g: Group) => g.fp / (g.fp + g.tn || 1);
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;

function MonthLines({ rows }: { rows: Group[] }) {
  const x = (g: Group) => 60 + (Number(g.key) - 1) * 100;
  const y = (v: number) => 20 + (1 - v) * 190;
  const top = Math.min(1, Math.ceil(Math.max(0.1, ...rows.flatMap((g) => [missed(g), alarm(g)])) * 5) / 5);
  const h = (v: number) => y(v / top);
  return (
    <svg viewBox="0 0 1200 245" className="d-plot" role="img" aria-label="Tingkat kesalahan per bulan">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1="44" x2="1190" y1={h(top * f)} y2={h(top * f)} stroke="var(--line)" strokeDasharray="4 4" />
          <text x="36" y={h(top * f) + 4} textAnchor="end">{pct(top * f)}</text>
        </g>
      ))}
      {([[missed, "#ff8a2b"], [alarm, "#ffd7a1"]] as const).map(([f, color]) => (
        <g key={color}>
          <polyline className="d-draw-line" pathLength={1} fill="none" stroke={color} strokeWidth="2.5" points={rows.map((g) => `${x(g)},${h(f(g))}`).join(" ")} />
          {rows.map((g) => (
            <g key={g.key}>
              <circle cx={x(g)} cy={h(f(g))} r="4" fill={color}><title>{`${MONTHS[Number(g.key) - 1]}: ${pct(f(g))}`}</title></circle>
              <text x={x(g)} y={h(f(g)) + (f(g) >= (f === missed ? alarm(g) : missed(g)) ? -9 : 17)} textAnchor="middle" style={{ fill: color }}>{pct(f(g))}</text>
            </g>
          ))}
        </g>
      ))}
      {rows.map((g) => <text key={g.key} x={x(g)} y="240" textAnchor="middle">{MONTHS[Number(g.key) - 1]}</text>)}
    </svg>
  );
}

export function ErrorAnalysis({ models }: { models: Record<string, Errors | undefined> }) {
  const names = Object.keys(models);
  const [model, setModel] = useState(names.includes("gru") ? "gru" : names[0]);
  const e = models[model];
  if (!e) return <div className="d-issues warn">Jalankan ulang <code>python dataset/buat_report.py</code> untuk memunculkan analisis kesalahan.</div>;

  const provinces = e.province.filter((g) => g.tp + g.fn >= 20);
  const worstMiss = [...provinces].sort((a, b) => missed(b) - missed(a));
  const worstAlarm = [...provinces].sort((a, b) => alarm(b) - alarm(a));
  const fn = e.history.reduce((t, g) => t + g.fn, 0), fp = e.history.reduce((t, g) => t + g.fp, 0);
  const quiet = e.history.find((g) => g.key === "0"), active = e.history.find((g) => g.key === "1");

  return (
    <div className="d-errors">
      <div className="d-listhead">
        <h2>Analisis kesalahan</h2>
        <select className="d-mini" aria-label="Model" value={model} onChange={(ev) => setModel(ev.target.value)}>{names.map((m) => <option key={m} value={m}>{MODEL_NAME[m]}</option>)}</select>
      </div>

      <div className="d-bento">
        <div className="d-card s3"><h3>Kebakaran terlewat</h3><span className="d-big">{fn.toLocaleString("id-ID")}</span><p>diprediksi rendah, ternyata ada api</p></div>
        <div className="d-card s3"><h3>Salah alarm</h3><span className="d-big">{fp.toLocaleString("id-ID")}</span><p>diprediksi berisiko, ternyata aman</p></div>
        {quiet && <div className="d-card d-warm s3"><h3>Api baru muncul</h3><span className="d-big">{pct(missed(quiet))}</span><p>terlewat, jika bulan sebelumnya tidak ada api</p></div>}
        {active && <div className="d-card s3"><h3>Api berlanjut</h3><span className="d-big">{pct(missed(active))}</span><p>terlewat, jika bulan sebelumnya sudah ada api</p></div>}

        <div className="d-card s12">
          <h3>Tingkat kesalahan per bulan</h3>
          <MonthLines rows={e.month} />
          <div className="d-legend">
            <span><i style={{ background: "#ff8a2b" }} />Terlewat: api yang tidak terdeteksi</span>
            <span><i style={{ background: "#ffd7a1" }} />Salah alarm: daerah aman yang ditandai</span>
          </div>
        </div>

        <div className="d-card s6">
          <h3>Provinsi dengan api paling sering terlewat</h3>
          <HBars max={1} rows={worstMiss.slice(0, 8).map((g) => ({ name: g.key, value: missed(g), color: "#ff8a2b", text: pct(missed(g)) }))} />
        </div>
        <div className="d-card s6">
          <h3>Provinsi dengan salah alarm tertinggi</h3>
          <HBars max={1} rows={worstAlarm.slice(0, 8).map((g) => ({ name: g.key, value: alarm(g), color: "#ffd7a1", text: pct(alarm(g)) }))} />
          <p>Hanya provinsi dengan minimal 20 kejadian api pada data ini.</p>
        </div>
      </div>
    </div>
  );
}
