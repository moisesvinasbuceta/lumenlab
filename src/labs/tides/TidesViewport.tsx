import { useEffect, useRef } from 'react';
import type { LabViewportProps } from '../../core/types';
import { TidesEngine } from './engine';
import type { TidesMetrics, TidesParams } from './types';

export default function TidesViewport({
  params,
  running,
  speed,
  command,
  onMetrics,
}: LabViewportProps<TidesParams, TidesMetrics>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TidesEngine | null>(null);
  const paramsRef = useRef(params);
  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  const onMetricsRef = useRef(onMetrics);
  const lastSceneRef = useRef(params.scene);
  const pointerDownRef = useRef(false);

  useEffect(() => {
    paramsRef.current = params;
    runningRef.current = running;
    speedRef.current = speed;
    onMetricsRef.current = onMetrics;
  }, [params, running, speed, onMetrics]);

  useEffect(() => {
    if (engineRef.current && lastSceneRef.current !== params.scene) {
      lastSceneRef.current = params.scene;
      engineRef.current.loadScene(params.scene);
      onMetricsRef.current(engineRef.current.getMetrics(params));
    }
  }, [params]);

  useEffect(() => {
    if (!command || !engineRef.current) return;
    if (command.name === 'reset') {
      engineRef.current.loadScene(paramsRef.current.scene);
      onMetricsRef.current(engineRef.current.getMetrics(paramsRef.current));
    } else if (command.name === 'clear-spill') {
      engineRef.current.clearPollutant();
      onMetricsRef.current(engineRef.current.getMetrics(paramsRef.current));
    } else if (command.name === 'clear-booms') {
      engineRef.current.clearBooms();
    } else if (command.name === 'advance-6h') {
      for (let i = 0; i < 120; i++) {
        engineRef.current.step(paramsRef.current, 0.05);
      }
      onMetricsRef.current(engineRef.current.getMetrics(paramsRef.current));
    }
  }, [command]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new TidesEngine(200, 126);
    engine.loadScene(paramsRef.current.scene);
    engineRef.current = engine;
    onMetricsRef.current(engine.getMetrics(paramsRef.current));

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

    const loop = (now: number) => {
      const rect = container.getBoundingClientRect();
      if (runningRef.current) {
        // ~1.5 simulated hours per ~1 second at 1x speed so a full 12.42h tide cycle takes ~8s
        const dtHours = 0.025 * speedRef.current;
        engine.step(paramsRef.current, dtHours);
      }

      engine.render(ctx, rect.width, rect.height, paramsRef.current);

      if (now - lastMetricEmit > 110) {
        lastMetricEmit = now;
        onMetricsRef.current(engine.getMetrics(paramsRef.current));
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

  const applyTool = (e: React.PointerEvent<HTMLCanvasElement>, isInitial: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const tool = paramsRef.current.tool;

    if (tool === 'spill') {
      engine.injectSpill(nx, ny, isInitial ? 2.2 : 0.75, isInitial ? 4.8 : 3.4);
    } else if (tool === 'leak') {
      engine.setLeak(nx, ny);
      if (isInitial) engine.injectSpill(nx, ny, 1.4, 3.2);
    } else if (tool === 'boom') {
      engine.paintBoom(nx, ny, false);
    } else if (tool === 'erase-boom') {
      engine.paintBoom(nx, ny, true);
    }
  };

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <canvas
        ref={canvasRef}
        id="tides-canvas"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerDownRef.current = true;
          applyTool(e, true);
        }}
        onPointerMove={(e) => {
          if (pointerDownRef.current) applyTool(e, false);
        }}
        onPointerUp={() => {
          pointerDownRef.current = false;
        }}
        onPointerCancel={() => {
          pointerDownRef.current = false;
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
