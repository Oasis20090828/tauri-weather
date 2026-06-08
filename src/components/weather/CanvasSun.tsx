import React, { useEffect, useRef } from "react";

interface SunLightEffectProps {
  size?: number;
  intensity?: number;
  style?: React.CSSProperties;
  className?: string;
}

export const SunLightEffect: React.FC<SunLightEffectProps> = ({
  size = 300,
  intensity = 0.8,
  style,
  className,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let angle = 0;

    const draw = () => {
      ctx.clearRect(0, 0, size, size);

      const centerX = size / 2;
      const centerY = size / 2;
      const time = Date.now() * 0.001;

      // 绘制多层光晕 - 外圈
      for (let i = 3; i > 0; i--) {
        const radius = size * 0.3 * i * intensity;
        const gradient = ctx.createRadialGradient(
          centerX,
          centerY,
          size * 0.08,
          centerX,
          centerY,
          radius
        );

        const alpha = (0.25 / i) * intensity;
        gradient.addColorStop(0, `rgba(255, 200, 50, ${alpha})`);
        gradient.addColorStop(0.4, `rgba(255, 180, 30, ${alpha * 0.6})`);
        gradient.addColorStop(0.7, `rgba(255, 150, 20, ${alpha * 0.2})`);
        gradient.addColorStop(1, "rgba(255, 150, 20, 0)");

        ctx.beginPath();
        ctx.arc(
          centerX,
          centerY,
          radius + Math.sin(time + i) * 5 * intensity,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // 绘制光线
      for (let i = 0; i < 12; i++) {
        const rayAngle = angle + (i * Math.PI * 2) / 12;
        const rayLength = size * 0.4 + Math.sin(time * 2 + i) * 10 * intensity;

        const gradient = ctx.createLinearGradient(
          centerX,
          centerY,
          centerX + Math.cos(rayAngle) * rayLength,
          centerY + Math.sin(rayAngle) * rayLength
        );

        gradient.addColorStop(0, `rgba(255, 220, 100, ${0.9 * intensity})`);
        gradient.addColorStop(0.3, `rgba(255, 200, 50, ${0.5 * intensity})`);
        gradient.addColorStop(0.6, `rgba(255, 180, 30, ${0.2 * intensity})`);
        gradient.addColorStop(1, "rgba(255, 180, 30, 0)");

        ctx.beginPath();
        ctx.moveTo(
          centerX + Math.cos(rayAngle - 0.08) * size * 0.12,
          centerY + Math.sin(rayAngle - 0.08) * size * 0.12
        );
        ctx.lineTo(
          centerX + Math.cos(rayAngle) * rayLength,
          centerY + Math.sin(rayAngle) * rayLength
        );
        ctx.lineTo(
          centerX + Math.cos(rayAngle + 0.08) * size * 0.12,
          centerY + Math.sin(rayAngle + 0.08) * size * 0.12
        );
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // 中心亮点
      const coreGradient = ctx.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        size * 0.15
      );
      coreGradient.addColorStop(0, "rgba(255, 255, 220, 1)");
      coreGradient.addColorStop(0.3, "rgba(255, 240, 150, 0.9)");
      coreGradient.addColorStop(0.6, `rgba(255, 200, 50, ${0.5 * intensity})`);
      coreGradient.addColorStop(1, "rgba(255, 150, 20, 0)");

      ctx.beginPath();
      ctx.arc(
        centerX,
        centerY,
        size * 0.15 + Math.sin(time * 3) * 3 * intensity,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = coreGradient;
      ctx.fill();

      angle += 0.003;
      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [size, intensity]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className}
      style={{
        display: "block",
        pointerEvents: "none",
        ...style,
      }}
    />
  );
};
