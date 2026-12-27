"""Memuat model tersimpan dari ml/artifacts lalu memprediksi tanpa training."""
import json
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap
import torch
from torch import nn

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / "ml" / "artifacts"
FEAT = ROOT / "dataset" / "processed" / "features"
NAMES = {"transformer": "Transformer", "gru": "GRU", "mlp": "MLP", "random_forest": "Random Forest"}


# Arsitektur harus sama dengan notebook 07, 08, 10
class GRUModel(nn.Module):
    def __init__(self, n, hidden=64):
        super().__init__()
        self.gru = nn.GRU(n, hidden, num_layers=2, batch_first=True, dropout=0.2)
        self.head = nn.Sequential(nn.Dropout(0.2), nn.Linear(hidden, 1))

    def forward(self, x):
        return self.head(self.gru(x)[0][:, -1])


class TransformerModel(nn.Module):
    def __init__(self, n, d=64):
        super().__init__()
        self.input = nn.Linear(n, d)
        self.position = nn.Parameter(torch.zeros(1, 12, d))
        layer = nn.TransformerEncoderLayer(d, 4, 128, 0.2, batch_first=True, norm_first=True)
        self.encoder = nn.TransformerEncoder(layer, 2, enable_nested_tensor=False)
        self.head = nn.Sequential(nn.LayerNorm(d), nn.Linear(d, 1))

    def forward(self, x):
        return self.head(self.encoder(self.input(x) + self.position)[:, -1])


@lru_cache
def store():
    cols = json.loads((FEAT / "feature_cols.json").read_text())
    df = pd.read_parquet(FEAT / "features.parquet").sort_values(["cell_id", "time"])
    df["month"] = df["target_time"].dt.strftime("%Y-%m")
    cells = {str(k): g.reset_index(drop=True) for k, g in df.groupby("cell_id")}
    train = df[df["split"] == "train"]
    scaler = joblib.load(FEAT / "feature_scaler.joblib")

    n = len(cols)
    mlp = nn.Sequential(nn.Linear(n, 128), nn.ReLU(), nn.Dropout(0.3),
                        nn.Linear(128, 64), nn.ReLU(), nn.Dropout(0.2), nn.Linear(64, 1))
    models = {"transformer": TransformerModel(n), "gru": GRUModel(n), "mlp": mlp}
    for key, model in models.items():
        model.load_state_dict(torch.load(ART / key / f"{key}.pt", map_location="cpu")["state_dict"])
        model.eval()
    models["random_forest"] = joblib.load(ART / "random_forest" / "random_forest.joblib")["model"]
    thresholds = {k: json.loads((ART / k / "metrics.json").read_text())["threshold"] for k in NAMES}

    # Data latar untuk SHAP
    rng = np.random.default_rng(42)
    seqs = []
    for key in rng.choice(list(cells), 100):
        g = cells[key][cells[key]["split"] == "train"]
        if len(g) >= 12:
            end = int(rng.integers(12, len(g) + 1))
            seqs.append(g[cols].to_numpy("float32")[end - 12:end])
    background = {"seq": torch.from_numpy(np.stack(seqs)),
                  "tab": torch.from_numpy(train[cols].sample(100, random_state=42).to_numpy("float32"))}
    return cols, cells, scaler, models, thresholds, background


def build_window(cell_id, month, temp_delta=0.0, rain_pct=100.0, fire_count=None):
    cols, cells, scaler, *_ = store()
    g = cells.get(str(cell_id))
    if g is None:
        raise ValueError(f"cell_id {cell_id} tidak ditemukan")
    hit = np.flatnonzero(g["month"].to_numpy() == month)
    if not len(hit) or hit[0] < 11:
        raise ValueError(f"Bulan {month} tidak tersedia untuk grid ini")
    end = hit[0]
    part = g.iloc[end - 11:end + 1]
    raw = pd.DataFrame(scaler.inverse_transform(part[cols]), columns=cols).astype("float64")
    row = raw.index[-1]

    rain_change = raw.at[row, "tp"] * (rain_pct / 100 - 1)
    raw.at[row, "tp"] += rain_change
    raw.at[row, "tp_mean_3m"] += rain_change / 3
    raw.at[row, "tp_mean_6m"] += rain_change / 6
    raw.at[row, "t2m"] += temp_delta
    raw.at[row, "t2m_mean_3m"] += temp_delta / 3
    if fire_count is not None:
        change = int(fire_count > 0) - round(raw.at[row, "fire_any_nh"])
        raw.at[row, "fire_any_nh"] += change
        raw.at[row, "fire_active_3m"] += change
        raw.at[row, "fire_active_12m"] += change
        raw.at[row, "fire_count_log"] = np.log1p(fire_count)

    window = scaler.transform(raw).astype("float32")
    history = [{"month": t.strftime("%Y-%m"), "fire": int(round(float(np.expm1(v))))}
               for t, v in zip(part["time"], raw["fire_count_log"])]
    info = g.iloc[end]
    changed = temp_delta != 0 or rain_pct != 100 or fire_count is not None
    actual = None if changed or info["target"] < 0 else bool(info["target"])
    return window, history, str(info["province"]), actual


def inputs_for(key, window):
    if key in ("gru", "transformer"):
        return torch.from_numpy(window[None])
    return window[-1:]


def predict(window):
    cols, _, _, models, thresholds, _ = store()
    out = {}
    for key, model in models.items():
        x = inputs_for(key, window)
        if key == "random_forest":
            score = model.predict_proba(pd.DataFrame(x, columns=cols))[0, 1]
        else:
            with torch.no_grad():
                score = torch.sigmoid(model(torch.as_tensor(x))).item()
        out[key] = {"name": NAMES[key], "score": round(float(score), 4),
                    "threshold": thresholds[key], "predicted": bool(score >= thresholds[key])}
    return out


def explain(key, window, top=8):
    cols, _, _, models, _, background = store()
    x = inputs_for(key, window)
    if key == "random_forest":
        values = shap.TreeExplainer(models[key]).shap_values(pd.DataFrame(x, columns=cols))
        values = (values[1] if isinstance(values, list) else values[..., 1])[0]
    else:
        base = background["tab" if key == "mlp" else "seq"]
        explainer = shap.GradientExplainer(models[key], base)
        values = np.asarray(explainer.shap_values(torch.as_tensor(x), nsamples=100, rseed=42))
        values = values.reshape(-1, len(cols)).sum(axis=0)
    order = np.argsort(-np.abs(values))[:top]
    return [{"feature": cols[i], "value": round(float(values[i]), 5)} for i in order]
