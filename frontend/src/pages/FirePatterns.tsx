import { useEffect, useState } from "react";
import { API, getFireCells } from "../services/api";
import type { FireCell } from "../services/api";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const COLORS = ["#ff8a2b", "#ffd7a1", "#b9541a", "#ffb05c", "#6f625a"];
const num = (v: number) => Math.round(v).toLocaleString("id-ID");
const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2).replace(".", ",")} jt` : v >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(Math.round(v)));
const pct = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

type Data = { season: { month: number; total_fire: number }[]; annual: { year: number; total_fire: number }[]; province: { province: string; total_fire: number }[] };

/** Bulatkan batas atas sumbu agar angka garis bantu enak dibaca. */
const ceil = (v: number) => { const p = 10 ** Math.floor(Math.log10(v || 1)); return Math.ceil((v || 1) / p) * p; };

function Chart({ data, type }: { data: { label: string; value: number; hi?: boolean }[]; type: "bar" | "line" }) {
  const [on, setOn] = useState<number | null>(null);
  const top = ceil(Math.max(...data.map((d) => d.value)));
  const W = type === "line" ? 1200 : 600, H = 250, L = 46, B = 26;
  const step = (W - L) / data.length;
  const x = (i: number) => L + step * i + step / 2;
  const y = (v: number) => 12 + (H - B - 12) * (1 - v / top);
  const line = data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ");
  const tip = on === null ? null : data[on];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="d-chart" role="img" aria-label="Jumlah titik api" onMouseLeave={() => setOn(null)}>
      <defs>
        <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff8a2b" /><stop offset="1" stopColor="#ff8a2b" stopOpacity=".15" /></linearGradient>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffc27a" stopOpacity=".45" /><stop offset="1" stopColor="#ffc27a" stopOpacity="0" /></linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W} y1={y(top * f)} y2={y(top * f)} stroke="var(--line)" strokeDasharray="4 4" />
          <text x={L - 8} y={y(top * f) + 3} textAnchor="end">{short(top * f)}</text>
        </g>
      ))}
      {type === "line" && (
        <>
          <polygon points={`${x(0)},${y(0)} ${line} ${x(data.length - 1)},${y(0)}`} fill="url(#area)" />
          <polyline className="d-draw-line" pathLength={1} points={line} fill="none" stroke="#ffc27a" strokeWidth="2.5" strokeLinejoin="round" />
        </>
      )}
      {data.map((d, i) => (
        <g key={d.label} onMouseEnter={() => setOn(i)}>
          {type === "bar"
            ? <rect className="d-rise-bar" x={x(i) - step * 0.34} y={y(d.value)} width={step * 0.68} height={y(0) - y(d.value)} rx="6" fill="url(#bar)" opacity={on === null ? (d.hi === false ? 0.45 : 1) : on === i ? 1 : 0.4} />
            : <circle cx={x(i)} cy={y(d.value)} r={on === i ? 6 : 3.5} fill="#ffc27a" />}
          <rect x={x(i) - step / 2} y="0" width={step} height={H} fill="transparent" />
          <text x={x(i)} y={H - 8} textAnchor="middle">{d.label}</text>
        </g>
      ))}
      {tip && (
        <g transform={`translate(${Math.min(Math.max(x(on!) - 55, L), W - 110)} ${Math.max(y(tip.value) - 46, 0)})`} pointerEvents="none">
          <rect width="110" height="38" rx="8" fill="#fbf0e4" />
          <text x="10" y="15" className="d-tip">{tip.label}</text>
          <text x="10" y="30" className="d-tip big">{num(tip.value)}</text>
        </g>
      )}
    </svg>
  );
}

export function FirePatterns() {
  const [data, setData] = useState<Data | null>(null);
  const [cells, setCells] = useState<FireCell[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const get = (f: string) => fetch(`${API}/data/${f}`).then((r) => { if (!r.ok) throw new Error(); return r.json(); });
    Promise.all([get("monthly_seasonality.json"), get("annual_trend.json"), get("province_summary.json")])
      .then(([season, annual, province]) => setData({ season, annual, province }))
      .catch(() => setFailed(true));
    getFireCells().then(setCells).catch(() => {});
  }, []);

  if (failed) return <div className="d-issues error">Data gagal dimuat. Pastikan backend menyala di port 8000.</div>;
  if (!data) return <p>Memuat data…</p>;

  const years = Object.entries(data.annual.reduce<Record<string, number>>((t, r) => ({ ...t, [r.year]: (t[r.year] ?? 0) + r.total_fire }), {}))
    .map(([year, value]) => ({ year, value })).sort((a, b) => +a.year - +b.year);
  const months = [...data.season].sort((a, b) => a.month - b.month);
  const provinces = [...data.province].sort((a, b) => b.total_fire - a.total_fire);
  const total = provinces.reduce((t, p) => t + p.total_fire, 0) || 1;
  const last = years[years.length - 1], prev = years[years.length - 2];
  const worst = years.reduce((a, b) => (b.value > a.value ? b : a));
  const peak = months.reduce((a, b) => (b.total_fire > a.total_fire ? b : a));
  const avg = years.reduce((t, r) => t + r.value, 0) / years.length;
  const all = months.reduce((t, r) => t + r.total_fire, 0) || 1;
  const dry = months.filter((r) => r.month >= 7 && r.month <= 10).reduce((t, r) => t + r.total_fire, 0);
  const change = prev ? ((last.value - prev.value) / prev.value) * 100 : 0;

  const slices = [...provinces.slice(0, 4).map((p) => ({ name: p.province, value: p.total_fire })),
    { name: "Lainnya", value: provinces.slice(4).reduce((t, p) => t + p.total_fire, 0) }];
  let start = 0;

  const byName = new Map(provinces.map((p) => [p.province, p.total_fire]));
  const strongest = provinces[0]?.total_fire || 1;
  const island = (kal: boolean) => provinces.filter((p) => p.province.startsWith("Kalimantan") === kal).reduce((t, p) => t + p.total_fire, 0);

  const levels = [
    { name: "Tinggi", color: "#ff8a2b", rule: "di atas 150% rata-rata", list: years.filter((r) => r.value > avg * 1.5) },
    { name: "Sedang", color: "#ffd7a1", rule: "75% sampai 150%", list: years.filter((r) => r.value >= avg * 0.75 && r.value <= avg * 1.5) },
    { name: "Rendah", color: "#93847a", rule: "di bawah 75%", list: years.filter((r) => r.value < avg * 0.75) },
  ];

  const stats: [string, string, string, string?][] = [
    ["Total titik api", short(total), `${years[0].year}–${last.year}`],
    [`Titik api ${last.year}`, short(last.value), prev ? `${change >= 0 ? "▲" : "▼"} ${pct(Math.abs(change))} dari ${prev.year}` : "", change >= 0 ? "up" : "down"],
    ["Bulan puncak", MONTHS[peak.month - 1], `${pct((peak.total_fire / all) * 100)} dari total`],
    ["Tahun terparah", worst.year, `${short(worst.value)} titik api`],
    ["Provinsi teratas", pct((provinces[0].total_fire / total) * 100), provinces[0].province],
  ];

  return (
    <>
      <div className="d-kpis">
        {stats.map(([title, value, note, tone]) => (
          <div className="d-card" key={title}><p>{title}</p><b>{value}</b><small className={tone ?? ""}>{note}</small></div>
        ))}
      </div>

      <div className="d-bento">
        <div className="d-card s7">
          <h3>Pola bulanan</h3>
          <Chart type="bar" data={months.map((r) => ({ label: MONTHS[r.month - 1], value: r.total_fire, hi: r.month >= 7 && r.month <= 10 }))} />
        </div>
        <div className="d-card s5">
          <h3>Porsi per provinsi</h3>
          <div className="d-pie">
            <svg viewBox="0 0 120 120" role="img" aria-label="Porsi titik api per provinsi">
              {slices.map((s, i) => {
                const len = (s.value / total) * 100;
                const node = <circle key={s.name} className="d-draw" cx="60" cy="60" r="46" fill="none" stroke={COLORS[i]} strokeWidth="18" pathLength={100} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-start} transform="rotate(-90 60 60)" />;
                start += len;
                return node;
              })}
              <text x="60" y="56" textAnchor="middle" fill="var(--muted)" fontSize="7">Teratas</text>
              <text x="60" y="68" textAnchor="middle" fill="currentColor" fontSize="8" fontWeight="700">{provinces[0].province.replace("Kalimantan", "Kal.").replace("Sumatera", "Sum.")}</text>
            </svg>
            <table>
              <thead><tr><th>Provinsi</th><th>%</th><th>Titik</th></tr></thead>
              <tbody>{slices.map((s, i) => <tr key={s.name}><td><i className="d-dot" style={{ background: COLORS[i] }} />{s.name}</td><td>{pct((s.value / total) * 100)}</td><td>{short(s.value)}</td></tr>)}</tbody>
            </table>
          </div>
        </div>

        <div className="d-card s12">
          <h3>Tren tahunan</h3>
          <Chart type="line" data={years.map((r) => ({ label: r.year, value: r.value }))} />
        </div>

        <div className="d-card s5">
          <h3>Sebaran wilayah</h3>
          <svg viewBox="94.5 -7 25.5 14" className="d-map" role="img" aria-label="Peta grid Sumatra dan Kalimantan">
            {cells.map((c) => <rect key={c.cell_id} x={c.lng - 0.125} y={-c.lat - 0.125} width="0.25" height="0.25" fill="#ff8a2b" opacity={0.15 + 0.85 * Math.sqrt((byName.get(c.province) ?? 0) / strongest)}><title>{c.province}</title></rect>)}
          </svg>
          <table>
            <tbody>
              {([["Sumatra", island(false)], ["Kalimantan", island(true)]] as const).map(([n, v]) => <tr key={n}><td>{n}</td><td>{num(v)}</td><td>{pct((v / total) * 100)}</td></tr>)}
            </tbody>
          </table>
          <p>Makin pekat, makin banyak titik api di provinsinya.</p>
        </div>
        <div className="d-card s4">
          <h3>Ringkasan cepat</h3>
          <table>
            <tbody>
              {[["Rata-rata per tahun", num(avg)], ["Juli–Oktober", num(dry)], ["Bulan lainnya", num(all - dry)], ["Porsi kemarau", pct((dry / all) * 100)], ["Jumlah provinsi", String(provinces.length)]].map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="d-card s3">
          <h3>Tingkat per tahun</h3>
          {levels.map((l) => (
            <div className="d-lvl" key={l.name}>
              <i style={{ background: l.color }} />
              <div><b>{l.name}: {l.list.length} tahun</b><small>{l.rule}</small><small>{l.list.map((r) => r.year).join(", ") || "–"}</small></div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
