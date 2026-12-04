import { useEffect, useRef } from 'react';
import type { LabViewportProps } from '../../core/types';
import { WaveAudioSynth } from './audio';
import { WavesEngine, type WavesMetrics, type WavesParams } from './engine';

export default function WavesViewport({
  params,
  running,
  speed,
  command,
  onMetrics,
}: LabViewportProps<WavesParams, WavesMetrics>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WavesEngine | null>(null);
  const audioRef = useRef<WaveAudioSynth | null>(null);
  const paramsRef = useRef(params);
  const runningRef = useRef(running);
  const speedRef = useRef(speed);
  const onMetricsRef = useRef(onMetrics);
  const lastSceneRef = useRef(params.scene);
  const dragModeRef = useRef<'none' | 'probe' | 'wall' | 'erase' | 'pulse'>('none');

  useEffect(() => {
    paramsRef.current = params;
    runningRef.current = running;
    speedRef.current = speed;
    onMetricsRef.current = onMetrics;
  }, [params, running, speed, onMetrics]);

  // Handle scene changes from params
  useEffect(() => {
    if (engineRef.current && lastSceneRef.current !== params.scene) {
      lastSceneRef.current = params.scene;
      engineRef.current.loadScene(params.scene);
    }
  }, [params.scene]);

  // Handle explicit commands (reset, clear-walls, pulse-center)
  useEffect(() => {
    if (!command || !engineRef.current) return;
    if (command.name === 'reset') {
      engineRef.current.loadScene(paramsRef.current.scene);
    } else if (command.name === 'clear-walls') {
      engineRef.current.clearWalls();
    } else if (command.name === 'pulse-center') {
      engineRef.current.injectPulse(0.5, 0.5, 2.2);
    }
  }, [command]);

  // Audio toggle management
  useEffect(() => {
    if (!audioRef.current) return;
    if (params.audioEnabled) {
      audioRef.current.enable();
    } else {
      audioRef.current.disable();
    }
  }, [params.audioEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new WavesEngine(224, 140);
    engine.loadScene(paramsRef.current.scene);
    engineRef.current = engine;

    const audio = new WaveAudioSynth();
    audioRef.current = audio;
    if (paramsRef.current.audioEnabled) {
      audio.enable();
    }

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
        const substeps = Math.max(1, Math.round(2 * speedRef.current));
        engine.step(paramsRef.current, substeps);
      }

      engine.render(ctx, rect.width, rect.height);

      if (now - lastMetricEmit > 85) {
        lastMetricEmit = now;
        const metrics = engine.getMetrics(paramsRef.current);
        onMetricsRef.current(metrics);
        audio.update(paramsRef.current.frequency, metrics.probeRms, runningRef.current);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      audio.dispose();
      audioRef.current = null;
      engineRef.current = null;
    };
  }, []);

  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: (e.clientX - rect.left) / Math.max(1, rect.width),
      ny: (e.clientY - rect.top) / Math.max(1, rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { nx, ny } = getNormalizedCoords(e);

    const distToProbe = Math.hypot(nx - engine.probeX, ny - engine.probeY);
    if (distToProbe < 0.045 || paramsRef.current.tool === 'probe') {
      dragModeRef.current = 'probe';
      engine.setProbe(nx, ny);
      return;
    }

    const tool = paramsRef.current.tool;
    if (tool === 'wall') {
      dragModeRef.current = 'wall';
      engine.paintWall(nx, ny, false);
    } else if (tool === 'erase') {
      dragModeRef.current = 'erase';
      engine.paintWall(nx, ny, true, 3.6);
    } else {
      dragModeRef.current = 'pulse';
      engine.injectPulse(nx, ny, 1.8);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || dragModeRef.current === 'none') return;
    const { nx, ny } = getNormalizedCoords(e);

    if (dragModeRef.current === 'probe') {
      engine.setProbe(nx, ny);
    } else if (dragModeRef.current === 'wall') {
      engine.paintWall(nx, ny, false);
    } else if (dragModeRef.current === 'erase') {
      engine.paintWall(nx, ny, true, 3.6);
    } else if (dragModeRef.current === 'pulse') {
      engine.injectPulse(nx, ny, 0.55);
    }
  };

  const handlePointerUp = () => {
    dragModeRef.current = 'none';
  };

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <canvas
        ref={canvasRef}
        id="waves-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: params.tool === 'probe' ? 'grab' : 'crosshair',
          touchAction: 'none',
        }}
      />
    </div>
  );
}
