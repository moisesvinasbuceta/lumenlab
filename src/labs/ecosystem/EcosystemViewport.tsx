import { useEffect, useRef } from 'react';
import type { LabViewportProps } from '../../core/types';
import {
  EcosystemEngine,
  type EcosystemMetrics,
  type EcosystemParams,
} from './engine';

export default function EcosystemViewport({
  params,
  running,
  speed,
  command,
  onMetrics,
}: LabViewportProps<EcosystemParams, EcosystemMetrics>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EcosystemEngine | null>(null);
  const paramsRef = useRef(params);
  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  const onMetricsRef = useRef(onMetrics);
  const lastSceneRef = useRef(params.scene);
  const paintingRef = useRef(false);

  useEffect(() => {
    paramsRef.current = params;
    runningRef.current = running;
    speedRef.current = speed;
    onMetricsRef.current = onMetrics;
  }, [params, running, speed, onMetrics]);

  useEffect(() => {
    if (engineRef.current && lastSceneRef.current !== params.scene) {
      lastSceneRef.current = params.scene;
      engineRef.current.loadScene(params.scene, params.seed);
      onMetricsRef.current(engineRef.current.getMetrics());
    }
  }, [params.scene, params.seed]);

  useEffect(() => {
    if (!command || !engineRef.current) return;
    if (command.name === 'reset') {
      engineRef.current.loadScene(paramsRef.current.scene, paramsRef.current.seed);
      onMetricsRef.current(engineRef.current.getMetrics());
    } else if (command.name === 'drought') {
      engineRef.current.triggerDrought();
    } else if (command.name === 'bloom') {
      engineRef.current.triggerBloom();
    }
  }, [command]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new EcosystemEngine();
    engine.loadScene(paramsRef.current.scene, paramsRef.current.seed);
    engineRef.current = engine;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastMetricEmit = 0;
    let accumulator = 0;

    const loop = (now: number) => {
      const rect = container.getBoundingClientRect();
      if (runningRef.current) {
        accumulator += speedRef.current;
        const steps = Math.floor(accumulator);
        if (steps > 0) {
          accumulator -= steps;
          engine.step(paramsRef.current, Math.min(steps, 4));
        }
      }

      engine.render(ctx, rect.width, rect.height);

      if (now - lastMetricEmit > 110) {
        lastMetricEmit = now;
        onMetricsRef.current(engine.getMetrics());
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      engineRef.current = null;
    };
  }, []);

  const applyBrush = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!engineRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    engineRef.current.paintBrush(nx, ny, paramsRef.current.tool);
  };

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <canvas
        ref={canvasRef}
        id="ecosystem-canvas"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          paintingRef.current = true;
          applyBrush(e);
        }}
        onPointerMove={(e) => {
          if (paintingRef.current) applyBrush(e);
        }}
        onPointerUp={() => {
          paintingRef.current = false;
        }}
        onPointerCancel={() => {
          paintingRef.current = false;
        }}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: 'crosshair',
          touchAction: 'none',
        }}
      />
    </div>
  );
}
