import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { LABS } from '../core/registry';
import type { LabId } from '../core/types';

type LandingPageProps = {
  onOpenLab: (id: LabId) => void;
};

function LabLivePreview({ labId }: { labId: LabId }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 360;
    const h = 225;
    canvas.width = w;
    canvas.height = h;

    let rafId = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = 0;

    // Pre-seeded particles for ecosystem preview
    const agents = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 73) % w),
      y: ((i * 47) % h),
      angle: (i * 1.7) % (Math.PI * 2),
      pred: i >= 26,
    }));

    const drawWaves = (time: number) => {
      ctx.fillStyle = '#070B12';
      ctx.fillRect(0, 0, w, h);

      const s1x = w * 0.34;
      const s1y = h * 0.36;
      const s2x = w * 0.34;
      const s2y = h * 0.64;

      // Subtle double-source interference rings
      for (let r = 10; r < 340; r += 16) {
        const radius = r + ((time * 28) % 16);
        const alpha = Math.max(0, 0.38 - radius / 420);

        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.arc(s1x, s1y, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(s2x, s2y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Emitters
      for (const [ex, ey] of [[s1x, s1y], [s2x, s2y]]) {
        ctx.beginPath();
        ctx.arc(ex, ey, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#E0F2FE';
        ctx.fill();
      }

      // Probe reticle
      const px = w * 0.76;
      const py = h * 0.5;
      const amp = Math.sin(time * 4.2) * 5;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(px, py, 10 + Math.abs(amp), 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - 6, py);
      ctx.lineTo(px + 6, py);
      ctx.moveTo(px, py - 6);
      ctx.lineTo(px, py + 6);
      ctx.stroke();
    };

    const drawEcosystem = (time: number) => {
      ctx.fillStyle = '#081214';
      ctx.fillRect(0, 0, w, h);

      // Soft vegetation patches
      const patchGrad1 = ctx.createRadialGradient(w * 0.3, h * 0.45, 10, w * 0.3, h * 0.45, 130);
      patchGrad1.addColorStop(0, 'rgba(52, 211, 153, 0.16)');
      patchGrad1.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = patchGrad1;
      ctx.fillRect(0, 0, w, h);

      const patchGrad2 = ctx.createRadialGradient(w * 0.72, h * 0.55, 8, w * 0.72, h * 0.55, 110);
      patchGrad2.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
      patchGrad2.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = patchGrad2;
      ctx.fillRect(0, 0, w, h);

      for (const a of agents) {
        if (!reduced) {
          a.angle += Math.sin(time * 1.4 + a.x * 0.02) * 0.03;
          const spd = a.pred ? 1.15 : 0.85;
          a.x = (a.x + Math.cos(a.angle) * spd + w) % w;
          a.y = (a.y + Math.sin(a.angle) * spd + h) % h;
        }
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        if (a.pred) {
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-4, -3.5);
          ctx.lineTo(-2, 0);
          ctx.lineTo(-4, 3.5);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#34D399';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.2, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const drawGlobe = (time: number) => {
      ctx.fillStyle = '#060A11';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.52;
      const r = 74;

      // Atmosphere halo
      const halo = ctx.createRadialGradient(cx - 18, cy - 16, r * 0.72, cx, cy, r * 1.32);
      halo.addColorStop(0, 'rgba(96, 165, 250, 0.22)');
      halo.addColorStop(0.65, 'rgba(56, 189, 248, 0.08)');
      halo.addColorStop(1, 'rgba(6, 10, 17, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.32, 0, Math.PI * 2);
      ctx.fill();

      // Sphere base
      const sphereGrad = ctx.createRadialGradient(cx - 26, cy - 22, 12, cx, cy, r);
      sphereGrad.addColorStop(0, '#1D4E89');
      sphereGrad.addColorStop(0.55, '#0C2544');
      sphereGrad.addColorStop(1, '#06101E');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      // Rotating meridians
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const phase = ((i / 6) * Math.PI + time * 0.25) % Math.PI;
        const rx = Math.abs(Math.cos(phase)) * r;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Dynamic Tropic & Polar parallels
      const tiltOffset = Math.sin(time * 0.45) * 14 + 26;
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - tiltOffset);
      ctx.lineTo(cx + r, cy - tiltOffset);
      ctx.moveTo(cx - r, cy + tiltOffset);
      ctx.lineTo(cx + r, cy + tiltOffset);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(96, 165, 250, 0.65)';
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - (r - tiltOffset * 0.72));
      ctx.lineTo(cx + r, cy - (r - tiltOffset * 0.72));
      ctx.moveTo(cx - r, cy + (r - tiltOffset * 0.72));
      ctx.lineTo(cx + r, cy + (r - tiltOffset * 0.72));
      ctx.stroke();

      // Subtle night shadow crescent
      const shadowGrad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
      shadowGrad.addColorStop(0, 'rgba(0,0,0,0)');
      shadowGrad.addColorStop(0.58, 'rgba(0,0,0,0.08)');
      shadowGrad.addColorStop(0.84, 'rgba(3,6,12,0.72)');
      shadowGrad.addColorStop(1, 'rgba(3,6,12,0.88)');
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();

      // Axis rod
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 12);
      ctx.lineTo(cx, cy - r);
      ctx.moveTo(cx, cy + r);
      ctx.lineTo(cx, cy + r + 12);
      ctx.stroke();
    };

    const drawTides = (time: number) => {
      ctx.fillStyle = '#071828';
      ctx.fillRect(0, 0, w, h);

      // Animated rising/falling intertidal band & Atlantic ria coastline
      const tideShift = Math.sin(time * 0.9) * 10;

      // North coastline
      ctx.fillStyle = '#1E2F29';
      ctx.beginPath();
      ctx.moveTo(w * 0.24, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h * 0.42);
      ctx.quadraticCurveTo(w * 0.56, h * 0.34, w * 0.24, 0);
      ctx.closePath();
      ctx.fill();

      // South coastline
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h);
      ctx.lineTo(w, h);
      ctx.lineTo(w, h * 0.58);
      ctx.quadraticCurveTo(w * 0.56, h * 0.68, w * 0.26, h);
      ctx.closePath();
      ctx.fill();

      // Intertidal shoreline glow oscillating with tide
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.38)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.26 + tideShift * 0.4, h * 0.04);
      ctx.quadraticCurveTo(w * 0.56, h * 0.35 + tideShift * 0.45, w, h * 0.43);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w * 0.28 + tideShift * 0.4, h * 0.96);
      ctx.quadraticCurveTo(w * 0.56, h * 0.66 - tideShift * 0.45, w, h * 0.57);
      ctx.stroke();

      // Barrier islands at ria mouth
      ctx.fillStyle = '#253830';
      ctx.beginPath();
      ctx.ellipse(w * 0.27, h * 0.36, 7, 16, 0.2, 0, Math.PI * 2);
      ctx.ellipse(w * 0.29, h * 0.63, 6, 13, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Pollutant plume advecting in and out with tide
      const plumeX = w * 0.48 + Math.sin(time * 0.9) * 52;
      const plumeY = h * 0.51 + Math.cos(time * 0.7) * 8;
      const plumeGrad = ctx.createRadialGradient(plumeX, plumeY, 4, plumeX, plumeY, 46);
      plumeGrad.addColorStop(0, 'rgba(251, 146, 60, 0.92)');
      plumeGrad.addColorStop(0.5, 'rgba(234, 88, 12, 0.45)');
      plumeGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = plumeGrad;
      ctx.beginPath();
      ctx.ellipse(plumeX, plumeY, 46, 22, -0.12, 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = () => {
      if (labId === 'waves') drawWaves(t);
      else if (labId === 'ecosystem') drawEcosystem(t);
      else if (labId === 'globe') drawGlobe(t);
      else drawTides(t);

      if (!reduced) {
        t += 0.018;
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();
    return () => cancelAnimationFrame(rafId);
  }, [labId]);

  return <canvas ref={canvasRef} aria-hidden="true" />;
}

export function LandingPage({ onOpenLab }: LandingPageProps) {
  return (
    <div className="landing">
      <header className="landing-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <circle cx="7" cy="7" r="5.2" stroke="#38BDF8" strokeWidth="1.4" />
              <circle cx="7" cy="7" r="2" fill="#F1F5F9" />
            </svg>
          </span>
          <span>LumenLab</span>
        </div>

        <div className="landing-meta">
          <span className="tabular">{LABS.length} módulos activos</span>
          <button
            type="button"
            id="hero-quick-start"
            className="btn btn-primary"
            onClick={() => onOpenLab('tides')}
          >
            Entrar al laboratorio
          </button>
        </div>
      </header>

      <main className="landing-main">
        <section className="hero">
          <span className="hero-eyebrow">Plataforma de ciencia e ingeniería interactiva</span>
          <h1 className="hero-title">
            Entiende fenómenos complejos manipulándolos en tiempo real.
          </h1>
          <p className="hero-subtitle">
            Cuatro laboratorios interactivos sobre una arquitectura modular: física de
            ondas con audio, dinámica de ecosistemas, globo 3D con shaders y dispersión
            de vertidos en mareas atlánticas (EDP de advección-difusión).
          </p>
        </section>

        <section className="lab-grid" aria-label="Galería de laboratorios">
          {LABS.map((lab) => (
            <button
              key={lab.id}
              id={`open-lab-${lab.id}`}
              type="button"
              className="lab-card"
              onClick={() => onOpenLab(lab.id)}
            >
              <div className="lab-card-preview">
                <LabLivePreview labId={lab.id} />
                <span className="lab-card-index">{lab.indexLabel}</span>
              </div>

              <div className="lab-card-body">
                <span className="lab-card-category">
                  <span className="lab-dot" style={{ background: lab.accentColor }} />
                  {lab.category}
                </span>
                <h2 className="lab-card-title">{lab.title}</h2>
                <p className="lab-card-desc">{lab.tagline}</p>

                <div className="lab-card-footer">
                  <span className="tabular" style={{ fontSize: 12, color: '#64748B' }}>
                    {lab.presets.length} experimentos guiados
                  </span>
                  <span className="lab-card-cta">
                    Abrir <ArrowRight size={14} />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </section>

        <section className="landing-capabilities" aria-label="Capacidades de la plataforma">
          <div className="capability-item">
            <h3 className="capability-title">Motores desacoplados a 60 fps</h3>
            <p className="capability-desc">
              Cada simulación corre fuera del árbol de render de React (Canvas 2D,
              partición espacial y Three.js con shaders GLSL cargados bajo demanda).
            </p>
          </div>
          <div className="capability-item">
            <h3 className="capability-title">Guías y telemetría sincronizada</h3>
            <p className="capability-desc">
              Osciloscopio acústico, espacio de fases Lotka-Volterra y balance de
              ciudades costeras actualizados mientras cambias cualquier variable.
            </p>
          </div>
          <div className="capability-item">
            <h3 className="capability-title">URL compartible y modo embed</h3>
            <p className="capability-desc">
              Cada configuración se serializa en la URL y genera un código iframe listo
              para incrustar en Notion, Moodle o artículos divulgativos.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
