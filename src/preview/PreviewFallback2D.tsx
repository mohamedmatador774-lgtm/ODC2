import React, { useEffect, useRef } from 'react';
import { DesignSpec } from '../types';
import { drawBuiltInGraphic } from './proceduralTextures';

interface PreviewFallback2DProps {
  spec: DesignSpec;
  height?: string;
  viewSide?: 'front' | 'back';
  canvasRefOut?: React.MutableRefObject<HTMLCanvasElement | null>;
}

/** Crisp 2D studio-shaded canvas fallback when WebGL is unavailable in the browser. */
export const PreviewFallback2D: React.FC<PreviewFallback2DProps> = ({
  spec,
  height = '280px',
  viewSide = 'front',
  canvasRefOut,
}) => {
  const localRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = localRef.current;
    if (!canvas) return;
    if (canvasRefOut) canvasRefOut.current = canvas;

    const w = 800;
    const h = 640;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(0, 0, w, h);

    // Soft studio contact shadow
    const shadow = ctx.createRadialGradient(w * 0.5, h * 0.82, 12, w * 0.5, h * 0.82, 190);
    shadow.addColorStop(0, 'rgba(38, 30, 26, 0.24)');
    shadow.addColorStop(1, 'rgba(38, 30, 26, 0)');
    ctx.save();
    ctx.scale(1, 0.24);
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(w * 0.5, (h * 0.82) / 0.24, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (spec.category === 'tshirt') {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.45);
      ctx.fillStyle = spec.color;
      ctx.strokeStyle = 'rgba(45,45,45,0.18)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-82, -175);
      ctx.lineTo(-165, -142);
      ctx.lineTo(-225, -52);
      ctx.lineTo(-168, -12);
      ctx.lineTo(-132, -68);
      ctx.lineTo(-132, 175);
      ctx.lineTo(132, 175);
      ctx.lineTo(132, -68);
      ctx.lineTo(168, -12);
      ctx.lineTo(225, -52);
      ctx.lineTo(165, -142);
      ctx.lineTo(82, -175);
      ctx.quadraticCurveTo(0, viewSide === 'front' ? -132 : -162, -82, -175);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const showArt =
        (viewSide === 'front' && spec.placement !== 'back') ||
        (viewSide === 'back' && spec.placement === 'back');

      if (showArt) {
        const ink = spec.lines[0]?.color || '#FFFFFF';
        if (spec.graphic !== 'none') {
          drawBuiltInGraphic(ctx, spec.graphic, 0, -48, 38, ink);
        }
        spec.lines.forEach((ln, idx) => {
          ctx.fillStyle = ln.color;
          ctx.font = `800 ${Math.round(28 * ln.size)}px "Manrope", "Cairo", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(ln.text, 0, (spec.graphic !== 'none' ? 18 : -10) + idx * 34);
        });
      }
      ctx.restore();
    } else if (spec.category === 'cnc') {
      const grad = ctx.createLinearGradient(w * 0.3, h * 0.25, w * 0.7, h * 0.7);
      grad.addColorStop(0, spec.finish === 'anodized-burgundy' ? '#9C1B40' : '#F3F6F9');
      grad.addColorStop(0.5, spec.finish === 'anodized-burgundy' ? '#7A0F2E' : '#C6CFD8');
      grad.addColorStop(1, spec.finish === 'anodized-black' ? '#1A1C20' : '#8E99A4');

      ctx.fillStyle = grad;
      ctx.strokeStyle = '#7A0F2E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.46, 138, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#7A0F2E';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.46, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FAF7F2';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.46, 38, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = spec.color;
      ctx.strokeStyle = '#7A0F2E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(w * 0.32, h * 0.3, w * 0.36, h * 0.34, 22);
      ctx.fill();
      ctx.stroke();
    }
  }, [spec, viewSide, canvasRefOut]);

  return (
    <canvas
      ref={localRef}
      className="w-full object-contain bg-canvas"
      style={{ height }}
      aria-label="2D shaded concept preview"
    />
  );
};
