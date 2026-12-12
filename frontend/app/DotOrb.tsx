"use client";

import { useEffect, useRef } from "react";

const POINTS = 720;
const SPHERE = Array.from({ length: POINTS }, (_, i) => {
  const y = 1 - (i / (POINTS - 1)) * 2;
  const r = Math.sqrt(1 - y * y);
  const theta = i * Math.PI * (3 - Math.sqrt(5));
  return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r };
});

const TONES: Record<string, [number, number, number]> = {
  speaking: [74, 138, 115],
  listening: [120, 178, 155],
  idle: [95, 156, 134],
};

/** Fibonacci sphere of dots; reads --level and data-state from its own element, which the voice code already drives. */
export function DotOrb({ size = 220, orbRef, state = "idle" }: { size?: number; orbRef?: React.RefObject<HTMLDivElement | null>; state?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localRef = useRef<HTMLDivElement | null>(null);
  const holder = orbRef ?? localRef;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    let frame = 0;
    let level = 0;
    let angle = 0;
    let color = [...TONES.idle];
    const draw = (t: number) => {
      const el = holder.current;
      const target = parseFloat(el?.style.getPropertyValue("--level") || "0") || 0;
      level += (target - level) * 0.25;
      const tone = TONES[el?.dataset.state ?? "idle"] ?? TONES.idle;
      color = color.map((c, i) => c + (tone[i] - c) * 0.08);
      const time = t / 1000;
      angle += 0.0035 + level * 0.03;
      const breathe = 1 + 0.025 * Math.sin(time * 1.4);
      const R = size * 0.34 * breathe;
      const cx = size / 2;
      const cy = size / 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      ctx.clearRect(0, 0, size, size);
      for (const p of SPHERE) {
        const x = p.x * cosA - p.z * sinA;
        const z = p.x * sinA + p.z * cosA;
        const y = p.y * 0.96 + z * 0.12;
        const wave = Math.sin(p.x * 4 + time * 3.1) * Math.sin(p.y * 5 - time * 2.3) * Math.cos(p.z * 3 + time * 1.7);
        const r = R * (1 + level * 0.32 * wave + level * 0.12);
        const depth = (z + 1) / 2;
        const scale = 1.6 / (2.6 - z * 0.5);
        const px = cx + x * r * scale;
        const py = cy + y * r * scale;
        ctx.globalAlpha = 0.18 + depth * 0.82;
        ctx.fillStyle = `rgb(${color[0] | 0},${color[1] | 0},${color[2] | 0})`;
        ctx.beginPath();
        ctx.arc(px, py, 0.55 + depth * (1.35 + level * 1.2) * (size / 260), 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [size, holder]);

  return (
    <div ref={holder} data-state={state} style={{ width: size, height: size }}>
      <canvas ref={canvasRef} style={{ width: size, height: size }} />
    </div>
  );
}
