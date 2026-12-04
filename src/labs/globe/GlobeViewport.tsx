import { useEffect, useRef, useState } from 'react';
import type { LabViewportProps } from '../../core/types';
import { GlobeEngine, type GlobeMetrics, type GlobeParams } from './engine';

export default function GlobeViewport({
  params,
  running,
  speed,
  command,
  onMetrics,
}: LabViewportProps<GlobeParams, GlobeMetrics>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GlobeEngine | null>(null);
  const paramsRef = useRef(params);
  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  const onMetricsRef = useRef(onMetrics);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    paramsRef.current = params;
    runningRef.current = running;
    speedRef.current = speed;
    onMetricsRef.current = onMetrics;
  }, [params, running, speed, onMetrics]);

  useEffect(() => {
    if (!engineRef.current) return;
    onMetricsRef.current(engineRef.current.getMetrics(params));
  }, [params]);

  useEffect(() => {
    if (!command || !engineRef.current) return;
    if (command.name === 'reset') {
      engineRef.current.resetCamera();
    } else if (command.name === 'fly-city' && command.payload && typeof command.payload === 'object') {
      const { lat, lon } = command.payload as { lat: number; lon: number };
      engineRef.current.flyTo(lat, lon, 1.92);
    } else if (command.name === 'view-europe') {
      engineRef.current.flyTo(46, 6, 1.95);
    } else if (command.name === 'view-poles') {
      engineRef.current.flyTo(68, -20, 2.45);
    }
  }, [command]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let engine: GlobeEngine;
    try {
      const rect = container.getBoundingClientRect();
      engine = new GlobeEngine(canvas, Math.max(1, rect.width), Math.max(1, rect.height));
      engineRef.current = engine;
      onMetricsRef.current(engine.getMetrics(paramsRef.current));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo inicializar WebGL en este navegador.';
      queueMicrotask(() => setWebglError(msg));
      return;
    }

    const ro = new ResizeObserver(() => {
      const rect = container.getBoundingClientRect();
      engine.resize(rect.width, rect.height);
    });
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      engine.update(paramsRef.current, runningRef.current, speedRef.current, dtSec);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  if (webglError) {
    return (
      <div className="viewport-loading">
        <p style={{ margin: 0, color: '#F1F5F9', fontWeight: 500 }}>
          WebGL no disponible en este contexto
        </p>
        <p style={{ margin: 0, maxWidth: 360, textAlign: 'center' }}>{webglError}</p>
      </div>
    );
  }

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <canvas
        ref={canvasRef}
        id="globe-canvas"
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: 'grab',
        }}
      />
    </div>
  );
}
