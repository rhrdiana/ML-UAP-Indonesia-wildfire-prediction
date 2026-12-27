"""Tambah bulan baru ke panel dari FIRMS (titik api) dan ERA5 (cuaca).

  python dataset/update_data.py --cek 2025-09   -> bandingkan hasil API dengan panel asli
  python dataset/update_data.py                 -> tambah semua bulan yang belum ada
"""
import io
import os
import sys
import tempfile
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import xarray as xr

PROCESSED = Path("dataset/processed")
ASLI = PROCESSED / "panel_sumatra_kalimantan.parquet"
BARU = PROCESSED / "panel_terbaru.parquet"
SIMPANAN = Path("dataset/raw/era5_bulanan")
API = "https://firms.modaps.eosdis.nasa.gov/api"
AREA = "95,-6.5,119.5,6.5"  # barat, selatan, timur, utara
PINDAH_NOAA20 = pd.Timestamp("2026-11-01")  # S-NPP berhenti 2 November 2026
CUACA = ["t2m", "tp", "u10", "v10"]


def ambil_csv(url, kolom_wajib):
    res = requests.get(url, timeout=120)
    res.raise_for_status()
    df = pd.read_csv(io.StringIO(res.text))
    if kolom_wajib not in df.columns:
        raise SystemExit(f"Jawaban FIRMS tidak sesuai: {res.text[:200]}")
    return df


def titik_api(bulan):
    """Semua deteksi VIIRS selama satu bulan. Arsip (SP) dulu, sisanya NRT."""
    key = os.environ["FIRMS_MAP_KEY"]
    satelit = "VIIRS_NOAA20" if bulan >= PINDAH_NOAA20 else "VIIRS_SNPP"
    ada = ambil_csv(f"{API}/data_availability/csv/{key}/all", "data_id").set_index("data_id")
    batas_sp = pd.Timestamp(ada.at[f"{satelit}_SP", "max_date"])
    akhir = bulan + pd.offsets.MonthEnd()
    mulai, bagian = bulan, []
    while mulai <= akhir:
        sumber = "SP" if mulai <= batas_sp else "NRT"
        ujung = min(mulai + pd.Timedelta(days=4), akhir)
        if sumber == "SP":
            ujung = min(ujung, batas_sp)
        hari = (ujung - mulai).days + 1
        bagian.append(ambil_csv(
            f"{API}/area/csv/{key}/{satelit}_{sumber}/{AREA}/{hari}/{mulai:%Y-%m-%d}", "latitude"))
        mulai = ujung + pd.Timedelta(days=1)
    df = pd.concat(bagian, ignore_index=True)
    if df.empty:
        raise SystemExit(f"Tidak ada data titik api untuk {bulan:%Y-%m}, periksa sumbernya")
    return df


def file_cuaca(bulan):
    return SIMPANAN / f"{bulan:%Y-%m}.parquet"


def unduh_era5(daftar_bulan):
    """Ambil banyak bulan sekaligus (satu antrean per tahun), lalu simpan per bulan."""
    import cdsapi

    kurang = [b for b in daftar_bulan if not file_cuaca(b).exists()]
    for tahun in sorted({b.year for b in kurang}):
        bulan_bulan = [f"{b.month:02d}" for b in kurang if b.year == tahun]
        print(f"Meminta ERA5 {tahun}, bulan {', '.join(bulan_bulan)}")
        with tempfile.TemporaryDirectory() as tmp:
            berkas = Path(tmp) / "era5.nc"
            try:
                cdsapi.Client().retrieve("reanalysis-era5-single-levels-monthly-means", {
                    "product_type": ["monthly_averaged_reanalysis"],
                    "variable": ["2m_temperature", "total_precipitation",
                                 "10m_u_component_of_wind", "10m_v_component_of_wind"],
                    "year": [f"{tahun}"],
                    "month": bulan_bulan,
                    "time": ["00:00"],
                    "area": [6.5, 95, -6.5, 119.5],  # utara, barat, selatan, timur
                    "data_format": "netcdf",
                    "download_format": "unarchived",
                }, str(berkas))
            except Exception as error:
                print(f"ERA5 {tahun} tidak bisa diambil: {error}")
                continue
            daftar = [berkas]
            if zipfile.is_zipfile(berkas):  # CDS kadang memisah hujan ke file lain
                folder = Path(tmp) / "isi"
                with zipfile.ZipFile(berkas) as z:
                    z.extractall(folder)
                daftar = sorted(folder.glob("*.nc"))
            tabel = None
            for f in daftar:
                with xr.open_dataset(f) as ds:
                    waktu = "valid_time" if "valid_time" in ds.coords else "time"
                    ada = [v for v in CUACA if v in ds]
                    t = ds[ada].to_dataframe().reset_index()
                t["bulan"] = pd.to_datetime(t[waktu]).dt.strftime("%Y-%m")
                t = t[["bulan", "latitude", "longitude"] + ada]
                tabel = t if tabel is None else tabel.merge(t, on=["bulan", "latitude", "longitude"])
        SIMPANAN.mkdir(parents=True, exist_ok=True)
        for nama, isi in tabel.dropna(subset=CUACA).groupby("bulan"):
            isi.drop(columns="bulan").to_parquet(SIMPANAN / f"{nama}.parquet", index=False)


def cuaca_era5(bulan):
    """Cuaca satu bulan dari simpanan. None bila belum terunduh atau belum terbit."""
    return pd.read_parquet(file_cuaca(bulan)) if file_cuaca(bulan).exists() else None


def satu_bulan(acuan, bulan):
    """Baris panel untuk satu bulan. `acuan` = satu baris per grid (kolom statis)."""
    cuaca = cuaca_era5(bulan)
    if cuaca is None:
        return None
    api = titik_api(bulan)

    baris = acuan.drop(columns=CUACA).copy()
    baris["time"], baris["year"], baris["month"] = bulan, bulan.year, bulan.month

    # Cocokkan cuaca lewat koordinat ERA5 yang sudah tercatat di panel
    kunci = lambda a, b: list(zip((a * 4).round().astype(int), (b * 4).round().astype(int)))
    cuaca.index = pd.MultiIndex.from_tuples(kunci(cuaca["latitude"], cuaca["longitude"]))
    nilai = cuaca.reindex(pd.MultiIndex.from_tuples(kunci(baris["era5_latitude"], baris["era5_longitude"])))
    for v in CUACA:
        baris[v] = nilai[v].to_numpy()
    assert baris[CUACA].notna().all().all(), "Ada grid tanpa data cuaca"
    baris["wind_speed"] = np.hypot(baris["u10"], baris["v10"])

    # Titik api: grid 0.25 derajat
    idx = lambda lat, lon: pd.MultiIndex.from_arrays([np.floor(lat * 4).astype(int), np.floor(lon * 4).astype(int)])
    grid = idx(baris["lat_centre"], baris["lon_centre"])
    for akhiran, keyakinan in [("nh", ["n", "h"]), ("lnh", ["l", "n", "h"])]:
        a = api[api["confidence"].isin(keyakinan)]
        g = a.groupby([np.floor(a["latitude"] * 4).astype(int), np.floor(a["longitude"] * 4).astype(int)])["frp"]
        jumlah = g.size().reindex(grid, fill_value=0).to_numpy()
        baris[f"fire_count_{akhiran}"] = jumlah
        baris[f"frp_sum_{akhiran}"] = g.sum().reindex(grid, fill_value=0).to_numpy()
        baris[f"fire_any_{akhiran}"] = (jumlah > 0).astype(int)
    return baris[acuan.columns]


def main():
    panel = pd.read_parquet(BARU if BARU.exists() else ASLI)
    panel["time"] = pd.to_datetime(panel["time"])
    acuan = panel[panel["time"] == panel["time"].max()]

    if "--cek" in sys.argv:
        bulan = pd.Timestamp(sys.argv[sys.argv.index("--cek") + 1] + "-01")
        lama = panel[panel["time"] == bulan].set_index("cell_id").sort_index()
        unduh_era5([bulan])
        baru = satu_bulan(acuan, bulan)
        if baru is None:
            return
        baru = baru.set_index("cell_id").sort_index()
        for v in CUACA + ["wind_speed"]:
            print(f"{v:10s} selisih terbesar: {(baru[v] - lama[v]).abs().max():.6f}")
        for v in ["fire_count_nh", "frp_sum_nh", "fire_any_nh"]:
            print(f"{v:14s} lama={lama[v].sum():>12.0f}  baru={baru[v].sum():>12.0f}")
        print(f"Status berapi sama di {(baru['fire_any_nh'] == lama['fire_any_nh']).mean():.1%} grid")
        return

    bulan = panel["time"].max() + pd.DateOffset(months=1)
    terakhir = pd.Timestamp.today().normalize().replace(day=1) - pd.DateOffset(months=1)
    unduh_era5(list(pd.date_range(bulan, terakhir, freq="MS")))
    while bulan <= terakhir:
        print("Mengambil", f"{bulan:%Y-%m}")
        baris = satu_bulan(acuan, bulan)
        if baris is None:
            break
        panel = pd.concat([panel, baris], ignore_index=True)
        panel.to_parquet(BARU, index=False)  # simpan tiap bulan, aman kalau terputus
        bulan += pd.DateOffset(months=1)
    print("Panel terisi sampai", f"{panel['time'].max():%Y-%m}")


if __name__ == "__main__":
    main()