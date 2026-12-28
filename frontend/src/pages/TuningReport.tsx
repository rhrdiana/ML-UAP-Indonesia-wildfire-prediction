import { useState } from "react";
import { HBars } from "./charts";

type Result = { model: string; val_pr_auc: number; test_pr_auc: number; roc_auc: number; accuracy: number; precision: number; recall: number; f1: number; threshold: number };
type Trial = { hidden: number; layers: number; dropout: number; lr: number; weight_decay: number; batch: number; val_pr_auc: number };
export type Tuning = { results: Result[]; trials?: Trial[] };

const METRICS = [["val_pr_auc", "Val PR-AUC"], ["test_pr_auc", "Test PR-AUC"], ["roc_auc", "ROC-AUC"], ["accuracy", "Accuracy"], ["precision", "Precision"], ["recall", "Recall"], ["f1", "F1"]] as const;
type Key = (typeof METRICS)[number][0];
const isNew = (m: string) => m === "GRU tuned" || m.startsWith("Ensemble");
const color = (m: string) => (m.startsWith("Ensemble") ? "#ff8a2b" : m === "GRU tuned" ? "#ffd7a1" : "#93847a");
const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(4)}`;

export function TuningReport({ data }: { data?: Tuning }) {
  const [metric, setMetric] = useState<Key>("test_pr_auc");
  if (!data?.results.length) return <div className="d-issues warn">Jalankan notebook <code>14_tuning_ensemble</code> sampai selesai, lalu <code>python dataset/buat_report.py</code>.</div>;

  // Pemenang dipilih dari validation, test hanya untuk melaporkan
  const rows = [...data.results].sort((a, b) => b.val_pr_auc - a.val_pr_auc);
  const best = rows[0];
  const old = rows.filter((r) => !isNew(r.model))[0];
  const gru = rows.find((r) => r.model === "GRU");
  const tuned = rows.find((r) => r.model === "GRU tuned");
  const trials = [...(data.trials ?? [])].sort((a, b) => b.val_pr_auc - a.val_pr_auc);

  return (
    <>
      <div className="d-bento">
        <div className="d-card d-warm s4"><h3>Terbaik menurut validation</h3><span className="d-big">{best.test_pr_auc.toFixed(3)}</span><p>{best.model}, PR-AUC test</p></div>
        {old && <div className="d-card s4"><h3>Dibanding model lama terbaik</h3><span className="d-big">{signed(best.test_pr_auc - old.test_pr_auc)}</span><p>PR-AUC test terhadap {old.model}</p></div>}
        {gru && tuned && <div className="d-card s4"><h3>Efek tuning GRU</h3><span className="d-big">{signed(tuned.test_pr_auc - gru.test_pr_auc)}</span><p>PR-AUC test, GRU tuned terhadap GRU awal</p></div>}

        <div className="d-card s12">
          <div className="d-listhead">
            <h3>Sebelum dan sesudah tuning dan ensemble</h3>
            <select className="d-mini" aria-label="Metrik" value={metric} onChange={(e) => setMetric(e.target.value as Key)}>{METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
          <HBars max={1} rows={rows.map((r) => ({ name: r.model, value: r[metric], color: color(r.model), text: r[metric].toFixed(3) }))} />
          <p>Jingga: ensemble. Krem: GRU hasil tuning. Abu: model awal.</p>
        </div>

        <div className="d-card s12">
          <h3>Matriks evaluasi pada data test</h3>
          <div className="d-scroll">
            <table>
              <thead><tr><th>Model</th>{METRICS.map(([k, l]) => <th key={k}>{l}</th>)}<th>Batas</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.model}>
                    <td>{r.model}</td>
                    {METRICS.map(([k]) => <td key={k} className={r[k] === Math.max(...rows.map((x) => x[k])) ? "d-best" : ""}>{r[k].toFixed(3)}</td>)}
                    <td>{r.threshold.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Batas tiap model dipilih dari F1 tertinggi pada data validation.</p>
        </div>

        {trials.length > 0 && (
          <div className="d-card s12">
            <h3>Percobaan hyperparameter GRU (random search, {trials.length} kali)</h3>
            <div className="d-scroll">
              <table>
                <thead><tr>{["Hidden", "Layer", "Dropout", "Learning rate", "Weight decay", "Batch", "Val PR-AUC"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {trials.map((t, i) => (
                    <tr key={i}>
                      <td>{t.hidden}</td><td>{t.layers}</td><td>{t.dropout}</td><td>{t.lr}</td><td>{t.weight_decay}</td><td>{t.batch}</td>
                      <td className={i === 0 ? "d-best" : ""}>{t.val_pr_auc.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
