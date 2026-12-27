# Pyro Wildfire Intelligence: Prediksi Risiko Karhutla Bulanan di Sumatra dan Kalimantan

Ujian Akhir Praktikum (UAP) Machine Learning 2026 · Laboratorium Informatika, Universitas Muhammadiyah Malang

**Herdiana Dwi Maharani** · <NIM> · <Kelas>

> **Live demo:** [simple-horn-villa-platform.trycloudflare.com](https://simple-horn-villa-platform.trycloudflare.com). 

<p align="center"><img src="docs/images/dashboard.png" alt="Dashboard Single Testing" width="100%"><br><sub>Dashboard Single Testing: skor empat model dan posisi grid pada globe 3D.</sub></p>

---

## Daftar Isi

1. [Ringkasan](#1-ringkasan)
2. [Alur Kerja](#2-alur-kerja)
3. [Dataset](#3-dataset)
4. [Preprocessing dan Fitur](#4-preprocessing-dan-fitur)
5. [Model](#5-model)
6. [Hasil Evaluasi](#6-hasil-evaluasi)
7. [Analisis](#7-analisis)
8. [Aplikasi Web](#8-aplikasi-web)
9. [Instalasi](#9-instalasi)
10. [Reproduksi Training](#10-reproduksi-training)
11. [Struktur Proyek](#11-struktur-proyek)
12. [Referensi](#12-referensi)

---

## 1. Ringkasan

Proyek ini memprediksi apakah sebuah grid berukuran 0,25° (sekitar 28 × 28 km) akan memiliki titik api pada **bulan berikutnya**, berdasarkan riwayat 12 bulan terakhir, cuaca, dan kondisi lahan. Hasilnya dapat dipakai sebagai bahan penentuan prioritas patroli dan pencegahan.

Tiga model deep learning (**Transformer, GRU, MLP**) dibandingkan dengan **Random Forest** dan baseline sederhana. Seluruhnya disajikan melalui aplikasi web (FastAPI dan React) dengan penjelasan SHAP.

**Sorotan**

- 291.648 baris data dari 1.736 grid, Januari 2012 sampai Desember 2025.
- Pembagian data berdasarkan waktu, sehingga model diuji pada periode yang tidak dipakai untuk melatihnya.
- PR-AUC test terbaik 0,767 (GRU), dengan proporsi kelas positif sekitar 29%.
- Backend memakai model tersimpan tanpa training ulang.

> Sistem ini merupakan alat bantu, bukan peringatan resmi.

## 2. Alur Kerja

```mermaid
flowchart TD
    A["Dataset mentah<br/>308.952 baris, 1.839 grid"] --> B["Filter Sumatra dan Kalimantan<br/>291.648 baris, 1.736 grid"]
    B --> C["EDA dan analisis geospasial<br/>notebook 01-03"]
    C --> D["Preprocessing<br/>notebook 04"]
    D --> E["Feature engineering<br/>24 fitur, notebook 05"]
    E --> F["Data tabular<br/>bulan terakhir"]
    E --> G["Sequence 12 bulan<br/>notebook 06"]
    F --> H["MLP dan Random Forest<br/>notebook 07, 09"]
    G --> I["GRU dan Transformer<br/>notebook 08, 10"]
    H --> J["Perbandingan dan evaluasi<br/>notebook 11-12"]
    I --> J
    J --> K["Explainable AI: SHAP<br/>notebook 13"]
    K --> L["Model tersimpan<br/>ml/artifacts"]
    L --> M["Backend FastAPI"] --> N["Dashboard React"]
```

## 3. Dataset

| | |
|---|---|
| Sumber | [jq5522/aml_indo_fires](https://huggingface.co/datasets/jq5522/aml_indo_fires) (Hugging Face, CC BY 4.0) |
| Ukuran asli | 308.952 baris, 1.839 grid, 26 kolom |
| Ukuran dipakai | 291.648 baris, 1.736 grid, 15 provinsi |
| Periode | Januari 2012 sampai Desember 2025 (168 bulan) |
| Satuan data | Satu grid dalam satu bulan |

| Kelompok data | Sumber asal |
|---|---|
| Titik api dan FRP | NASA FIRMS, VIIRS S-NPP |
| Suhu, curah hujan, angin | ERA5 bulanan, Copernicus Climate Data Store |
| Lahan gambut | Global Peatland Database / Global Forest Watch |
| Konsesi sawit dan hutan tanaman | Global Forest Watch |
| Jalan dan batas wilayah | OpenStreetMap dan GADM |

<p align="center"><img src="docs/images/peta-kepadatan-api.png" alt="Peta kepadatan titik api" width="90%"><br><sub>Kepadatan titik api per grid selama 2012-2025 (skala logaritmik).</sub></p>

<p align="center"><img src="docs/images/insight.png" alt="Pola musiman dan tahunan" width="100%"><br><sub>Sekitar 76% titik api muncul pada Juli sampai Oktober. Tahun tertinggi adalah 2015.</sub></p>

<p align="center"><img src="docs/images/korelasi.png" alt="Heatmap korelasi" width="90%"><br><sub>Korelasi antarvariabel. Curah hujan berkorelasi negatif dengan kejadian api.</sub></p>

## 4. Preprocessing dan Fitur

| Tahap | Baris |
|---|---:|
| Data mentah | 308.952 |
| Filter wilayah Sumatra dan Kalimantan | 291.648 |
| Setelah fitur riwayat (11 bulan pertama tiap grid tidak lengkap) | 272.552 |
| Berlabel (bulan terakhir belum memiliki target) | 270.816 |

| Split | Periode target | Baris | Fungsi |
|---|---|---:|---|
| Train | sampai 2021 | 187.488 | Melatih model |
| Validation | 2022-2023 | 41.664 | Early stopping, threshold, pemilihan model |
| Test | 2024-2025 | 41.664 | Evaluasi akhir |

- Imputasi median dan `StandardScaler` hanya dipelajari dari data train.
- **11 fitur dasar:** cuaca, luas grid, gambut, sawit, hutan tanaman, dan jalan.
- **13 fitur riwayat:** titik api dan FRP, lag 1 dan 2 bulan, bulan yang sama tahun lalu, jumlah bulan aktif, rata-rata bergerak hujan dan suhu, serta penanda musim.

## 5. Model

| Model | Arsitektur | Input | Threshold |
|---|---|---|---:|
| MLP | 24 → 128 → 64 → 1, ReLU, dropout 0,3 dan 0,2 | Bulan terakhir | 0,46 |
| GRU | 2 layer, hidden 64, dropout 0,2 | Sequence 12 bulan | 0,48 |
| Transformer | 2 encoder layer, 4 head, dimensi 64 | Sequence 12 bulan | 0,49 |
| Random Forest | 200 pohon, minimal 50 sampel per daun | Bulan terakhir | 0,43 |

**Pengaturan training neural network:** AdamW (learning rate 0,001, weight decay 0,0001), batch 1024, `BCEWithLogitsLoss` dengan bobot kelas, dan early stopping berdasarkan PR-AUC validation (patience 7 untuk MLP, 5 untuk GRU dan Transformer). Threshold tiap model dipilih dari F1 tertinggi pada data validation.

**Alasan pemilihan:** MLP mewakili pendekatan tabular, sedangkan GRU dan Transformer membaca urutan waktu. Random Forest menjadi pembanding non-neural.

## 6. Hasil Evaluasi

Metrik utama adalah **PR-AUC** karena kelas "ada titik api" lebih sedikit.

| Model | PR-AUC Train | PR-AUC Val | PR-AUC Test | ROC-AUC | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| **GRU** | 0,836 | 0,777 | **0,767** | **0,880** | **0,618** | 0,771 | **0,686** |
| Transformer | 0,843 | 0,777 | 0,765 | 0,879 | 0,612 | 0,774 | 0,684 |
| MLP | 0,824 | 0,770 | 0,755 | 0,873 | 0,596 | 0,778 | 0,675 |
| Random Forest | 0,837 | 0,765 | 0,755 | 0,874 | 0,577 | **0,808** | 0,674 |
| Persistence (baseline) | - | - | - | - | 0,600 | 0,611 | 0,606 |

<p align="center"><img src="docs/images/perbandingan-model.png" alt="Perbandingan PR-AUC" width="85%"><br><sub>PR-AUC pada data train, validation, dan test.</sub></p>

<p align="center"><img src="docs/images/evaluasi-transformer.png" alt="Evaluasi Transformer" width="90%"><br><sub>Transformer pada data test: confusion matrix, Precision-Recall, ROC, dan kalibrasi.</sub></p>

## 7. Analisis

- **Dibanding baseline:** keempat model menaikkan F1 dari 0,606 menjadi 0,674-0,686, terutama karena lebih banyak kejadian terdeteksi.
- **Antarmodel:** GRU dan Transformer praktis setara. Selisihnya terlalu kecil untuk menyatakan salah satu lebih unggul.
- **Jenis kesalahan:** pada Transformer terdapat 9.357 kejadian terdeteksi, 2.726 terlewat, dan 5.930 alarm palsu.
- **Generalisasi:** PR-AUC train lebih tinggi 0,05-0,08 dibanding test, sehingga ada sedikit overfitting atau perbedaan pola antarperiode.
- **Skor:** nilai keluaran model cenderung lebih tinggi daripada frekuensi kejadian, sehingga tidak dibaca sebagai persentase peluang.

### Explainable AI

SHAP `TreeExplainer` digunakan untuk Random Forest dan `GradientExplainer` untuk neural network. SHAP menjelaskan perhitungan model, bukan penyebab kebakaran.

<p align="center"><img src="docs/images/shap.png" alt="SHAP satu grid" width="90%"><br><sub>Faktor SHAP untuk satu grid: oranye menaikkan skor, biru menurunkan.</sub></p>

## 8. Aplikasi Web

| Halaman | Fungsi |
|---|---|
| Home | Pengenalan proyek dan insight karhutla |
| Data Insights | Sumber data, kamus kolom, dan pola kebakaran |
| Model Report | Metrik tiap split, kurva, confusion matrix, dan analisis kesalahan |
| How It Works | Tahapan dari data asli sampai evaluasi |
| Single Testing | Prediksi satu grid, simulasi skenario, dan penjelasan SHAP |
| Batch Testing | Prediksi dari CSV, sebaran di globe, dan unduh hasil |

### API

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

### Format CSV Batch Testing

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

## 9. Instalasi

Prasyarat: Python 3.10+, Node.js 20+, serta folder `ml/artifacts` dan `dataset/processed` yang sudah terisi. Perintah untuk Windows PowerShell.

```powershell
git clone <URL-REPOSITORY>
cd PYRO-WILDFIRE-INTELLIGENCE
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
python dataset/buat_report.py
```

Terminal pertama (backend):

```powershell
cd backend
uvicorn app.main:app --reload --port 8000
```

Terminal kedua (frontend):

```powershell
cd frontend
npm install
npm run dev
```

Buka `http://localhost:5173`. Dokumentasi API tersedia di `http://localhost:8000/docs`.

## 10. Reproduksi Training

Pasang kebutuhan notebook dengan `pip install jupyter matplotlib`, lalu jalankan notebook di folder `notebooks/` secara berurutan dari **01** sampai **13**. Seed yang dipakai adalah 42. Hasil training ulang dapat sedikit berbeda antarperangkat.

## 11. Struktur Proyek

```
PYRO-WILDFIRE-INTELLIGENCE/
├── backend/app/
│   ├── main.py               # Endpoint FastAPI
│   └── services/predictor.py # Muat model, prediksi, SHAP
├── frontend/src/
│   ├── components/           # Navbar, globe, scene
│   ├── pages/                # Landing dan dashboard
│   └── services/             # Pemanggilan API
├── ml/artifacts/             # Model tersimpan dan metrik
├── dataset/
│   ├── raw/
│   ├── processed/
│   └── buat_report.py        # Membuat data Model Report
└── notebooks/                # 01–13: EDA sampai explainable AI
```

## 12. Referensi

1. Dataset [jq5522/aml_indo_fires](https://huggingface.co/datasets/jq5522/aml_indo_fires), Hugging Face.
2. Breiman, L. (2001). Random Forests. *Machine Learning*, 45, 5-32.
3. Cho, K. et al. (2014). Learning Phrase Representations using RNN Encoder-Decoder for Statistical Machine Translation. *EMNLP*.
4. Vaswani, A. et al. (2017). Attention Is All You Need. *NeurIPS*.
5. Lundberg, S. M., & Lee, S.-I. (2017). A Unified Approach to Interpreting Model Predictions. *NeurIPS*.
