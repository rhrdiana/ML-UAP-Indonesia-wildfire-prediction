"""Hitung metrik train/val/test keempat model tersimpan untuk halaman Model Report.

Jalankan dari folder utama proyek:  python dataset/buat_report.py
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn import metrics as M

sys.path.insert(0, str(Path("backend").resolve()))
from app.services import predictor  # noqa: E402

FEAT = Path("dataset/processed/features")
OUT = Path("dataset/processed/frontend/model_report.json")

cols, _, scaler, models, thresholds, _ = predictor.store()
df = pd.read_parquet(FEAT / "features.parquet").sort_values(["cell_id", "time"]).reset_index(drop=True)
x = df[cols].to_numpy("float32")

# Baris yang punya 12 bulan riwayat, supaya keempat model dinilai pada data yang sama
akhir = np.flatnonzero((df.groupby("cell_id").cumcount() >= 11) & (df["target"] >= 0))


def skor(nama, idx):
    hasil = []
    for i in range(0, len(idx), 2048):
        b = idx[i:i + 2048]
        if nama == "random_forest":
            hasil.append(models[nama].predict_proba(pd.DataFrame(x[b], columns=cols))[:, 1])
            continue
        data = np.stack([x[j - 11:j + 1] for j in b]) if nama in ("gru", "transformer") else x[b]
        with torch.no_grad():
            hasil.append(torch.sigmoid(models[nama](torch.from_numpy(data))).numpy().ravel())
    return np.concatenate(hasil)


def kurva(a, b, n=80):
    pilih = np.unique(np.linspace(0, len(a) - 1, n).astype(int))
    return [[round(float(a[i]), 4), round(float(b[i]), 4)] for i in pilih]


# Ada api pada bulan terakhir yang dibaca model? (kembalikan dari skala)
j = cols.index("fire_any_nh")
api_terakhir = np.round(x[:, j] * scaler.scale_[j] + scaler.mean_[j]).astype(int)
bulan = pd.to_datetime(df["target_time"]).dt.month.to_numpy()
provinsi = df["province"].astype(str).to_numpy()


def kelompok(kunci, y, z):
    """Hitung tp, fp, fn, tn untuk tiap kelompok."""
    hasil = []
    for k in np.unique(kunci):
        m = kunci == k
        hasil.append({"key": str(k),
                      "tp": int(((y == 1) & (z == 1) & m).sum()), "fp": int(((y == 0) & (z == 1) & m).sum()),
                      "fn": int(((y == 1) & (z == 0) & m).sum()), "tn": int(((y == 0) & (z == 0) & m).sum())})
    return hasil


laporan = {"models": {}}
for nama in models:
    laporan["models"][nama] = {"threshold": thresholds[nama], "splits": {}}
    for split in ["train", "val", "test"]:
        idx = akhir[(df["split"].to_numpy()[akhir] == split)]
        y = df["target"].to_numpy()[idx].astype(int)
        p = skor(nama, idx)
        z = (p >= thresholds[nama]).astype(int)
        tn, fp, fn, tp = M.confusion_matrix(y, z, labels=[0, 1]).ravel()
        fpr, tpr, _ = M.roc_curve(y, p)
        prec, rec, _ = M.precision_recall_curve(y, p)
        laporan["models"][nama]["splits"][split] = {
            "rows": int(len(y)),
            "accuracy": M.accuracy_score(y, z),
            "precision": M.precision_score(y, z, zero_division=0),
            "recall": M.recall_score(y, z, zero_division=0),
            "f1": M.f1_score(y, z, zero_division=0),
            "roc_auc": M.roc_auc_score(y, p),
            "pr_auc": M.average_precision_score(y, p),
            "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
            "roc": kurva(fpr, tpr),
            "pr": kurva(rec[::-1], prec[::-1]),
            "errors": {
                "month": sorted(kelompok(bulan[idx], y, z), key=lambda r: int(r["key"])),
                "province": kelompok(provinsi[idx], y, z),
                "history": kelompok(api_terakhir[idx], y, z),
            },
        }
        print(f"{nama:14s} {split:5s} PR-AUC={laporan['models'][nama]['splits'][split]['pr_auc']:.3f}")


TUNING = Path("ml/artifacts/tuning")
if (TUNING / "results.csv").exists():
    laporan["tuning"] = {"results": pd.read_csv(TUNING / "results.csv").to_dict("records")}
    if (TUNING / "gru_trials.csv").exists():
        laporan["tuning"]["trials"] = pd.read_csv(TUNING / "gru_trials.csv").to_dict("records")
    print("Hasil tuning dan ensemble ikut dimasukkan")
else:
    print("Belum ada ml/artifacts/tuning/results.csv. Jalankan notebook 14 sampai selesai.")

OUT.write_text(json.dumps(laporan, default=float))
print("Tersimpan:", OUT)