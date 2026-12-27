import { useEffect, useRef, useState } from "react";
import Globe from "react-globe.gl";
import type { GlobeMethods } from "react-globe.gl";

export interface Dot { id: string; lat: number; lng: number; color: string; height: number; label: string }

export default function ResultGlobe({ dots, focus, onPick }: { dots: Dot[]; focus?: Dot; onPick: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (focus) globe.current?.pointOfView({ lat: focus.lat, lng: focus.lng, altitude: 0.45 }, 1200);
  }, [focus?.id]);

  return (
    <div ref={box} className="result-globe">
      <Globe ref={globe} width={width} height={460} backgroundColor="rgba(0,0,0,0)" atmosphereColor="#ff9d14"
        globeImageUrl="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg"
        onGlobeReady={() => globe.current?.pointOfView({ lat: -0.5, lng: 108, altitude: 0.9 })}
        pointsData={dots} pointColor="color" pointAltitude="height" pointRadius={0.13} pointLabel="label"
        onPointClick={(p) => onPick((p as Dot).id)} />
    </div>
  );
}
