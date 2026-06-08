import { useEffect, useRef } from "react";
import type { WeatherPreset } from "./weatherConfig";

interface Props {
  preset: WeatherPreset;
}

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  layer: 0 | 1; // 0 = far/background, 1 = near/foreground
  slant: number; // per-drop horizontal drift per pixel of fall
  width: number;
}

interface Splash {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

interface Bolt {
  points: Array<{ x: number; y: number }>;
  alpha: number;
}

function parseRgba(s: string): { r: number; g: number; b: number; a: number } {
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (!m) return { r: 170, g: 190, b: 215, a: 0.6 };
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
}

export function RainCanvas({ preset }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const presetRef = useRef(preset);
  presetRef.current = preset;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = window.devicePixelRatio || 1;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drops: Drop[] = [];
    const splashes: Splash[] = [];
    const bolts: Bolt[] = [];
    let rainStrength = preset.rain.enabled ? 1 : 0;
    let rafId = 0;
    let lastBoltAt = 0;
    const BOLT_COOLDOWN_MS = 900;

    const spawnDrop = (): Drop => {
      const p = presetRef.current.rain;
      // 60% near layer, 40% far layer; far drops are smaller, slower, dimmer
      const isNear = Math.random() < 0.6;
      const layer: 0 | 1 = isNear ? 1 : 0;
      const layerScale = isNear ? 1 : 0.55;

      // wind angle varies slightly per drop (±25% around base 0.14)
      const baseSlant = 0.14;
      const slant = baseSlant + (Math.random() - 0.5) * 0.07;

      // extend spawn x leftward by max possible drift to cover bottom-left corner
      const maxDrift = height * slant;
      const driftMargin = maxDrift + 20;

      const len = (p.lengthMin + Math.random() * (p.lengthMax - p.lengthMin)) * layerScale;
      const speed = (p.speedMin + Math.random() * (p.speedMax - p.speedMin)) * layerScale;

      return {
        x: -driftMargin + Math.random() * (width + driftMargin * 2),
        y: -Math.random() * height * 0.4,
        len,
        speed,
        alpha: (0.5 + Math.random() * 0.4) * (isNear ? 1 : 0.55),
        layer,
        slant,
        width: isNear ? 1.1 + Math.random() * 0.4 : 0.6 + Math.random() * 0.3,
      };
    };

    const makeBolt = (): Bolt => {
      const startX = width * (0.2 + Math.random() * 0.6);
      const points = [{ x: startX, y: 0 }];
      let y = 0;
      let x = startX;
      while (y < height * 0.85) {
        const step = 12 + Math.random() * 28;
        y += step;
        x += (Math.random() - 0.5) * 50;
        points.push({ x, y });
      }
      return { points, alpha: 1 };
    };

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      const p = presetRef.current;
      const baseColor = parseRgba(p.rain.color);

      ctx.clearRect(0, 0, width, height);

      const targetStrength = p.rain.enabled ? 1 : 0;
      rainStrength += (targetStrength - rainStrength) * 0.06;

      if (p.rain.enabled) {
        const target = Math.round(p.rain.count * rainStrength);
        while (drops.length < target) drops.push(spawnDrop());
        while (drops.length > target + 20) drops.pop();
      }

      // ── drops ──────────────────────────────────────────────────────────
      if (drops.length > 0) {
        ctx.lineCap = "butt";
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.y += d.speed;
          d.x += d.speed * d.slant;

          // tail vector (drop "came from" upper-left)
          const tailDX = -d.slant * d.len;
          const tailDY = -d.len;
          const tailX = d.x + tailDX;
          const tailY = d.y + tailDY;

          const headA = d.alpha * rainStrength;
          if (headA > 0.02) {
            // gradient: bright at head, transparent at tail → looks like motion blur
            const grad = ctx.createLinearGradient(d.x, d.y, tailX, tailY);
            const { r, g, b } = baseColor;
            grad.addColorStop(0, `rgba(${r},${g},${b},${headA.toFixed(3)})`);
            grad.addColorStop(0.45, `rgba(${r},${g},${b},${(headA * 0.4).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = d.width;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(d.x, d.y);
            ctx.stroke();
          }

          if (d.y > height) {
            // splash only for near drops in active rain
            if (d.layer === 1 && rainStrength > 0.3 && Math.random() < 0.4) {
              splashes.push({
                x: d.x,
                y: height - 2 - Math.random() * 4,
                age: 0,
                maxAge: 8 + Math.random() * 6,
              });
            }
            if (p.rain.enabled && rainStrength > 0.1) {
              drops[i] = spawnDrop();
              drops[i].y = -Math.random() * 40;
            } else {
              drops.splice(i, 1);
            }
          }
        }
      }

      // ── splashes ───────────────────────────────────────────────────────
      if (splashes.length > 0) {
        const { r, g, b } = baseColor;
        ctx.lineCap = "round";
        for (let i = splashes.length - 1; i >= 0; i--) {
          const s = splashes[i];
          s.age++;
          const t = s.age / s.maxAge;
          if (t >= 1) {
            splashes.splice(i, 1);
            continue;
          }
          const radius = 1 + t * 4;
          const a = (1 - t) * 0.55 * rainStrength;
          ctx.strokeStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          // upper half-arc — looks like water rebound
          ctx.arc(s.x, s.y, radius, Math.PI, 2 * Math.PI);
          ctx.stroke();
        }
      }

      // ── lightning ──────────────────────────────────────────────────────
      if (p.lightning.enabled) {
        const now = performance.now();
        if (
          now - lastBoltAt > BOLT_COOLDOWN_MS &&
          Math.random() < p.lightning.probability
        ) {
          bolts.push(makeBolt());
          lastBoltAt = now;
        }
      }

      if (bolts.length > 0) {
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          const col = p.lightning.color.replace(
            /rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/,
            (_m, r, g, b2) => `rgba(${r},${g},${b2},${(b.alpha * 0.85).toFixed(3)})`,
          );
          ctx.save();
          ctx.shadowBlur = 24;
          ctx.shadowColor = col;
          ctx.strokeStyle = col;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(b.points[0].x, b.points[0].y);
          for (let j = 1; j < b.points.length; j++) {
            ctx.lineTo(b.points[j].x, b.points[j].y);
          }
          ctx.stroke();
          ctx.lineWidth = 1.5;
          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255,255,255,${(b.alpha * 0.95).toFixed(3)})`;
          ctx.stroke();
          ctx.restore();

          if (b.alpha > 0.05) {
            const flashAlpha = b.alpha * 0.08;
            ctx.fillStyle = `rgba(255,250,220,${flashAlpha.toFixed(3)})`;
            ctx.fillRect(0, 0, width, height);
          }

          b.alpha *= 0.85;
          if (b.alpha < 0.02) bolts.splice(i, 1);
        }
      }
    };
    draw();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      }}
    />
  );
}
