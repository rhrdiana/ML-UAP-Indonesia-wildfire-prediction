import { useEffect, useState } from "react";
import { HBars, LineChart, MODEL_COLOR, MODEL_NAME, VBars } from "./charts";
import { ErrorAnalysis } from "./ErrorAnalysis";
import type { Errors } from "./ErrorAnalysis";
import { TuningReport } from "./TuningReport";
import type { Tuning } from "./TuningReport";
import { API } from "../services/api";

type Split = "train" | "val" | "test";
type Stat = { rows: number; accuracy: number; precision: number; recall: number; f1: number; roc_auc: number; pr_auc: number; confusion: { tn: number; fp: number; fn: number; tp: number }; roc: number[][]; pr: number[][]; errors?: Errors };
type Report = { tuning?: Tuning; models: Record<string, { threshold: number; splits: Record<Split, Stat> }> };

const SPLITS: [Split, string][] = [["train", "Train (s.d. 2021)"], ["val", "Validation (2022–2023)"], ["test", "Test (2024–2025)"]];
const METRICS = [["accuracy", "Accuracy"], ["precision", "Precision"], ["recall", "Recall"], ["f1", "F1"], ["roc_auc", "ROC-AUC"], ["pr_auc", "PR-AUC"]] as const;

export function ModelReport() {
  const [data, setData] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [split, setSplit] = useState<Split>("test");
  const [view, setView] = useState<"eval" | "tuning">("eval");
  const [metric, setMetric] = useState<(typeof METRICS)[number][0]>("pr_auc");

  useEffect(() => {
    fetch(`${API}/data/model_report.json`)
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setData).catch(() => setFailed(true));
  }, []);

  if (failed) return <div className="d-issues error">Laporan belum ada. Jalankan <code>python dataset/buat_report.py</code>, pastikan backend menyala, lalu muat ulang.</div>;
  if (!data) return <p>Memuat laporan…</p>;

  const names = Object.keys(data.models);
  const stat = (m: string, s: Split = split) => data.models[m].splits[s];
  const best = names.reduce((a, b) => (stat(b)[metric] > stat(a)[metric] ? b : a));
  const c0 = stat(names[0]).confusion;
  const rate = (c0.tp + c0.fn) / (c0.tp + c0.fn + c0.fp + c0.tn || 1);
  const series = (key: "roc" | "pr") => names.map((m) => ({ name: MODEL_NAME[m], color: MODEL_COLOR[m], points: stat(m)[key] }));

  const tabs = (
    <div className="d-seg" role="group" aria-label="Bagian laporan">
      <button type="button" className={view === "eval" ? "on" : ""} onClick={() => setView("eval")}>Evaluasi model</button>
      <button type="button" className={view === "tuning" ? "on" : ""} onClick={() => setView("tuning")}>Tuning dan ensemble</button>
    </div>
  );
  if (view === "tuning") return <>{tabs}<br /><TuningReport data={data.tuning} /></>;

  return (
    <>
      {tabs}<br />
      <div className="d-seg" role="group" aria-label="Pilih data">
        {SPLITS.map(([k, label]) => <button type="button" key={k} className={split === k ? "on" : ""} onClick={() => setSplit(k)}>{label}</button>)}
      </div>

      <div className="d-card d-block">
        <h3>Matriks evaluasi, {stat(names[0]).rows.toLocaleString("id-ID")} baris</h3>
        <div className="d-scroll">
          <table>
            <thead><tr><th>Model</th>{METRICS.map(([k, l]) => <th key={k}>{l}</th>)}<th>Batas</th></tr></thead>
            <tbody>
              {names.map((m) => (
                <tr key={m}>
                  <td><i className="d-dot" style={{ background: MODEL_COLOR[m] }} />{MODEL_NAME[m]}</td>
                  {METRICS.map(([k]) => <td key={k} className={stat(m)[k] === Math.max(...names.map((n) => stat(n)[k])) ? "d-best" : ""}>{stat(m)[k].toFixed(3)}</td>)}
                  <td>{data.models[m].threshold.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="d-bento">
        <div className="d-card s6">
          <div className="d-listhead">
            <h3>Perbandingan model</h3>
            <select className="d-mini" aria-label="Metrik" value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)}>{METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
          <VBars rows={names.map((m) => ({ name: MODEL_NAME[m], value: stat(m)[metric], color: MODEL_COLOR[m] }))} />
          <p>Tertinggi: <b>{MODEL_NAME[best]}</b>.</p>
        </div>
        <div className="d-card s6">
          <h3>Train, validation, test ({METRICS.find((m) => m[0] === metric)![1]})</h3>
          {names.map((m) => (
            <div className="d-group" key={m}>
              <span>{MODEL_NAME[m]}</span>
              <HBars max={1} rows={SPLITS.map(([s]) => ({ name: s, value: stat(m, s)[metric], color: s === "train" ? "#93847a" : s === "val" ? "#ffd7a1" : "#ff8a2b", text: stat(m, s)[metric].toFixed(3) }))} />
            </div>
          ))}
          <p>Jarak train dan test yang besar menandakan overfitting.</p>
        </div>
        <div className="d-card s6"><h3>Kurva ROC</h3><LineChart key={`roc-${split}`} series={series("roc")} x="False positive rate" y="True positive rate" base={{ label: "tebakan acak", from: 0, to: 1 }} /></div>
        <div className="d-card s6"><h3>Kurva Precision–Recall</h3><LineChart key={`pr-${split}`} series={series("pr")} x="Recall" y="Precision" base={{ label: `tebakan acak (${(rate * 100).toFixed(0)}% data berapi)`, from: rate, to: rate }} /></div>
        {names.map((m) => {
          const c = stat(m).confusion, total = c.tn + c.fp + c.fn + c.tp || 1;
          return (
            <div className="d-card s3" key={m}>
              <h3><i className="d-dot" style={{ background: MODEL_COLOR[m] }} />{MODEL_NAME[m]}</h3>
              <div className="d-matrix">
                {([["Benar berisiko", c.tp, "95,191,138"], ["Salah alarm", c.fp, "246,196,83"], ["Terlewat", c.fn, "240,108,108"], ["Benar rendah", c.tn, "147,132,122"]] as const).map(([l, v, rgb]) => (
                  <div key={l} style={{ background: `rgba(${rgb},${0.18 + (v / total) * 0.6})` }}><b>{v.toLocaleString("id-ID")}</b><small>{l}</small></div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <ErrorAnalysis key={split} models={Object.fromEntries(names.map((n) => [n, stat(n).errors]))} />
    </>
  );
}
