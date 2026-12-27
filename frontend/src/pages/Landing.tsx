import { useEffect, useState } from "react";
import { API } from "../services/api";

const STORY = [
  ["Every hotspot leaves a trace", "Titik api sejak 2012, cuaca, gambut, dan jalan dirangkai per grid, bulan demi bulan."],
  ["Patterns start to speak", "Empat model mempelajari kondisi 12 bulan terakhir di tiap wilayah untuk mengenali tanda sebelum api muncul."],
  ["Act before the smoke", "Peta dibagi menjadi kotak-kotak wilayah. Tiap kotak diberi status risiko tinggi atau rendah untuk bulan berikutnya, sehingga petugas tahu wilayah mana yang perlu dipatroli lebih dulu."],
];
const COSTS = [
  ["2,6 juta ha", "terbakar pada 2015", "World Bank", "https://openknowledge.worldbank.org/entities/publication/391e19f4-18f7-56c2-8c28-bb89cc9e7d6f"],
  ["US$16,1 M", "kerugian ekonomi 2015 (miliar dolar)", "World Bank", "https://openknowledge.worldbank.org/entities/publication/391e19f4-18f7-56c2-8c28-bb89cc9e7d6f"],
  ["US$5,2 M", "kerugian ekonomi 2019 (miliar dolar)", "World Bank via Mongabay", "https://news.mongabay.com/2019/12/indonesia-fires-cost-nation-5-billion-this-year-world-bank"],
];
const FEATURES = [
  ["map", "Single Testing", "Pilih wilayah di globe, lihat prediksi dan alasannya.", "#/uji"],
  ["table", "Batch Testing", "Unggah daftar kota, lihat sebaran hasilnya.", "#/uji"],
  ["bars", "Akurasi model", "Bandingkan performa empat model.", "#model"],
  ["trend", "Insight karhutla", "Bulan rawan, tahun terparah, dan provinsi teratas.", "#insight"],
];

// Ilustrasi kecil; ganti dengan <img> bila punya foto sendiri
function Art({ type }: { type: string }) {
  return (
    <svg viewBox="0 0 120 90" aria-hidden="true">
      {type === "map" && Array.from({ length: 48 }, (_, i) => (
        <rect key={i} x={10 + (i % 8) * 13} y={8 + Math.floor(i / 8) * 13} width="11" height="11" rx="3" fill={[11, 19, 20, 28, 37].includes(i) ? "#ff7a0f" : "#ffffff1c"} />
      ))}
      {type === "table" && [0, 1, 2, 3].map((i) => (
        <g key={i}><rect x="12" y={12 + i * 18} width="70" height="11" rx="4" fill="#ffffff1c" /><rect x="88" y={12 + i * 18} width="20" height="11" rx="4" fill={i % 2 ? "#4ade80" : "#ff7a0f"} /></g>
      ))}
      {type === "bars" && [58, 70, 46, 52].map((h, i) => <rect key={i} x={16 + i * 24} y={80 - h} width="16" height={h} rx="6" fill={i === 1 ? "#ffc53d" : "#ff7a0f"} />)}
      {type === "trend" && <path d="M8 72 L28 62 L44 68 L62 24 L76 50 L94 14 L112 58" fill="none" stroke="#ff9d14" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const CAPTIONS = ["Api di lahan gambut", "Kabut asap", "Upaya pemadaman", "Lahan yang hangus", "Warga di tengah asap"];

// Foto dibaca dari frontend/public/karhutla/1.jpg sampai 5.jpeg
function Gallery({ year, total }: { year: string; total: string }) {
  const [i, setI] = useState(0);
  const [missing, setMissing] = useState<number[]>([]);
  // Ganti foto otomatis tiap 4 detik; hitungan diulang setiap foto berganti (termasuk saat diklik)
  useEffect(() => {
    const timer = setTimeout(() => setI((n) => (n + 1) % 5), 4000);
    return () => clearTimeout(timer);
  }, [i]);
  return (
    <button type="button" className="gallery reveal" onClick={() => setI((i + 1) % 5)} aria-label="Ganti foto karhutla">
      {missing.includes(i)
        ? <span className="empty">Tambahkan public/karhutla/{i + 1}.jpeg</span>
        : <img key={i} src={`/karhutla/${i + 1}.jpeg`} alt={CAPTIONS[i]} onError={() => setMissing((m) => [...m, i])} />}
      <span className="info">
        <small>Tahun paling membara</small><strong>{year}</strong><small>{total} titik api</small>
        <small>{CAPTIONS[i]} · Foto: CIFOR (CC BY-NC-SA)</small>
        <span className="dots">{CAPTIONS.map((c, n) => <i key={c} className={n === i ? "on" : ""} />)}</span>
      </span>
    </button>
  );
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

type Row = Record<string, any>;
const useData = (file: string) => {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    fetch(`${API}/data/${file}`).then((r) => (r.ok ? r.json() : [])).then(setRows).catch(() => {});
  }, [file]);
  return rows;
};
const RANK = ["#e8361c", "#ff6a0f", "#ff9d14", "#ffc53d", "#ffe29a"];
const heat = (v: number) => (v > 0.7 ? RANK[0] : v > 0.4 ? RANK[1] : v > 0.2 ? RANK[2] : v > 0.08 ? RANK[3] : "#8a6a3f");
const num = (v: number) => v.toLocaleString("id-ID");

export default function Landing() {
  const season = useData("monthly_seasonality.json");
  const provinces = useData("province_summary.json").slice(0, 5);
  const annual = useData("annual_trend.json");
  const years = Object.entries(annual.reduce<Record<string, number>>((t, r) => ({ ...t, [r.year]: (t[r.year] ?? 0) + r.total_fire }), {}));
  const top = (list: number[]) => Math.max(1, ...list);
  const worst = [...years].sort((a, b) => b[1] - a[1])[0];
  const total = season.reduce((t, r) => t + r.total_fire, 0);
  const dry = season.filter((r) => r.month >= 7 && r.month <= 10).reduce((t, r) => t + r.total_fire, 0);

  useEffect(() => {
    const seen = new IntersectionObserver((list) => list.forEach((e) => e.isIntersecting && e.target.classList.add("in")), { threshold: 0.15 });
    document.querySelectorAll(".reveal").forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, [total, provinces.length, years.length]);

  return (
    <main id="top">
      <section className="chapter" data-chapter>
        <div className="hero-copy">
          <h1>See the spark <em>before</em> the blaze.</h1>
          <p>Peta risiko karhutla bulanan untuk Sumatra dan Kalimantan</p>
          <a className="button" href="#/uji">Coba prediksi</a>
        </div>
      </section>

      <section id="tentang">
        <h2 className="reveal">Apa itu Pyro?</h2>
        <p>Pyro membantu mengenali wilayah di Sumatra dan Kalimantan yang berisiko mengalami karhutla pada bulan berikutnya. Prediksinya disusun dari riwayat titik api sejak 2012, cuaca, lahan gambut, dan jaringan jalan.</p>
        <p>Sistem ini merupakan alat bantu, bukan peringatan resmi. Sebagian peringatan bisa keliru dan sebagian kebakaran bisa terlewat.</p>
      </section>

      {STORY.map(([title, text], i) => (
        <section key={title} className={`chapter ${i === 1 ? "right" : ""}`} data-chapter>
          <div className="story"><b>0{i + 1}</b><h2>{title}</h2><p>{text}</p></div>
        </section>
      ))}

      <div className="marquee" aria-hidden="true"><div>{Array(2).fill("Predict early ✦ Protect peatlands ✦ Breathe easier ✦ ").map((t, i) => <span key={i}>{t}</span>)}</div></div>

      <section data-chapter id="urgensi">
        <h2 className="reveal">Why it can't wait</h2>
        <p>Asap tidak berhenti di batas provinsi. Begitu gambut terbakar, pemadaman jauh lebih sulit daripada pencegahan.</p>
        <div className="costs">
          {COSTS.map(([n, label, source, url]) => (
            <div className="reveal" key={label}><strong>{n}</strong><p>{label}</p><a href={url} target="_blank" rel="noreferrer">Sumber: {source}</a></div>
          ))}
        </div>
      </section>

      {total > 0 && (
        <section id="insight">
          <h2 className="reveal">What the data says</h2>
          <div className="bento">
            <div className="glass wide reveal">
              <h3>{Math.round((dry / total) * 100)}% titik api muncul Juli sampai Oktober</h3>
              <div className="columns">
                {season.map((r) => (
                  <div key={r.month}><i className={r.month >= 7 && r.month <= 10 ? "peak" : "calm"} style={{ height: (r.total_fire / top(season.map((x) => x.total_fire))) * 170 + 3 }} /><small>{MONTH[r.month - 1]}</small></div>
                ))}
              </div>
            </div>
            {worst && <Gallery year={worst[0]} total={num(worst[1])} />}
            <div className="glass reveal">
              <h3>Provinsi teratas</h3>
              {provinces.map((p, n) => (
                <div className="rank" key={p.province}><span>{p.province}</span><small>{num(p.total_fire)}</small>
                  <i style={{ width: `${(p.total_fire / top(provinces.map((x) => x.total_fire))) * 100}%`, background: RANK[n] }} /></div>
              ))}
            </div>
            <div className="glass wide reveal">
              <h3>Titik api per tahun</h3>
              <div className="columns">
                {years.map(([y, v]) => <div key={y} title={num(v)}><i style={{ height: (v / top(years.map((x) => x[1]))) * 170 + 3, background: heat(v / top(years.map((x) => x[1]))) }} /><small>{y.slice(2)}</small></div>)}
              </div>
            </div>
          </div>
        </section>
      )}

      <section id="fitur">
        <h2 className="reveal">Explore the system</h2>
        <div className="features">
          {FEATURES.map(([art, title, text, href]) => (
            <a className="glass reveal" href={href} key={title}>
              <Art type={art} />
              <div><h3>{title}</h3><p>{text}</p></div>
            </a>
          ))}
        </div>
      </section>

      <section id="model">
        <h2 className="reveal">Four models, one question</h2>
        <p>PR-AUC pada data 2024–2025. Semakin mendekati 1, semakin baik.</p>
        {[["Gated Recurrent Unit (GRU)", 0.767], ["Transformer", 0.765], ["Random Forest", 0.756], ["Multilayer Perceptron (MLP)", 0.755]].map(([n, v]) => (
          <div className="rank big reveal" key={n}><span>{n}</span><small>{v}</small><i style={{ width: `${Number(v) * 100}%` }} /></div>
        ))}
      </section>
      <footer style={{ borderTop: "1px solid #ffffff1c", padding: "32px 24px", textAlign: "center" }}>
        <strong>Pyro Wildfire Intelligence</strong>
        <p style={{ margin: "8px auto" }}>Peta risiko karhutla bulanan untuk Sumatra dan Kalimantan.</p>
        <nav style={{ display: "flex", gap: 20, justifyContent: "center", flexWrap: "wrap", margin: "16px 0" }}>
          <a href="#tentang">Tentang</a>
          <a href="#insight">Insight</a>
          <a href="#fitur">Fitur</a>
          <a href="#model">Model</a>
          <a href="#/uji">Coba prediksi</a>
        </nav>
        <small>© {new Date().getFullYear()} Pyro Wildfire Intelligence</small>
      </footer>
    </main>
  );
}
