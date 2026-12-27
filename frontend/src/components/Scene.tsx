import { useEffect, useRef, useState } from "react";
import Globe from "react-globe.gl";
import type { GlobeMethods } from "react-globe.gl";
import { getFireCells } from "../services/api";
import type { FireCell } from "../services/api";

// Satu posisi per bab: titik pandang globe dan geseran horizontal (bagian dari lebar layar)
const KEYS = [
  { lat: 8, lng: 80, alt: 2.0, x: 0.24 },
  { lat: -1, lng: 108, alt: 1.3, x: 0.22 },
  { lat: 0, lng: 102, alt: 0.6, x: -0.22 },
  { lat: -1.5, lng: 113, alt: 0.75, x: 0.22 },
  { lat: -12, lng: 118, alt: 2.4, x: 0 },
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export default function Scene() {
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState([window.innerWidth, window.innerHeight]);
  const [points, setPoints] = useState<FireCell[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getFireCells()
      .then(setPoints)
      .catch(() => console.warn("Data globe belum termuat. Jalankan backend di port 8000."));
    const resize = () => setSize([window.innerWidth, window.innerHeight]);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const view = canvas.current!;
    const ctx = view.getContext("2d")!;
    const mouse = { x: -999, y: -999, nx: 0, ny: 0 };
    let pos = 0, frame = 0;
    let sparks: ReturnType<typeof spark>[] = [];
    const spark = (x: number, y: number, burst: boolean) => ({
      x, y, life: 1, r: Math.random() * 2 + 0.6,
      vx: (Math.random() - 0.5) * (burst ? 1.6 : 0.4), vy: -Math.random() * 1.1 - 0.2,
      fade: burst ? 0.022 : 0.004,
    });
    const move = (e: PointerEvent) => {
      mouse.x = e.clientX; mouse.y = e.clientY;
      mouse.nx = e.clientX / window.innerWidth - 0.5;
      mouse.ny = e.clientY / window.innerHeight - 0.5;
      document.documentElement.style.setProperty("--mx", `${e.clientX}px`);
      document.documentElement.style.setProperty("--my", `${e.clientY}px`);
      if (!calm) for (let i = 0; i < 2; i++) sparks.push(spark(mouse.x, mouse.y, true));
    };
    window.addEventListener("pointermove", move);

    const draw = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const chapters = [...document.querySelectorAll<HTMLElement>("[data-chapter]")];
      // Posisi cerita: 0 di bab pertama, 1 di bab kedua, dan seterusnya
      let target = 0;
      for (let i = 0; i < chapters.length - 1; i++) {
        const a = chapters[i].offsetTop, b = chapters[i + 1].offsetTop;
        if (window.scrollY >= a) target = i + Math.min(1, (window.scrollY - a) / (b - a));
      }
      pos = calm ? target : mix(pos, target, 0.07);
      const i = Math.min(Math.floor(pos), KEYS.length - 2);
      const t = Math.min(1, pos - i), a = KEYS[i], b = KEYS[i + 1];
      const shift = w > 800 ? mix(a.x, b.x, t) * w : 0;
      layer.current!.style.transform = `translate3d(${shift}px,0,0)`;
      globe.current?.pointOfView({
        lat: mix(a.lat, b.lat, t) - (calm ? 0 : mouse.ny * 8),
        lng: mix(a.lng, b.lng, t) + (calm ? 0 : mouse.nx * 14),
        altitude: mix(a.alt, b.alt, t),
      }, 0);

      if (view.width !== w || view.height !== h) {
        view.width = w; view.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      if (!calm && sparks.length < 140) sparks.push(spark(Math.random() * w, h + 5, false));
      sparks = sparks.filter((s) => s.life > 0 && s.y > -10).slice(-260);
      for (const s of sparks) {
        const dx = mouse.x - s.x, dy = mouse.y - s.y, d = Math.hypot(dx, dy);
        if (d < 180 && d > 1) { s.vx += (dx / d) * 0.04; s.vy += (dy / d) * 0.04; }
        s.vx *= 0.98; s.x += s.vx; s.y += s.vy; s.life -= s.fade;
        ctx.fillStyle = `rgba(255,${130 + Math.round(s.r * 40)},30,${Math.max(0, s.life)})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", move); };
  }, [ready]);

  const max = Math.max(1, ...points.map((p) => p.total_fire));
  const level = (p: object) => Math.log1p((p as FireCell).total_fire) / Math.log1p(max);

  return (
    <div className="scene" aria-hidden="true">
      <div className="globe" ref={layer}>
        <Globe
          ref={globe}
          width={size[0]}
          height={size[1]}
          backgroundColor="rgba(0,0,0,0)"
          atmosphereColor="#ff9d14"
          atmosphereAltitude={0.22}
          globeImageUrl="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg"
          onGlobeReady={() => setReady(true)}
          pointsData={points}
          pointAltitude={(p) => 0.004 + level(p) * 0.06}
          pointRadius={0.14}
          pointColor={(p) => (level(p) > 0.7 ? "#ff5a0a" : level(p) > 0.45 ? "#ff9d14" : "#ffd24a")}
        />
      </div>
      <canvas ref={canvas} />
      <div className="cursor" />
    </div>
  );
}
