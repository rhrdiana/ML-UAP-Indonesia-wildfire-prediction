import type { TestResult } from "../services/api";

const LABEL: Record<string, string> = {
  fire_active_12m: "Jumlah bulan terbakar dalam setahun", fire_active_3m: "Jumlah bulan terbakar dalam 3 bulan",
  fire_any_nh: "Ada tidaknya api pada bulan terakhir", fire_count_log: "Jumlah titik api bulan terakhir", frp_log: "Intensitas api",
  fire_lag1: "Titik api 1 bulan sebelumnya", fire_lag2: "Titik api 2 bulan sebelumnya",
  fire_same_month_last_year: "Api pada bulan yang sama tahun lalu", t2m: "Suhu udara", t2m_mean_3m: "Rata-rata suhu 3 bulan",
  tp: "Curah hujan", tp_mean_3m: "Rata-rata hujan 3 bulan", tp_mean_6m: "Rata-rata hujan 6 bulan",
  u10: "Angin timur-barat", v10: "Angin utara-selatan", wind_speed: "Kecepatan angin",
  month_sin: "Musim (bulan target)", month_cos: "Musim (bulan target)", peat_fraction: "Porsi lahan gambut",
  oil_palm_fraction: "Porsi kebun sawit", wood_fibre_fraction: "Porsi hutan tanaman",
  road_length_km: "Panjang jalan", road_density_km_per_km2: "Kepadatan jalan", cell_area_km2: "Luas grid",
};

/** Gabungkan faktor bernama sama (month_sin + month_cos) lalu urutkan dari yang terkuat. */
function factors(r: TestResult) {
  const sum = new Map<string, number>();
  r.explanation.forEach((e) => { const n = LABEL[e.feature] ?? e.feature; sum.set(n, (sum.get(n) ?? 0) + e.value); });
  const list = [...sum].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const total = list.reduce((t, [, v]) => t + Math.abs(v), 0) || 1;
  return list.map(([label, value]) => ({ label, value, share: Math.round((Math.abs(value) / total) * 100) }));
}

export function Conclusion({ r, model }: { r: TestResult; model: string }) {
  const m = r.models[model];
  const all = Object.values(r.models);
  const risky = all.filter((x) => x.predicted).length;
  const list = factors(r);
  const names = (up: boolean) => list.filter((f) => (f.value > 0) === up).slice(0, 3).map((f) => f.label.toLowerCase()).join(", ");
  const last = r.history[r.history.length - 1];
  const active = r.history.filter((h) => h.fire > 0).length;
  const gap = Math.abs(m.score - m.threshold);

  return (
    <div className="d-card d-cream d-verdict">
      <div className={`d-level ${m.predicted ? "high" : "low"}`}>
        <small>Tingkat risiko</small>
        <strong>{m.predicted ? "TINGGI" : "RENDAH"}</strong>
        <span>{risky} dari {all.length} model menilai berisiko</span>
      </div>
      <div>
        <h3>Risiko karhutla {m.predicted ? "TINGGI" : "RENDAH"} di grid {r.cell_id}, {r.province}, pada {r.month}</h3>
        <p>
          Model {m.name} memberi skor {m.score.toFixed(2)}, {gap < 0.05 ? "sangat dekat dengan" : m.predicted ? "di atas" : "di bawah"} batas {m.threshold.toFixed(2)}.
          {gap < 0.05 && " Karena selisihnya tipis, hasil ini perlu dibaca hati-hati."}
          {risky > 0 && risky < all.length && " Keempat model tidak sepenuhnya sepakat."}
        </p>
        <dl>
          <dt>Riwayat</dt>
          <dd>Ada titik api pada {active} dari {r.history.length} bulan yang dibaca model{last ? `, dengan ${last.fire} titik api pada ${last.month}` : ""}.</dd>
          <dt>Pendorong risiko</dt><dd>{names(true) || "Tidak ada yang menonjol"}.</dd>
          <dt>Penahan risiko</dt><dd>{names(false) || "Tidak ada yang menonjol"}.</dd>
          <dt>Saran</dt>
          <dd>{m.predicted ? "Prioritaskan pemantauan dan patroli di grid ini, terutama pada area gambut dan dekat akses jalan." : "Lanjutkan pemantauan rutin. Status rendah bukan berarti bebas risiko."}</dd>
          <dt>Kenyataan</dt>
          <dd>{r.actual === null ? "Belum ada pembanding (bulan mendatang atau skenario yang diubah)." : `${r.actual ? "Terjadi" : "Tidak terjadi"} kebakaran, sehingga prediksi ${r.actual === m.predicted ? "sesuai" : "meleset"}.`}</dd>
        </dl>
      </div>
    </div>
  );
}

export function Xai({ r, model }: { r: TestResult; model: string }) {
  const list = factors(r);
  const max = Math.max(1e-9, ...list.map((f) => Math.abs(f.value)));
  return (
    <div className="d-card">
      <h3>Explainable AI (SHAP), model {r.models[model].name}</h3>
      {list.map((f) => (
        <div className="d-shap" key={f.label}>
          <span>{f.label}</span>
          <div><i className={f.value > 0 ? "up" : "down"} style={{ width: `${(Math.abs(f.value) / max) * 50}%` }} /></div>
          <span>{f.value > 0 ? "menaikkan" : "menurunkan"} · {f.share}%</span>
        </div>
      ))}
      <p>Batang ke kanan mendorong skor naik, ke kiri menurunkan. Persentase adalah porsi pengaruh di antara faktor yang ditampilkan. SHAP menjelaskan perhitungan model, bukan bukti penyebab kebakaran.</p>
    </div>
  );
}

export function BatchXai({ list, model, total }: { list: TestResult[]; model: string; total: number }) {
  const sum = new Map<string, { abs: number; signed: number }>();
  list.forEach((r) => factors(r).forEach((f) => {
    const s = sum.get(f.label) ?? { abs: 0, signed: 0 };
    sum.set(f.label, { abs: s.abs + Math.abs(f.value), signed: s.signed + f.value });
  }));
  const rows = [...sum].sort((a, b) => b[1].abs - a[1].abs).slice(0, 8);
  const max = rows[0]?.[1].abs || 1;
  return (
    <div className="d-card d-block">
      <h3>Explainable AI gabungan, {list[0]?.models[model].name ?? "model"}: {list.length} dari {total} lokasi berskor tertinggi</h3>
      {list.length < total && <p>Menghitung SHAP…</p>}
      {rows.map(([label, s]) => (
        <div className="d-shap" key={label}>
          <span>{label}</span>
          <div><i className={s.signed > 0 ? "up" : "down"} style={{ width: `${(s.abs / max) * 50}%` }} /></div>
          <span>{s.signed > 0 ? "cenderung menaikkan" : "cenderung menurunkan"}</span>
        </div>
      ))}
      {rows.length > 0 && <p>Faktor yang paling sering berpengaruh besar pada lokasi-lokasi ini. Panjang batang adalah besar pengaruhnya, arahnya menunjukkan kecenderungan rata-rata.</p>}
    </div>
  );
}
