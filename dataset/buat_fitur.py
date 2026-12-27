"""Ubah panel (lama + bulan baru) menjadi fitur model, sama seperti notebook 05.

Pakai:  python dataset/buat_fitur.py                      -> cek dengan panel asli
        python dataset/buat_fitur.py panel_terbaru.parquet -> proses panel baru
"""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

PROCESSED = Path("dataset/processed")
FEATURES = PROCESSED / "features"
asli = len(sys.argv) == 1
sumber = PROCESSED / ("panel_sumatra_kalimantan.parquet" if asli else sys.argv[1])

df = pd.read_parquet(sumber)
df["time"] = pd.to_datetime(df["time"])
df = df.sort_values(["cell_id", "time"]).reset_index(drop=True)

# Setiap grid wajib punya bulan yang berurutan tanpa bolong, kalau tidak lag salah
urutan = df["time"].dt.year * 12 + df["time"].dt.month
jarak = urutan.groupby(df["cell_id"]).diff().dropna()
assert (jarak == 1).all(), "Ada bulan yang bolong atau dobel"
assert df.groupby("cell_id")["time"].max().nunique() == 1, "Bulan terakhir tiap grid tidak sama"

# feature_scaler dilatih di notebook 05. Jangan di-fit ulang.
scaler = joblib.load(FEATURES / "feature_scaler.joblib")
cols = json.loads((FEATURES / "feature_cols.json").read_text())

group = df.groupby("cell_id", sort=False)


def rolling(column, window, how):
    return group[column].transform(lambda s: getattr(s.rolling(window), how)())


df["fire_count_log"] = np.log1p(df["fire_count_nh"])
df["frp_log"] = np.log1p(df["frp_sum_nh"].fillna(0))
df["fire_lag1"] = group["fire_count_log"].shift(1)
df["fire_lag2"] = group["fire_count_log"].shift(2)
df["fire_same_month_last_year"] = group["fire_count_log"].shift(11)
df["fire_active_3m"] = rolling("fire_any_nh", 3, "sum")
df["fire_active_12m"] = rolling("fire_any_nh", 12, "sum")
df["tp_mean_3m"] = rolling("tp", 3, "mean")
df["tp_mean_6m"] = rolling("tp", 6, "mean")
df["t2m_mean_3m"] = rolling("t2m", 3, "mean")

target_month = df["time"].dt.month % 12 + 1
df["month_sin"] = np.sin(2 * np.pi * target_month / 12)
df["month_cos"] = np.cos(2 * np.pi * target_month / 12)
df["target_time"] = df["time"] + pd.DateOffset(months=1)

df = df.dropna(subset=cols).copy()

# Target dan pembagian data, dibutuhkan predictor.py (sama seperti notebook 05)
target = df.groupby("cell_id", sort=False)["fire_any_nh"].shift(-1)
tahun = df["target_time"].dt.year
ada = target.notna()
df["split"] = np.select(
    [ada & (tahun <= 2021), ada & tahun.between(2022, 2023), ada],
    ["train", "val", "test"], default="latest")
df["target"] = target.fillna(-1).astype("int8")
df[cols] = scaler.transform(df[cols]).astype("float32")
hasil = df[["cell_id", "province", "time", "target_time", "split", "target"] + cols]

if asli:
    lama = pd.read_parquet(FEATURES / "features.parquet").set_index(["cell_id", "time"])[cols]
    baru = hasil.set_index(["cell_id", "time"])[cols]
    assert baru.index.sort_values().equals(lama.index.sort_values()), "Jumlah baris berbeda"
    selisih = (baru - lama.loc[baru.index]).abs().max()
    print("Selisih terbesar:", selisih.max())
    print("COCOK" if selisih.max() < 1e-4 else f"BEDA pada:\n{selisih[selisih >= 1e-4]}")
else:
    hasil.to_parquet(FEATURES / "features_terbaru.parquet", index=False)
    print("Tersimpan. Bulan prediksi terbaru:", hasil["target_time"].max().strftime("%Y-%m"))