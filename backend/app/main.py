import json
from functools import lru_cache
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS = ROOT / "ml" / "artifacts"
MODELS = ["transformer", "gru", "mlp", "random_forest"]

app = FastAPI(title="Pyro Wildfire Intelligence")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.mount("/data", StaticFiles(directory=ROOT / "dataset" / "processed" / "frontend"))


@lru_cache
def load(model: str):
    folder = ARTIFACTS / model
    preds = pd.read_parquet(folder / "test_predictions.parquet")
    preds["month"] = preds["target_time"].dt.strftime("%Y-%m")
    metrics = json.loads((folder / "metrics.json").read_text())
    preds["predicted"] = preds["prob"] >= metrics["threshold"]
    return preds, metrics


@app.get("/models")
def models():
    return [{"id": name, **load(name)[1]} for name in MODELS]


@app.get("/predictions/{month}")
def predictions(month: str):
    """Prediksi semua model untuk satu bulan, per grid cell."""
    cells = {}
    summary = {}
    for name in MODELS:
        preds = load(name)[0]
        rows = preds[preds["month"] == month]
        if rows.empty:
            raise HTTPException(404, "Bulan tidak tersedia (2024-01 s.d. 2025-12)")
        for r in rows.itertuples():
            cell = cells.setdefault(
                str(r.cell_id),
                {"cell_id": str(r.cell_id), "actual": bool(r.target), "models": {}},
            )
            cell["models"][name] = {
                "score": round(float(r.prob), 4),
                "predicted": bool(r.predicted),
            }
        actual = rows["target"] == 1
        summary[name] = {
            "predicted_cells": int(rows["predicted"].sum()),
            "actual_cells": int(actual.sum()),
            "correct_fire": int((rows["predicted"] & actual).sum()),
            "false_alarm": int((rows["predicted"] & ~actual).sum()),
            "missed": int((~rows["predicted"] & actual).sum()),
        }
    return {"month": month, "summary": summary, "cells": list(cells.values())}


# ---------- Uji langsung memakai model tersimpan ----------
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.services import predictor


class Item(BaseModel):
    cell_id: str = Field(min_length=1, max_length=40)
    month: str = Field(pattern=r"^20\d{2}-(0[1-9]|1[0-2])$")
    temp_delta: float = Field(0, ge=-3, le=3)
    rain_pct: float = Field(100, ge=0, le=300)
    fire_count: Optional[int] = Field(None, ge=0, le=5000)


class Single(Item):
    explain_model: Literal["transformer", "gru", "mlp", "random_forest"] = "transformer"


def run(item: Item):
    try:
        window, history, province, actual = predictor.build_window(
            item.cell_id, item.month, item.temp_delta, item.rain_pct, item.fire_count)
    except ValueError as error:
        raise HTTPException(422, str(error))
    result = {"cell_id": item.cell_id, "month": item.month, "province": province,
              "actual": actual, "models": predictor.predict(window)}
    return window, history, result


@app.post("/predict")
def predict_single(item: Single):
    window, history, result = run(item)
    return {**result, "history": history, "explanation": predictor.explain(item.explain_model, window)}


@app.post("/predict/batch")
def predict_batch(items: list[Item]):
    if not 1 <= len(items) <= 200:
        raise HTTPException(422, "Jumlah baris harus 1 sampai 200")
    results = []
    for item in items:
        try:
            results.append(run(item)[2])
        except HTTPException as error:
            results.append({"cell_id": item.cell_id, "month": item.month, "error": error.detail})
    return results

app.mount("/", StaticFiles(directory=ROOT / "frontend" / "dist", html=True), name="web")