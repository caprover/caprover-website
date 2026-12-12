"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

// Each strand is drawn twice along the same path. A short moving dash
// supplies the bright point without sampling the curve a second time.
function drawRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
) {
  ctx.clearRect(0, 0, width, height);
  const span = width / 2;
  const strands = width < 700 ? 60 : 110;
  ctx.save();
  ctx.translate(span, height / 2);
  ctx.globalCompositeOperation = "lighter";

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const tint = side < 0 ? "#26efb4" : "#35caff";
    const phase = time * 0.29 + side * 0.56;
    const amplitude = Math.min(height, span * 0.64);

    for (let i = 0; i < strands; i++) {
      const fraction = i / strands;
      const angle = fraction * Math.PI * 2;
      const sway = Math.sin(angle + phase);
      const curl = Math.cos(angle - phase * 0.6);
      const light = (Math.cos(angle * 3 + phase) + 1) / 2;

      ctx.beginPath();
      ctx.moveTo(0, amplitude * 0.09 * (fraction - 0.5));
      ctx.bezierCurveTo(
        span * 0.32,
        amplitude * (0.52 * sway + 0.12 * (fraction - 0.5)),
        span * 0.66,
        amplitude * (0.48 * Math.cos(angle + phase * 0.8) - 0.14 * curl),
        span + 1,
        amplitude * (0.72 * (fraction - 0.5) - 0.15 * sway),
      );
      ctx.strokeStyle = tint;
      ctx.lineWidth = 0.52 + 0.3 * light;
      ctx.globalAlpha = 0.1 + 0.21 * light;
      ctx.stroke();

      const distance = (i * 0.618 + time * (0.065 + fraction * 0.05)) % 1;
      ctx.setLineDash([1 + 10 * light ** 4, span * 2]);
      ctx.lineDashOffset = -span * (1 - distance);
      ctx.strokeStyle = side < 0 ? "#a0ffe2" : "#a1edff";
      ctx.globalAlpha = 0.36 + 0.6 * light;
      ctx.lineWidth = 0.7 + fraction;
      ctx.stroke();
      if (i % 5 === 0) {
        ctx.globalAlpha = 0.085;
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.lineCap = "butt";
      }
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // A repeatable scatter keeps the stars in place when the canvas resizes.
  for (let i = 0; i < width / 3; i++) {
    const x = (((i * 0.75487766) % 1) - 0.5) * width;
    const y = (((i * 0.56984029) % 1) - 0.5) * height;
    ctx.fillStyle = x < 0 ? "#65ffcb" : "#78dbff";
    ctx.globalAlpha = 0.26 + 0.25 * Math.sin(i * 13 + time);
    ctx.fillRect(x, y, 1.5, 1.5);
    if (i % 11 === 0) {
      ctx.globalAlpha *= 0.25;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function FluxRibbon({ mark }: { mark?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let frame = 0;
    let previous = 0;
    let width = 0;
    let height = 0;

    const animate = (now: number) => {
      if (now - previous >= 32) {
        drawRibbon(ctx, width, height, now / 1000);
        previous = now;
      }
      frame = requestAnimationFrame(animate);
    };

    const refresh = () => {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden) return;
      if (motion.matches) drawRibbon(ctx, width, height, 0);
      else frame = requestAnimationFrame(animate);
    };

    const resize = new ResizeObserver(([entry]) => {
      const scale = Math.min(window.devicePixelRatio, 2);
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      element.width = Math.round(width * scale);
      element.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawRibbon(ctx, width, height, 0);
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });

    resize.observe(element);
    intersection.observe(element);
    motion.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      intersection.disconnect();
      motion.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return (
    <div className="flux-ribbon" aria-hidden="true">
      <canvas ref={canvas} />
      {mark && (
        <Image
          unoptimized
          loading="eager"
          src={mark}
          alt=""
          width={96}
          height={144}
        />
      )}
    </div>
  );
}
