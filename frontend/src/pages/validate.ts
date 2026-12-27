export const MIN_MONTH = "2024-01";
// Naikkan menjadi "2026-12" setelah data 2026 selesai diperbarui
export const MAX_MONTH = "2026-01";
export const MAX_ROWS = 200;

export type Item = { cell_id: string; month: string; temp_delta: number; rain_pct: number; fire_count: number | null };
export type Parsed = { items: Item[]; names: string[]; errors: string[]; warnings: string[] };
type Cell = { cell_id: number | string; lat: number; lng: number };

const KNOWN = ["city", "cell_id", "lat", "lon", "month", "temp_delta", "rain_pct", "fire_count"];

function nearest(cells: Cell[], lat: number, lng: number) {
  let best: Cell | undefined, dist = 0.5;
  for (const c of cells) {
    const d = Math.hypot(c.lat - lat, c.lng - lng);
    if (d < dist) { best = c; dist = d; }
  }
  return best;
}

export function monthError(m: string) {
  if (!m) return "Bulan belum diisi";
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m)) return `Bulan "${m}" harus berformat TAHUN-BULAN, contoh 2025-08`;
  if (m < MIN_MONTH || m > MAX_MONTH) return `Bulan ${m} di luar data (${MIN_MONTH} sampai ${MAX_MONTH})`;
  return "";
}

export function rangeError(label: string, v: string, min: number, max: number, integer = false) {
  if (v.trim() === "") return `${label} belum diisi`;
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} "${v}" bukan angka`;
  if (n < min || n > max) return `${label} harus ${min} sampai ${max}, bukan ${v}`;
  if (integer && !Number.isInteger(n)) return `${label} harus bilangan bulat`;
  return "";
}

/** Periksa seluruh CSV dan kumpulkan semua masalah sekaligus. */
export function parseCsv(text: string, cells: Cell[], cities: Record<string, [number, number]>): Parsed {
  const out: Parsed = { items: [], names: [], errors: [], warnings: [] };
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.replace(/[;,\s]/g, "") !== "");
  if (!lines.length) return { ...out, errors: ["File kosong."] };

  const sep = lines[0].split(";").length > lines[0].split(",").length ? ";" : ",";
  const split = (l: string) => l.split(sep).map((v) => v.trim().replace(/^"|"$/g, "").trim());
  const head = split(lines[0]).map((h) => h.toLowerCase());

  const twice = head.filter((h, i) => h && head.indexOf(h) !== i);
  if (twice.length) out.errors.push(`Kolom ganda: ${twice.join(", ")}.`);
  if (!head.includes("month")) out.errors.push("Kolom month tidak ada.");
  if (!head.includes("city") && !head.includes("cell_id") && !(head.includes("lat") && head.includes("lon")))
    out.errors.push("Kolom lokasi tidak ada. Isi city, cell_id, atau lat dan lon.");
  const unknown = head.filter((h) => h && !KNOWN.includes(h));
  if (unknown.length) out.warnings.push(`Kolom tidak dikenal dan diabaikan: ${unknown.join(", ")}.`);
  if (lines.length < 2) out.errors.push("Tidak ada baris data di bawah judul kolom.");
  if (lines.length - 1 > MAX_ROWS) out.errors.push(`Terlalu banyak baris (${lines.length - 1}). Maksimal ${MAX_ROWS}.`);
  if (out.errors.length) return out;

  const seen = new Map<string, number>();
  lines.slice(1).forEach((line, i) => {
    const values = split(line);
    const no = i + 2;
    const found: string[] = [];
    if (values.length !== head.length) found.push(`jumlah isian ${values.length}, seharusnya ${head.length}`);
    const row: Record<string, string> = Object.fromEntries(head.map((h, j) => [h, values[j] ?? ""]));
    const dec = (v = "") => (sep === ";" ? v.replace(",", ".") : v);

    let cell_id = row.cell_id ?? "";
    if (cell_id) {
      if (!cells.some((c) => String(c.cell_id) === cell_id)) found.push(`cell_id "${cell_id}" tidak ada di data`);
    } else if (row.city) {
      const at = cities[row.city.toLowerCase()];
      const hit = at && nearest(cells, ...at);
      if (!at) found.push(`kota "${row.city}" belum ada di daftar`);
      else if (!hit) found.push(`tidak ada grid di dekat ${row.city}`);
      else cell_id = String(hit.cell_id);
    } else if (row.lat && row.lon) {
      const lat = Number(dec(row.lat)), lon = Number(dec(row.lon));
      const hit = nearest(cells, lat, lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) found.push("lat atau lon bukan angka");
      else if (!hit) found.push(`koordinat ${lat}, ${lon} di luar Sumatra dan Kalimantan`);
      else cell_id = String(hit.cell_id);
    } else found.push("lokasi kosong");

    const bad = monthError(row.month ?? "");
    if (bad) found.push(bad);

    const optional = (key: string, fallback: number, min: number, max: number, integer = false) => {
      const v = dec(row[key]);
      if (!v) return fallback;
      const e = rangeError(key, v, min, max, integer);
      if (e) found.push(e);
      return Number(v);
    };
    const temp_delta = optional("temp_delta", 0, -3, 3);
    const rain_pct = optional("rain_pct", 100, 0, 300);
    const fire_count = row.fire_count ? optional("fire_count", 0, 0, 5000, true) : null;

    if (found.length) { out.errors.push(`Baris ${no}: ${found.join("; ")}.`); return; }
    const key = [cell_id, row.month, temp_delta, rain_pct, fire_count].join("|");
    if (seen.has(key)) out.warnings.push(`Baris ${no} sama dengan baris ${seen.get(key)}.`);
    else seen.set(key, no);
    out.items.push({ cell_id, month: row.month, temp_delta, rain_pct, fire_count });
    out.names.push(row.city || `Grid ${cell_id}`);
  });
  return out;
}
