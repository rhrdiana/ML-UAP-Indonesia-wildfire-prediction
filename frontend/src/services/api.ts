export const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export interface FireCell {
  cell_id: string;
  province: string;
  total_fire: number;
  lat: number;
  lng: number;
}

export async function getFireCells(): Promise<FireCell[]> {
  const res = await fetch(`${API}/data/fire_cells.geojson`);
  if (!res.ok) throw new Error("Gagal memuat data");
  const geo = await res.json();
  return geo.features.map((f: any) => ({
    ...f.properties,
    lng: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  }));
}

export interface ModelResult { score: number; predicted: boolean }
export interface CellPrediction { cell_id: string; actual: boolean; models: Record<string, ModelResult> }

const cache = new Map<string, CellPrediction[]>();

export async function getPredictions(month: string): Promise<CellPrediction[]> {
  if (!cache.has(month)) {
    const res = await fetch(`${API}/predictions/${month}`);
    if (!res.ok) throw new Error(`Prediksi ${month} tidak tersedia`);
    cache.set(month, (await res.json()).cells);
  }
  return cache.get(month)!;
}

export interface TestInput { cell_id: string; month: string; temp_delta: number; rain_pct: number; fire_count: number | null }
export interface LiveModel { name: string; score: number; threshold: number; predicted: boolean }
export interface TestResult {
  cell_id: string; month: string; province: string; actual: boolean | null; error?: string;
  models: Record<string, LiveModel>;
  history: { month: string; fire: number }[];
  explanation: { feature: string; value: number }[];
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Input tidak sesuai");
  return data;
}
