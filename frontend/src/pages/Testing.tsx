import { useEffect, useRef, useState } from "react";
import { getFireCells, post } from "../services/api";
import type { FireCell, TestInput, TestResult } from "../services/api";
import ResultGlobe from "../components/ResultGlobe";
import type { Dot } from "../components/ResultGlobe";
import { DataEda, HowItWorks } from "./DashPages";
import "./dash.css";
import { BatchXai, Conclusion, Xai } from "./Explain";
import { Donut, HBars, MODEL_COLOR, MODEL_NAME } from "./charts";
import { ModelReport } from "./ModelReport";
import { MAX_MONTH, MAX_ROWS, MIN_MONTH, monthError, parseCsv, rangeError } from "./validate";
import type { Item } from "./validate";

type Tab = "single" | "batch" | "how" | "data" | "report";
const MENU: [Tab, string, string, string][] = [
  ["data", "Data Insights", "Sumber data, isi kolom, dan pola kebakaran.", "M4 20V10 M10 20V4 M16 20v-7 M22 20H2"],
  ["report", "Model Report", "Hasil evaluasi train, validation, dan test.", "M4 4v16h16 M7 15l4-5 3 3 5-7"],
  ["how", "How It Works", "Cara kerja model dan cara membaca hasilnya.", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v6 M12 7.5v.01"],
  ["single", "Single Testing", "Pilih satu grid dan bulan, lalu lihat prediksi beserta faktornya.", "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"],
  ["batch", "Batch Testing", "Unggah CSV untuk menguji banyak lokasi sekaligus.", "M12 3 3 8l9 5 9-5-9-5z M3 13l9 5 9-5"]
];
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

const CITIES: Record<string, [number, number]> = {
  "banda aceh": [5.55, 95.32], medan: [3.59, 98.67], padang: [-0.95, 100.35], pekanbaru: [0.51, 101.45],
  dumai: [1.67, 101.45], jambi: [-1.61, 103.61], palembang: [-2.98, 104.76], bengkulu: [-3.8, 102.26],
  "bandar lampung": [-5.43, 105.26], "pangkal pinang": [-2.13, 106.11], pontianak: [-0.03, 109.33],
  ketapang: [-1.85, 109.97], sampit: [-2.53, 112.95], "palangka raya": [-2.21, 113.92],
  banjarmasin: [-3.32, 114.59], samarinda: [-0.5, 117.15], balikpapan: [-1.27, 116.83], "tanjung selor": [2.84, 117.37],
};

const MODELS = [["transformer", "Transformer"], ["gru", "GRU"], ["mlp", "MLP"], ["random_forest", "Random Forest"]];
const word = (v: boolean) => (v ? "Berisiko" : "Rendah");

export default function Testing() {
  const [tab, setTab] = useState<Tab>("single");
  const [cells, setCells] = useState<FireCell[]>([]);
  const [form, setForm] = useState({ cell_id: "", month: "2025-08", temp: "0", rain: "100", fire: "" });
  const [model, setModel] = useState("transformer");
  const [result, setResult] = useState<TestResult | null>(null);
  const [used, setUsed] = useState("transformer");
  const [rows, setRows] = useState<TestResult[]>([]);
  const [places, setPlaces] = useState<string[]>([]);
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [issues, setIssues] = useState<{ errors: string[]; warnings: string[] }>({ errors: [], warnings: [] });
  const [group, setGroup] = useState<{ list: TestResult[]; model: string; total: number } | null>(null);
  const [detail, setDetail] = useState<{ r: TestResult; model: string } | null>(null);

  useEffect(() => {
    getFireCells().then(setCells).catch(() => setError("Backend belum berjalan di port 8000."));
  }, []);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  const problems = [
    !form.cell_id ? "Grid belum dipilih" : !cells.some((c) => String(c.cell_id) === form.cell_id) && `Grid "${form.cell_id}" tidak ada di data`,
    monthError(form.month),
    rangeError("Perubahan suhu", form.temp, -3, 3),
    rangeError("Curah hujan", form.rain, 0, 300),
    form.fire !== "" && rangeError("Titik api", form.fire, 0, 5000, true),
  ].filter(Boolean) as string[];

  async function task(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const submit = () => task(async () => {
    setResult(null);
    const body: TestInput = { cell_id: form.cell_id, month: form.month, temp_delta: +form.temp, rain_pct: +form.rain, fire_count: form.fire === "" ? null : +form.fire };
    setResult(await post<TestResult>("/predict", { ...body, explain_model: model }));
    setUsed(model);
  });

  const upload = (file?: File) => file && task(async () => {
    setRows([]); setPicked(""); setDetail(null); setGroup(null); setItems([]); setPlaces([]);
    const stop = (message: string) => setIssues({ errors: [message], warnings: [] });
    if (!/\.csv$/i.test(file.name)) return stop(`"${file.name}" bukan file CSV. Di Excel, pilih Save As lalu CSV.`);
    if (file.size > 200_000) return stop("File terlalu besar. Maksimal 200 KB.");
    const parsed = parseCsv(await file.text(), cells, CITIES);
    setIssues({ errors: parsed.errors, warnings: parsed.warnings });
    // Baris yang valid tetap diuji; baris bermasalah dilaporkan di atas
    if (!parsed.items.length) return;
    const res = await post<TestResult[]>("/predict/batch", parsed.items);
    setItems(parsed.items); setPlaces(parsed.names); setRows(res);
    await explainGroup(res, parsed.items, model);
  });

  // SHAP gabungan: jelaskan sampai 10 lokasi dengan skor tertinggi, satu per satu
  const explainGroup = async (res: TestResult[], sent: Item[], key: string) => {
    const top = res.map((r, i) => ({ r, i })).filter((x) => !x.r.error).sort((a, b) => b.r.models[key].score - a.r.models[key].score).slice(0, 10);
    const list: TestResult[] = [];
    setGroup({ list, model: key, total: top.length });
    for (const { i } of top) {
      list.push(await post<TestResult>("/predict", { ...sent[i], explain_model: key }));
      setGroup({ list: [...list], model: key, total: top.length });
    }
  };

  const explain = (i: number) => task(async () => {
    setPicked(rows[i].cell_id); setDetail(null);
    const r = await post<TestResult>("/predict", { ...items[i], explain_model: model });
    setDetail({ r, model });
  });

  const table = [["lokasi", "cell_id", "month", ...MODELS.map((m) => m[1])],
    ...rows.map((r, i) => [places[i], r.cell_id, r.month, ...MODELS.map(([k]) => (r.error ? r.error : word(r.models[k].predicted)))])];
  const download = (file: string, data: string[][]) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\n")], { type: "text/csv" }));
    a.download = file; a.click(); URL.revokeObjectURL(a.href);
  };

  const at = new Map(cells.map((c) => [String(c.cell_id), c]));
  const dot = (id: string, color: string, height: number, label: string): Dot =>
    ({ id, lat: at.get(id)!.lat, lng: at.get(id)!.lng, color, height, label });
  const marked: Dot[] = tab === "batch"
    ? rows.flatMap((r, i) => {
        if (r.error || !at.has(r.cell_id)) return [];
        const m = r.models[model];
        return [dot(r.cell_id, m.predicted ? "#ff5a0a" : "#4ade80", 0.02 + m.score * 0.12, `${places[i]} ${r.month}: ${word(m.predicted)} (${m.score.toFixed(2)})`)];
      })
    : at.has(form.cell_id) ? [dot(form.cell_id, "#ffffff", 0.12, `Grid ${form.cell_id}`)] : [];
  const used_ids = new Set(marked.map((d) => d.id));
  const dots = [...cells.filter((c) => !used_ids.has(String(c.cell_id)))
    .map((c) => dot(String(c.cell_id), "rgba(255,170,60,.3)", 0.003, `${c.province}, grid ${c.cell_id}`)), ...marked];
  const focus = marked.find((d) => d.id === picked) ?? marked[0];

  const peak = result ? Math.max(1, ...result.history.map((h) => h.fire)) : 1;
  const ranked = rows.map((r, i) => ({ r, i, score: r.error ? -1 : r.models[model].score })).sort((a, b) => b.score - a.score);
  const done = rows.filter((r) => !r.error);
  const high = done.filter((r) => r.models[model].predicted).length;
  const split = done.filter((r) => new Set(Object.values(r.models).map((m) => m.predicted)).size > 1).length;

  const [, title, subtitle] = MENU.find((m) => m[0] === tab)!;

  // Parallax latar: posisi kursor dan scroll dikirim ke CSS
  const app = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      app.current?.style.setProperty("--px", String(e.clientX / window.innerWidth - 0.5));
      app.current?.style.setProperty("--py", String(e.clientY / window.innerHeight - 0.5));
    };
    const scroll = () => app.current?.style.setProperty("--sy", String(window.scrollY));
    window.addEventListener("pointermove", move);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("scroll", scroll); };
  }, []);

  const card = ([key, label]: string[]) => {
    const m = result?.models[key];
    return (
      <button type="button" key={key} className={`d-card d-model ${model === key ? "d-warm" : ""}`} aria-pressed={model === key} onClick={() => setModel(key)}>
        <h3>{label}</h3>
        <span className="d-big">{m ? m.score.toFixed(2) : "–"}<small> /1.00</small></span>
        <div className="d-ticks" key={m?.score ?? "kosong"}>
          {Array.from({ length: 24 }, (_, i) => (
            <i key={i} className={m && i === Math.min(23, Math.floor(m.threshold * 24)) ? "edge" : m && (i + 0.5) / 24 <= m.score ? "on" : ""} style={{ height: `${45 + ((i * 7) % 11) * 5}%`, animationDelay: `${i * 20}ms` }} />
          ))}
        </div>
        {m ? <span className={`d-pill ${m.predicted ? "hot" : "low"}`}>{word(m.predicted)} · batas {m.threshold.toFixed(2)}</span> : <span className="d-pill">Belum diuji</span>}
      </button>
    );
  };

  return (
    <div className="d-app" ref={app}>
      <div className="d-bg" aria-hidden="true"><i /><i /><i /><b /></div>
      <aside className="d-side">
        <div className="d-brand">Pyro Intelligence</div>
        {MENU.map(([key, label, , icon]) => (
          <button key={key} type="button" className={tab === key ? "on" : ""} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>
            <Icon d={icon} />{label}
          </button>
        ))}
        <a href="#top"><Icon d="M3 11l9-8 9 8 M5 9.5V21h14V9.5" />Home</a>
      </aside>
      <main className="d-main">
        <div className="d-head"><h1>{title}</h1><p>{subtitle}</p></div>
        {tab === "how" && <HowItWorks />}
        {tab === "data" && <DataEda />}
        {tab === "report" && <ModelReport />}
        {(tab === "single" || tab === "batch") && error && <p className="d-error" role="alert">{error}</p>}
        {tab === "single" && (
          <div className="d-stage">
            <div className="d-col">{MODELS.slice(0, 2).map(card)}</div>
            <div className="d-card d-globe">
              <ResultGlobe dots={dots} focus={focus} onPick={(id) => setForm({ ...form, cell_id: id })} />
              <p>{form.cell_id ? `Grid ${form.cell_id} dipilih` : "Klik titik di globe untuk memilih grid."}</p>
            </div>
            <div className="d-col">{MODELS.slice(2).map(card)}</div>
          </div>
        )}
        {tab === "single" && (
          <>
            <div className="d-card d-form">
              <label>Grid (cell_id)
                <input list="cells" value={form.cell_id} onChange={set("cell_id")} />
                <datalist id="cells">{cells.map((c) => <option key={c.cell_id} value={c.cell_id}>{c.province}</option>)}</datalist>
              </label>
              <label>Bulan target<input type="month" min={MIN_MONTH} max={MAX_MONTH} value={form.month} onChange={set("month")} /></label>
              <label>Ubah suhu (°C)<input type="number" min={-3} max={3} step={0.5} value={form.temp} onChange={set("temp")} /></label>
              <label>Curah hujan (% dari asli)<input type="number" min={0} max={300} value={form.rain} onChange={set("rain")} /></label>
              <label>Titik api bulan terakhir<input type="number" min={0} max={5000} placeholder="asli" value={form.fire} onChange={set("fire")} /></label>
              <button type="button" className="d-btn main" disabled={busy || problems.length > 0} onClick={submit}>{busy ? "Menghitung…" : "Jalankan uji"}</button>
              {form.cell_id && problems.length > 0 && <ul className="d-issues error" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
            </div>
            {result && (
              <>
                {model !== used && <p className="d-note">Klik "Jalankan uji" lagi untuk menjelaskan model yang baru dipilih.</p>}
                <Conclusion r={result} model={used} />
                <div className="d-bento">
                  <div className="d-card s7">
                    <h3>Skor tiap model dibanding batasnya</h3>
                    <HBars max={1} rows={Object.entries(result.models).map(([k, m]) => ({ name: MODEL_NAME[k], value: m.score, mark: m.threshold, color: MODEL_COLOR[k], text: m.score.toFixed(2) }))} />
                    <p>Garis putih adalah batas. Batang yang melewatinya berarti berisiko.</p>
                  </div>
                  <div className="d-card s5">
                    <h3>Kesepakatan model</h3>
                    <Donut center={`${Object.values(result.models).filter((m) => m.predicted).length}/4`} label="berisiko" parts={[{ name: "Berisiko", value: Object.values(result.models).filter((m) => m.predicted).length, color: "#f06c6c" }, { name: "Rendah", value: Object.values(result.models).filter((m) => !m.predicted).length, color: "#5fbf8a" }]} />
                  </div>
                  <div className="d-card s5">
                    <h3>Titik api 12 bulan yang dibaca model</h3>
                    <div className="d-bars">
                      {result.history.map((h) => (
                        <div key={h.month} title={`${h.month}: ${h.fire}`}>
                          <small>{h.fire}</small><i className="hi" style={{ height: (h.fire / peak) * 150 + 3 }} /><small>{h.month.slice(5)}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="d-wrap s7"><Xai r={result} model={used} /></div>
                </div>
              </>
            )}
          </>
        )}
        {tab === "batch" && (
          <>
            <div className="d-bento">
              <div className="d-card s5">
                <h3>Unggah CSV</h3>
                <p>Wajib <code>month</code> dan salah satu dari <code>city</code>, <code>cell_id</code>, atau <code>lat,lon</code>. Opsional <code>temp_delta</code>, <code>rain_pct</code>, <code>fire_count</code>. Maksimal {MAX_ROWS} baris.</p>
                <div className="d-actions">
                  <input type="file" accept=".csv" aria-label="Unggah CSV" disabled={busy || !cells.length} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
                  <button type="button" className="d-btn" onClick={() => download("contoh.csv", [["city", "month", "temp_delta", "rain_pct"], ...Object.keys(CITIES).map((c) => [c, "2025-09", "0", "100"])])}>Unduh contoh</button>
                  <button type="button" className="d-btn" disabled={!rows.length} onClick={() => download("hasil.csv", table)}>Unduh hasil</button>
                </div>
              </div>
              <div className="d-card d-warm d-stat"><h3>Berisiko</h3><span className="d-big">{rows.length ? high : "–"}</span><p>lokasi</p></div>
              <div className="d-card d-cream d-stat"><h3>Rendah</h3><span className="d-big">{rows.length ? done.length - high : "–"}</span><p>lokasi</p></div>
              <div className="d-card d-stat"><h3>Model beda pendapat</h3><span className="d-big">{rows.length ? split : "–"}</span><p>dari {rows.length || 0} lokasi</p></div>
            </div>

            {busy && <p className="d-note">Menghitung…</p>}
            {issues.errors.length > 0 && (
              <div className="d-issues error" role="alert">
                <b>{issues.errors.length} masalah ditemukan. {rows.length ? "Baris lain tetap diuji." : "Belum ada yang diuji."}</b>
                <ul>{issues.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}</ul>
                {issues.errors.length > 20 && <p>dan {issues.errors.length - 20} lainnya.</p>}
              </div>
            )}
            {issues.warnings.length > 0 && <ul className="d-issues warn">{issues.warnings.slice(0, 10).map((w) => <li key={w}>{w}</li>)}</ul>}

            {done.length > 0 && (
              <div className="d-bento">
                <div className="d-card s4">
                  <h3>Sebaran status</h3>
                  <Donut center={`${Math.round((high / done.length) * 100)}%`} label="berisiko" parts={[{ name: "Berisiko", value: high, color: "#f06c6c" }, { name: "Rendah", value: done.length - high, color: "#5fbf8a" }]} />
                </div>
                <div className="d-card s4">
                  <h3>Lokasi berisiko menurut tiap model</h3>
                  <HBars max={done.length} rows={MODELS.map(([k, n]) => { const c = done.filter((r) => r.models[k].predicted).length; return { name: n, value: c, color: MODEL_COLOR[k], text: String(c) }; })} />
                </div>
                <div className="d-card s4">
                  <h3>Sebaran skor {MODEL_NAME[model]}</h3>
                  <div className="d-bars">
                    {Array.from({ length: 10 }, (_, b) => done.filter((r) => Math.min(9, Math.floor(r.models[model].score * 10)) === b).length).map((c, b, all) => (
                      <div key={b} title={`${b / 10} sampai ${(b + 1) / 10}: ${c} lokasi`}><small>{c}</small><i className="hi" style={{ height: (c / Math.max(1, ...all)) * 110 + 3, background: MODEL_COLOR[model] }} /><small>.{b}</small></div>
                    ))}
                  </div>
                </div>
                <div className="d-card s12">
                  <h3>Rata-rata skor per provinsi ({MODEL_NAME[model]})</h3>
                  <HBars max={1} rows={[...new Set(done.map((r) => r.province))].map((p) => { const g = done.filter((r) => r.province === p); const v = g.reduce((s, r) => s + r.models[model].score, 0) / g.length; return { name: `${p} (${g.length})`, value: v, color: "#ff8a2b", text: v.toFixed(2) }; }).sort((a, b) => b.value - a.value)} />
                </div>
              </div>
            )}
            {group && <BatchXai list={group.list} model={group.model} total={group.total} />}

            <div className="d-bento">
              <div className="d-card d-globe s5">
                <ResultGlobe dots={dots} focus={focus} onPick={(id) => { const i = rows.findIndex((r) => r.cell_id === id); if (i >= 0) explain(i); }} />
                <p>{rows.length ? "Klik lokasi untuk melihat penjelasannya." : "Sebaran hasil akan tampil di sini."}</p>
              </div>
              <div className="d-card s7">
                <div className="d-listhead">
                  <h3>Hasil, diurutkan dari skor tertinggi</h3>
                  <label>Model
                    <select value={model} disabled={busy} onChange={(e) => { const key = e.target.value; setModel(key); setDetail(null); if (rows.length) task(() => explainGroup(rows, items, key)); }}>{MODELS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                  </label>
                </div>
                {!rows.length ? <p>Belum ada hasil. Unduh contoh CSV, lalu unggah untuk mencoba.</p> : (
                  <div className="d-scroll">
                    <table>
                      <thead><tr><th>Lokasi</th><th>Bulan</th><th>Skor</th><th>Status</th><th>Sepakat</th><th /></tr></thead>
                      <tbody>
                        {ranked.map(({ r, i }) => r.error ? (
                          <tr key={i}><td>{places[i]}</td><td>{r.month}</td><td colSpan={4} className="d-bad">{r.error}</td></tr>
                        ) : (
                          <tr key={i} className={picked === r.cell_id ? "on" : ""}>
                            <td>{places[i]}</td><td>{r.month}</td><td>{r.models[model].score.toFixed(2)}</td>
                            <td><span className={`d-pill ${r.models[model].predicted ? "hot" : "low"}`}>{word(r.models[model].predicted)}</span></td>
                            <td>{Object.values(r.models).filter((m) => m.predicted === r.models[model].predicted).length}/4</td>
                            <td><button type="button" className="d-btn small" disabled={busy} onClick={() => explain(i)}>Jelaskan</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
            {detail && <><Conclusion r={detail.r} model={detail.model} /><Xai r={detail.r} model={detail.model} /></>}
          </>
        )}
      </main>
    </div>
  );
}
