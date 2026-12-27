import { useState } from "react";
import { Donut } from "./charts";
import { FirePatterns } from "./FirePatterns";

type Stage = { title: string; text: string; color: string; facts: [string, string][]; chips: string[] };
const STAGES: Stage[] = [
  { title: "Data asli", color: "#ffdcb0", text: "Titik api VIIRS, cuaca ERA5, lahan dari Global Forest Watch, serta jalan dan batas wilayah dari OpenStreetMap dan GADM disusun per grid per bulan.",
    facts: [["308.952", "baris"], ["26", "kolom"], ["1.839", "grid"]], chips: ["FIRMS", "ERA5", "Gambut", "Sawit", "Hutan tanaman", "Jalan"] },
  { title: "Pembersihan dan filter wilayah", color: "#ffb05c", text: "Hanya Sumatra dan Kalimantan yang dipakai. Data diperiksa dari baris ganda dan nilai kosong.",
    facts: [["291.648", "baris"], ["1.736", "grid"], ["15", "provinsi"]], chips: ["0 baris ganda", "0 nilai kosong"] },
  { title: "Preprocessing", color: "#ff8a2b", text: "Data dibagi menurut waktu agar masa depan tidak bocor ke data latih. Kolom identitas dan kejadian api pada bulan yang sama dikeluarkan dari fitur dasar.",
    facts: [["11", "fitur dasar"], ["2012–2021", "train"], ["2022–2025", "val dan test"]], chips: ["Imputasi median", "StandardScaler dari train saja"] },
  { title: "Feature engineering", color: "#e8761f", text: "Ditambahkan riwayat api, rata-rata bergerak cuaca, dan penanda musim. Targetnya ada atau tidak ada api pada bulan berikutnya.",
    facts: [["24", "fitur"], ["13", "fitur riwayat"], ["t+1", "target"]], chips: ["lag 1 dan 2 bulan", "rata-rata 3 dan 6 bulan", "month_sin, month_cos"] },
  { title: "Pelatihan model", color: "#d9601a", text: "Transformer dan GRU membaca urutan 12 bulan. MLP dan Random Forest membaca fitur pada bulan terakhir.",
    facts: [["187.488", "train"], ["41.664", "validation"], ["41.664", "test"]], chips: ["Transformer", "GRU", "MLP", "Random Forest"] },
  { title: "Evaluasi dan penjelasan", color: "#ffc27a", text: "Model dinilai pada data yang tidak dipakai melatih, lalu tiap prediksi dijelaskan dengan SHAP.",
    facts: [["0,767", "PR-AUC terbaik"], ["4", "model"], ["SHAP", "explainable AI"]], chips: ["Lihat Model Report"] },
];

export function HowItWorks() {
  return (
    <>
      <div className="d-pipe">
        {STAGES.map((s, i) => (
          <div className="d-stageCard" key={s.title} style={{ top: 16 + i * 14, ["--c" as string]: s.color }}>
            <span className="d-ghost" aria-hidden="true">{i + 1}</span>
            <small>Tahap {i + 1} dari {STAGES.length}</small>
            <h2>{s.title}</h2>
            <p>{s.text}</p>
            <div className="d-facts">{s.facts.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>
            <div className="d-chips">{s.chips.map((c) => <span key={c}>{c}</span>)}</div>
          </div>
        ))}
      </div>
      <div className="d-bento">
        <div className="d-card s6">
          <h3>Cara memakai Single Testing</h3>
          <ol className="d-steps"><li>Klik titik di globe atau isi nomor grid.</li><li>Pilih bulan dan model, lalu jalankan uji.</li><li>Baca tingkat risiko, grafik, dan penjelasan SHAP.</li></ol>
        </div>
        <div className="d-card s6">
          <h3>Cara memakai Batch Testing</h3>
          <ol className="d-steps"><li>Unduh contoh, lalu isi <code>month</code> dan lokasi.</li><li>Unggah CSV, maksimal 200 baris.</li><li>Baca ringkasan, penjelasan gabungan, dan penjelasan per lokasi.</li></ol>
        </div>
        <div className="d-card s12"><h3>Batasan</h3><p>Alat bantu, bukan peringatan resmi. Faktor SHAP bukan bukti penyebab, dan skor bukan persentase peluang yang pasti.</p></div>
      </div>
    </>
  );
}

const SOURCES = [
  ["Titik api dan FRP", "NASA FIRMS, VIIRS S-NPP 2012–2025", "https://firms.modaps.eosdis.nasa.gov/"],
  ["Suhu, hujan, angin", "ERA5 bulanan, Copernicus Climate Data Store", "https://cds.climate.copernicus.eu/"],
  ["Lahan gambut", "Global Peatland Database / Global Forest Watch", "https://www.globalforestwatch.org/"],
  ["Sawit dan hutan tanaman", "Global Forest Watch", "https://www.globalforestwatch.org/"],
  ["Jalan dan batas wilayah", "OpenStreetMap dan GADM", "https://www.openstreetmap.org/"],
  ["Dataset gabungan (CC BY 4.0)", "Hugging Face: jq5522/aml_indo_fires", "https://huggingface.co/datasets/jq5522/aml_indo_fires"],
];

const COLUMNS = [
  ["cell_id", "Nomor unik grid"],
  ["year, month, time", "Tahun, bulan, dan tanggal awal bulan"],
  ["province", "Nama provinsi"],
  ["lat_centre, lon_centre", "Koordinat titik tengah grid"],
  ["era5_latitude, era5_longitude", "Titik cuaca ERA5 yang dipakai grid"],
  ["fire_count_nh", "Jumlah titik api dengan keyakinan nominal dan tinggi"],
  ["fire_count_lnh", "Jumlah titik api semua tingkat keyakinan"],
  ["frp_sum_nh, frp_sum_lnh", "Total daya pancar api (FRP, megawatt)"],
  ["fire_any_nh, fire_any_lnh", "1 jika ada titik api, 0 jika tidak"],
  ["t2m", "Suhu udara 2 m (Kelvin)"],
  ["tp", "Rata-rata curah hujan harian (meter per hari)"],
  ["u10, v10", "Angin timur-barat dan utara-selatan (m/s)"],
  ["wind_speed", "Kecepatan angin dari u10 dan v10 (m/s)"],
  ["cell_area_km2", "Luas grid (km²)"],
  ["peat_fraction", "Porsi lahan gambut (0 sampai 1)"],
  ["oil_palm_fraction", "Porsi kebun sawit (0 sampai 1)"],
  ["wood_fibre_fraction", "Porsi hutan tanaman (0 sampai 1)"],
  ["road_length_km", "Panjang jalan dalam grid (km)"],
  ["road_density_km_per_km2", "Panjang jalan dibagi luas grid"],
];

export function DataEda() {
  const [view, setView] = useState<"Ringkasan" | "Pola kebakaran" | "Kamus kolom">("Ringkasan");

  return (
    <>
      <div className="d-seg" role="group" aria-label="Bagian data">
        {(["Ringkasan", "Pola kebakaran", "Kamus kolom"] as const).map((v) => <button type="button" key={v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{v}</button>)}
      </div>

      {view === "Ringkasan" && (
        <>
          <div className="d-strip">
            {[["26", "total kolom"], ["291.648", "baris data"], ["1.736", "grid"], ["15", "provinsi"], ["2012–2025", "168 bulan"]].map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}
          </div>
          <div className="d-bento">
            <div className="d-card s5">
              <h3>Komposisi 26 kolom</h3>
              <Donut center="26" label="kolom" parts={[{ name: "Identitas dan lokasi", value: 9, color: "#ffd7a1" }, { name: "Kebakaran", value: 6, color: "#ff8a2b" }, { name: "Cuaca", value: 5, color: "#b9541a" }, { name: "Lahan dan jalan", value: 6, color: "#93847a" }]} />
            </div>
            <div className="d-card s7">
              <h3>Sumber data</h3>
              <table><tbody>{SOURCES.map(([n, s, url]) => <tr key={n}><td>{n}</td><td><a className="d-link" href={url} target="_blank" rel="noreferrer">{s}</a></td></tr>)}</tbody></table>
            </div>
          </div>
        </>
      )}

      {view === "Pola kebakaran" && <FirePatterns />}

      {view === "Kamus kolom" && (
        <div className="d-card d-block">
          <table>
            <thead><tr><th>Kolom</th><th>Arti</th></tr></thead>
            <tbody>{COLUMNS.map(([c, text]) => <tr key={c}><td><code>{c}</code></td><td>{text}</td></tr>)}</tbody>
          </table>
          <p>Tidak ada nilai kosong atau baris ganda. Satu grid memiliki <code>oil_palm_fraction</code> di atas 1 (1,12).</p>
        </div>
      )}
    </>
  );
}
