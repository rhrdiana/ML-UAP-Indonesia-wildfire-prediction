# Pyro Wildfire Intelligence

**See the spark before the blaze.**

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-2.16-EE4C2C?logo=pytorch&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-1.10-F7931E?logo=scikitlearn&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)
![Dataset](https://img.shields.io/badge/Dataset-CC%20BY%204.0-lightgrey)

Sistem prediksi risiko kebakaran hutan dan lahan (karhutla) bulanan untuk **Sumatra dan Kalimantan**. Setiap grid 0,25° (±28 × 28 km) diprediksi apakah akan memiliki titik api pada **bulan berikutnya**.

Empat model dibandingkan: **Transformer, GRU, MLP, dan Random Forest**, ditambah eksperimen **hyperparameter tuning** dan **ensemble**. Penjelasan prediksi memakai **SHAP**.

![Landing page Pyro Wildfire Intelligence](docs/images/landing.jpg)

---

## Daftar Isi

- [Batasan Penggunaan](#batasan-penggunaan)
- [Fitur](#fitur)
- [Hasil Evaluasi](#hasil-evaluasi)
- [Hyperparameter Tuning dan Ensemble](#hyperparameter-tuning-dan-ensemble)
- [Dataset](#dataset)
- [Metode](#metode)
- [Error Analysis](#error-analysis)
- [Struktur Proyek](#struktur-proyek)
- [Instalasi dan Menjalankan](#instalasi-dan-menjalankan)
- [API](#api)
- [Format CSV Batch Testing](#format-csv-batch-testing)
- [Menampilkan Online](#menampilkan-online)
- [Referensi](#referensi)
- [Kredit](#kredit)

---

## Batasan Penggunaan

> ⚠️ Sistem ini adalah **alat bantu**, bukan peringatan resmi. Sebagian peringatan bisa keliru dan sebagian kebakaran bisa terlewat.

---

## Fitur

| Halaman | Fungsi |
|---|---|
| **Landing page** | Pengenalan proyek dan ringkasan insight karhutla |
| **Single Testing** | Pilih grid di globe, lihat skor 4 model, tingkat risiko, dan penjelasan SHAP. Suhu, hujan, dan titik api bisa diubah untuk simulasi skenario |
| **Batch Testing** | Unggah CSV, lihat sebaran hasil, SHAP gabungan, penjelasan per lokasi, dan unduh hasil |
| **How It Works** | Tahapan machine learning dari data asli sampai evaluasi |
| **Data Insights** | Sumber data, kamus kolom, dan pola kebakaran |
| **Model Report** | Metrik train/validation/test, kurva ROC dan Precision–Recall, confusion matrix, analisis kesalahan, serta hasil tuning dan ensemble |

---

## Hasil Evaluasi

Metrik utama adalah **PR-AUC**, karena kelas "ada api" lebih sedikit daripada "tidak ada api".

![Hasil Evaluasi Transformer](docs/images/evaluasi-transformer.jpg)

| Model | Train (s.d. 2021) | Validation (2022–2023) | Test (2024–2025) |
|---|---|---|---|
| GRU | 0,836 | 0,777 | **0,767** |
| Transformer | 0,843 | 0,777 | 0,765 |
| MLP | 0,824 | 0,770 | 0,755 |
| Random Forest | 0,837 | 0,765 | 0,755 |

Performa keempat model pada data test sangat berdekatan. GRU sedikit lebih tinggi.

Accuracy, Precision, Recall, F1, ROC-AUC, dan confusion matrix dapat dilihat di halaman **Model Report** setelah menjalankan `python dataset/buat_report.py`.

---

## Hyperparameter Tuning dan Ensemble

Eksperimen ini didokumentasikan dalam `notebooks/14_tuning_ensemble.ipynb`. **Seluruh keputusan pemodelan ditetapkan berdasarkan data validasi**, sedangkan data uji hanya digunakan untuk melaporkan hasil akhir.

**Hyperparameter tuning GRU** (random search, 8 percobaan, seed 42, early stopping)

| Hyperparameter | Nilai yang dicoba |
|---|---|
| Hidden size | 32, 64, 128 |
| Jumlah layer | 1, 2 |
| Dropout | 0,1 / 0,2 / 0,3 |
| Learning rate | 0,0003 / 0,001 / 0,003 |
| Weight decay | 0,00001 / 0,0001 / 0,001 |
| Batch size | 512, 1024 |

**Ensemble** (rata-rata skor, tanpa training ulang)

| Nama | Anggota |
|---|---|
| Ensemble deep learning | Transformer, GRU tuned, MLP |
| Ensemble semua | Transformer, GRU tuned, MLP, Random Forest |

**Hasil** (diurutkan menurut validation; batas keputusan dipilih dari F1 terbaik pada validation)

| Model | Val PR-AUC | Test PR-AUC | ROC-AUC | Accuracy | Precision | Recall | F1 | Batas |
|---|---|---|---|---|---|---|---|---|
| Ensemble deep learning | **0,7801** | 0,7694 | 0,8813 | 0,7935 | 0,6133 | 0,7795 | 0,6865 | 0,48 |
| Ensemble semua | 0,7793 | 0,7692 | 0,8815 | 0,7960 | 0,6187 | 0,7727 | 0,6872 | 0,48 |
| GRU tuned | 0,7793 | 0,7695 | 0,8809 | 0,7918 | 0,6101 | 0,7822 | 0,6855 | 0,48 |
| Transformer | 0,7769 | 0,7647 | 0,8793 | 0,7922 | 0,6121 | 0,7744 | 0,6837 | 0,49 |
| GRU | 0,7766 | 0,7671 | 0,8800 | 0,7953 | 0,6179 | 0,7707 | 0,6859 | 0,48 |
| MLP | 0,7704 | 0,7553 | 0,8726 | 0,7829 | 0,5964 | 0,7780 | 0,6752 | 0,46 |
| Random Forest | 0,7653 | 0,7555 | 0,8739 | 0,7728 | 0,5773 | 0,8084 | 0,6736 | 0,43 |

**Kesimpulan:** peningkatannya sangat kecil. Dibanding GRU awal, PR-AUC test GRU tuned dan ensemble deep learning naik sekitar 0,002, sedangkan accuracy sedikit turun. Karena itu halaman Single dan Batch Testing tetap memakai empat model dasar.

---

## Dataset

Sumber: [jq5522/aml_indo_fires](https://huggingface.co/datasets/jq5522/aml_indo_fires) (CC BY 4.0).

| Data | Sumber |
|---|---|
| Titik api dan FRP | NASA FIRMS, VIIRS S-NPP |
| Suhu, hujan, angin | ERA5 bulanan, Copernicus Climate Data Store |
| Lahan gambut | Global Peatland Database / Global Forest Watch |
| Konsesi sawit dan hutan tanaman | Global Forest Watch |
| Jalan dan batas wilayah | OpenStreetMap dan GADM |

| Keterangan | Jumlah |
|---|---|
| Data asli | 308.952 baris, 1.839 grid, 26 kolom |
| Setelah filter Sumatra dan Kalimantan | 291.648 baris, 1.736 grid, 15 provinsi |
| Periode | Januari 2012 – Desember 2025 (168 bulan) |

Satu baris mewakili **satu grid dalam satu bulan**.

![Peta kepadatan api](docs/images/peta-kepadatan-api.png)

---

## Metode

```mermaid
flowchart LR
    A[Data asli] --> B[Filter wilayah] --> C[Preprocessing] --> D[Feature engineering]
    D --> E[Training 4 model] --> T[Tuning dan ensemble] --> F[Evaluasi] --> G[SHAP dan Dashboard]
```

**1. Preprocessing**
- Data dibagi berdasarkan waktu untuk mencegah kebocoran data.
- Imputasi median dan `StandardScaler` hanya di-*fit* pada data train.

**2. Feature engineering (24 fitur)**
- 11 fitur dasar: cuaca, luas grid, gambut, sawit, hutan tanaman, dan jalan.
- 13 fitur riwayat: titik api dan FRP, lag 1 dan 2 bulan, bulan yang sama tahun lalu, jumlah bulan aktif, rata-rata bergerak hujan dan suhu, serta penanda musim.
- Target: ada atau tidaknya titik api pada bulan t+1.

| Split | Tahun target | Baris |
|---|---|---|
| Train | s.d. 2021 | 187.488 |
| Validation | 2022–2023 | 41.664 |
| Test | 2024–2025 | 41.664 |

**3. Model**

| Model | Arsitektur | Input |
|---|---|---|
| Transformer | 2 encoder layer, 4 head, dimensi 64 | 12 bulan terakhir |
| GRU (*Gated Recurrent Unit*) | 2 layer, hidden 64 | 12 bulan terakhir |
| MLP (*Multilayer Perceptron*) | 24 → 128 → 64 → 1 | Bulan terakhir |
| Random Forest | Ensemble decision tree | Bulan terakhir |

**4. Explainable AI**
SHAP `TreeExplainer` untuk Random Forest dan `GradientExplainer` untuk model neural network.

![Hasil SHAP](docs/images/shap.png)
---

## Error Analysis

Dihitung pada data test (2024–2025): 41.664 sampel, dengan 12.083 di antaranya (29%) memiliki titik api.

| Model | Terdeteksi (TP) | Alarm palsu (FP) | Terlewat (FN) | Aman benar (TN) |
|---|---:|---:|---:|---:|
| Transformer | 9.357 | 5.930 | 2.726 | 23.651 |
| GRU | 9.312 | 5.758 | 2.771 | 23.823 |
| MLP | 9.401 | 6.362 | 2.682 | 23.219 |
| Random Forest | 9.768 | 7.152 | 2.315 | 22.429 |

**Temuan utama**

- Pada semua model, alarm palsu lebih banyak daripada kejadian yang terlewat. Model cenderung lebih sering memperingatkan.
- GRU menghasilkan alarm palsu paling sedikit di antara empat model dasar.
- Random Forest paling sedikit melewatkan kebakaran, tetapi alarm palsunya paling banyak.
- Pada Transformer, sekitar 20% kondisi aman diberi peringatan dan 23% kejadian kebakaran terlewat.

**Contoh alarm palsu**

Grid 4522 (Kalimantan Tengah), target Agustus 2025: Transformer (0,75), GRU (0,53), dan Random Forest (0,45) menyatakan berisiko, MLP (0,34) menyatakan rendah, dan kenyataannya tidak ada titik api. Menurut SHAP pada Transformer, skor terutama dinaikkan oleh faktor musim dan curah hujan, walaupun riwayat api grid tersebut sedikit.

**Implikasi penggunaan**

Peringatan dipakai sebagai bahan penentuan prioritas dan perlu dikonfirmasi dengan pemantauan lapangan. Jika kejadian terlewat dianggap lebih merugikan, batas keputusan dapat diturunkan, dengan konsekuensi alarm palsu bertambah.

![Evaluasi Transformer](docs/images/evaluasi-transformer.png)

## Struktur Proyek

```
PYRO-WILDFIRE-INTELLIGENCE/
├── backend/
│   ├── app/
│   │   ├── main.py                  # Endpoint FastAPI dan CORS
│   │   └── services/
│   │       └── predictor.py         # Muat model, fitur, prediksi, SHAP
│   ├── cek_konsistensi.py           # Cek konsistensi backend
│   └── requirements.txt
├── frontend/
│   ├── public/                      # Aset statis
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx
│   │   │   ├── ResultGlobe.tsx      # Globe hasil prediksi
│   │   │   └── Scene.tsx
│   │   ├── pages/
│   │   │   ├── Landing.tsx          # Halaman depan
│   │   │   ├── Testing.tsx          # Single dan Batch Testing
│   │   │   ├── DashPages.tsx        # How It Works dan Data Insights
│   │   │   ├── FirePatterns.tsx     # Pola kebakaran
│   │   │   ├── ModelReport.tsx      # Laporan evaluasi
│   │   │   ├── TuningReport.tsx     # Hasil tuning dan ensemble
│   │   │   ├── ErrorAnalysis.tsx    # Analisis kesalahan
│   │   │   ├── Explain.tsx          # Kesimpulan dan SHAP
│   │   │   ├── charts.tsx           # Komponen grafik
│   │   │   ├── validate.ts          # Validasi input dan CSV
│   │   │   └── dash.css             # Gaya dashboard
│   │   ├── services/
│   │   │   └── api.ts               # Alamat API dan pemanggilan
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── .env.production              # VITE_API_URL untuk build
│   ├── .oxlintrc.json
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── ml/
│   └── artifacts/
│       ├── transformer/
│       ├── gru/
│       ├── mlp/
│       ├── random_forest/
│       ├── preprocessing/           # Scaler dan objek preprocessing
│       ├── tuning/                  # gru_tuned.pt, gru_trials.csv, results.csv
│       └── best_model.json
├── notebooks/
│   ├── 01_data_understanding.ipynb
│   ├── 02_exploratory_data_analysis.ipynb
│   ├── 03_geospatial_analysis.ipynb
│   ├── 04_data_preprocessing.ipynb
│   ├── 05_feature_engineering.ipynb
│   ├── 06_sequence_generation.ipynb
│   ├── 07_mlp_experiment.ipynb
│   ├── 08_gru_experiment.ipynb
│   ├── 09_random_forest_experiment.ipynb
│   ├── 10_transformer_experiment.ipynb
│   ├── 11_model_comparison.ipynb
│   ├── 12_model_evaluation.ipynb
│   ├── 13_explainable_ai.ipynb
│   └── 14_tuning_ensemble.ipynb
├── dataset/
│   ├── raw/                         # Data asli
│   ├── processed/
│   │   ├── features/                # Data hasil feature engineering
│   │   ├── sequences/               # Data urutan 12 bulan
│   │   └── frontend/                # Data untuk dashboard
│   └── buat_report.py               # Membuat model_report.json
├── docs/images/                     # Gambar untuk README
├── .env.example
├── docker-compose.yml
├── requirements.txt
└── README.md
```

---

## Instalasi dan Menjalankan

**Prasyarat:** Python 3.10+, Node.js 20.19+ atau 22.12+, dan folder `ml/artifacts` serta `dataset/processed` yang sudah terisi (dihasilkan dari notebook).

Perintah berikut untuk **Windows PowerShell**.

### 1. Clone dan siapkan Python

```powershell
git clone <URL-REPOSITORY>
cd PYRO-WILDFIRE-INTELLIGENCE
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. Buat data Model Report

```powershell
python dataset/buat_report.py
```

### 3. Jalankan backend

```powershell
cd backend
uvicorn app.main:app --reload --port 8000
```

### 4. Jalankan frontend (terminal baru)

```powershell
cd frontend
npm install
npm run dev
```

| Alamat | Isi |
|---|---|
| http://localhost:5173 | Landing page |
| http://localhost:5173/#/uji | Dashboard |
| http://localhost:8000/docs | Dokumentasi API |

---

## API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/models` | Metrik tiap model |
| GET | `/predictions/{YYYY-MM}` | Prediksi data test per bulan |
| POST | `/predict` | Prediksi satu grid beserta penjelasan |
| POST | `/predict/batch` | Prediksi 1–200 baris |
| GET | `/data/{file}` | Data ringkasan untuk dashboard |

Contoh body `POST /predict`:

```json
{
  "cell_id": "1707",
  "month": "2025-08",
  "temp_delta": 0,
  "rain_pct": 100,
  "fire_count": null,
  "explain_model": "gru"
}
```

---

## Format CSV Batch Testing

| Kolom | Wajib | Keterangan |
|---|---|---|
| `month` | Ya | Format `YYYY-MM` |
| `city` / `cell_id` / `lat`,`lon` | Salah satu | Lokasi |
| `temp_delta` | Tidak | -3 sampai 3 °C |
| `rain_pct` | Tidak | 0 sampai 300% |
| `fire_count` | Tidak | 0 sampai 5000 |

```csv
city,month,temp_delta,rain_pct
pekanbaru,2025-09,0,100
palangka raya,2025-09,1,50
```

---

## Live Demo Link
[simple-horn-villa-platform.trycloudflare.com](https://buildings-work-demonstration-locks.trycloudflare.com)
---

## Referensi

1. Schroeder, W., Oliva, P., Giglio, L., & Csiszar, I. A. (2014). The New VIIRS 375 m active fire detection data product: Algorithm description and initial assessment. *Remote Sensing of Environment, 143*, 85–96. https://doi.org/10.1016/j.rse.2013.12.008
2. Hersbach, H., Bell, B., Berrisford, P., et al. (2020). The ERA5 global reanalysis. *Quarterly Journal of the Royal Meteorological Society, 146*(730), 1999–2049. https://doi.org/10.1002/qj.3803
3. Field, R. D., van der Werf, G. R., Fanin, T., et al. (2016). Indonesian fire activity and smoke pollution in 2015 show persistent nonlinear sensitivity to El Niño-induced drought. *Proceedings of the National Academy of Sciences, 113*(33), 9204–9209. https://doi.org/10.1073/pnas.1524888113
4. Lundberg, S. M., & Lee, S.-I. (2017). A unified approach to interpreting model predictions. *Advances in Neural Information Processing Systems, 30*. https://arxiv.org/abs/1705.07874
5. Vaswani, A., Shazeer, N., Parmar, N., et al. (2017). Attention is all you need. *Advances in Neural Information Processing Systems, 30*. https://arxiv.org/abs/1706.03762

---

## Kredit

- **Pengembang:** Herdiana Dwi Maharani
- **Institusi:** Universitas Muhammadiyah Malang
- **Data:** NASA FIRMS, Copernicus ERA5, Global Forest Watch, OpenStreetMap, GADM, dan dataset [jq5522/aml_indo_fires](https://huggingface.co/datasets/jq5522/aml_indo_fires)
