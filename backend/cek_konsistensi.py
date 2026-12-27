"""Membandingkan prediksi backend dengan prediksi yang disimpan notebook."""
import pandas as pd

from app.services import predictor

saved = {k: pd.read_parquet(predictor.ART / k / "test_predictions.parquet") for k in predictor.NAMES}
for model, table in saved.items():
    worst = 0.0
    for row in table.sample(min(50, len(table)), random_state=1).itertuples():
        window = predictor.build_window(row.cell_id, row.target_time.strftime("%Y-%m"))[0]
        worst = max(worst, abs(predictor.predict(window)[model]["score"] - row.prob))
    print(f"{model:14s} selisih terbesar {worst:.5f}", "OK" if worst < 0.001 else "BERBEDA")
