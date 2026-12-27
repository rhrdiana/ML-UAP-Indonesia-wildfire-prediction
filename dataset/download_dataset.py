
from pathlib import Path
from huggingface_hub import hf_hub_download

# Hugging Face repository
REPO_ID = "jq5522/aml_indo_fires"

# Project root
ROOT = Path(__file__).resolve().parent.parent

# Dataset destination
RAW_DIR = ROOT / "dataset" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

# Files to download
FILES = [
    "panel_core_2012_2025.parquet",
    "panel_eda_enriched_2012_2025.parquet",
    "static_cell_features_2012_2025.parquet",
]

for filename in FILES:
    print(f"\nDownloading: {filename}")

    downloaded_path = hf_hub_download(
        repo_id=REPO_ID,
        filename=filename,
        repo_type="dataset",
        local_dir=RAW_DIR
    )

    print(f"Saved: {downloaded_path}")

print("\nAll datasets downloaded successfully!")
