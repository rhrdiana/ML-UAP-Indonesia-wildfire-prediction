"""Bandingkan jumlah titik api S-NPP (dipakai data latih) dengan NOAA-20 (penggantinya)."""
import io, os
import numpy as np
import pandas as pd
import requests

key = os.environ["FIRMS_MAP_KEY"]
api = "https://firms.modaps.eosdis.nasa.gov/api"
area = "95,-6.5,119.5,6.5"
BULAN = ["2019-09", "2023-03", "2023-10", "2024-09", "2025-09"]


def ambil_csv(url, kolom_wajib):
    res = requests.get(url, timeout=120)
    res.raise_for_status()
    df = pd.read_csv(io.StringIO(res.text))
    if kolom_wajib not in df.columns:  # pesan error dari API, bukan data
        raise SystemExit(f"Jawaban API tidak sesuai: {res.text[:200]}")
    return df


print("Ketersediaan data:")
print(ambil_csv(f"{api}/data_availability/csv/{key}/all", "data_id").to_string(index=False))

panel = pd.read_parquet("dataset/processed/panel_sumatra_kalimantan.parquet")
sel = panel[["lat_centre", "lon_centre"]].drop_duplicates()
step = np.diff(np.unique(sel["lat_centre"])).min()
lat, lon = sel["lat_centre"].to_numpy(), sel["lon_centre"].to_numpy()


def per_grid(sumber, bulan):
    """Jumlah titik api (confidence n+h) di tiap grid selama satu bulan."""
    awal = pd.Timestamp(f"{bulan}-01")
    akhir = awal + pd.offsets.MonthEnd()
    hitung = np.zeros(len(sel), dtype=int)
    for mulai in pd.date_range(awal, akhir, freq="5D"):
        hari = min(5, (akhir - mulai).days + 1)
        df = ambil_csv(f"{api}/area/csv/{key}/{sumber}/{area}/{hari}/{mulai:%Y-%m-%d}", "latitude")
        df = df[df["confidence"].isin(["n", "h"])]
        for a, b in zip(df["latitude"], df["longitude"]):
            cocok = np.flatnonzero((abs(lat - a) <= step / 2) & (abs(lon - b) <= step / 2))
            if cocok.size:
                hitung[cocok[0]] += 1
    return hitung


print("\nbulan    | S-NPP  | NOAA-20 | rasio | grid berapi sama")
for bulan in BULAN:
    a = per_grid("VIIRS_SNPP_SP", bulan)
    b = per_grid("VIIRS_NOAA20_SP", bulan)
    ada = (a > 0) | (b > 0)
    sama = ((a > 0) & (b > 0)).sum() / max(ada.sum(), 1)
    rasio = b.sum() / max(a.sum(), 1)
    print(f"{bulan}  | {a.sum():>6} | {b.sum():>7} | {rasio:5.2f} | {sama:.0%}")