import type { LabMetricsProps } from '../../core/types';
import type { EcosystemMetrics, EcosystemParams } from './engine';

export function EcosystemMetricsPanel({
  metrics,
}: LabMetricsProps<EcosystemParams, EcosystemMetrics>) {
  const history = metrics?.history ?? [];
  const w = 280;
  const h = 104;

  const maxPop = Math.max(
    60,
    ...history.map((p) => Math.max(p.prey, p.predators * 2.5)),
  );

  const preyPath = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * w;
      const y = h - 8 - (pt.prey / maxPop) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const predPath = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * w;
      const y = h - 8 - ((pt.predators * 2.5) / maxPop) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const vegPath = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * w;
      const y = h - 8 - (pt.vegetation / 100) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  // Phase space trajectory (Prey X vs Predators Y)
  const phaseW = 280;
  const phaseH = 108;
  const maxPrey = Math.max(80, ...history.map((p) => p.prey));
  const maxPred = Math.max(30, ...history.map((p) => p.predators));

  const phasePoints = history
    .map((pt) => {
      const x = 14 + (pt.prey / maxPrey) * (phaseW - 24);
      const y = phaseH - 14 - (pt.predators / maxPred) * (phaseH - 24);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const lastPt = history[history.length - 1];
  const lastX = lastPt ? 14 + (lastPt.prey / maxPrey) * (phaseW - 24) : 14;
  const lastY = lastPt ? phaseH - 14 - (lastPt.predators / maxPred) * (phaseH - 24) : phaseH - 14;

  return (
    <>
      <div className="panel-section">
        <p className="section-label">Censo en tiempo real</p>
        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Presas</span>
            <span className="kpi-value" style={{ color: '#34D399' }}>
              {metrics?.preyCount ?? 0}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Depredadores</span>
            <span className="kpi-value" style={{ color: '#F59E0B' }}>
              {metrics?.predatorCount ?? 0}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Biomasa vegetal</span>
            <span className="kpi-value">
              {metrics ? `${metrics.vegetationPct.toFixed(0)}%` : '0%'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Velocidad evolutiva</span>
            <span className="kpi-value">
              {metrics && metrics.avgPreySpeed > 0
                ? `${metrics.avgPreySpeed.toFixed(2)}x`
                : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="panel-section">
        <div className="chart-box">
          <div className="chart-header">
            <span className="chart-title">Dinámica poblacional</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#34D399' }} />
                Presas
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#F59E0B' }} />
                Depred. (×2.5)
              </span>
            </div>
          </div>
          <svg
            viewBox={`0 0 ${w} ${h}`}
            style={{ width: '100%', height: 108, display: 'block' }}
            aria-label="Evolución de presas y depredadores"
          >
            {vegPath && (
              <polyline
                fill="none"
                stroke="rgba(52, 211, 153, 0.24)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
                points={vegPath}
              />
            )}
            {preyPath && (
              <polyline
                fill="none"
                stroke="#34D399"
                strokeWidth={2}
                strokeLinejoin="round"
                points={preyPath}
              />
            )}
            {predPath && (
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth={2}
                strokeLinejoin="round"
                points={predPath}
              />
            )}
          </svg>
        </div>
      </div>

      <div className="panel-section">
        <div className="chart-box">
          <div className="chart-header">
            <span className="chart-title">Espacio de fases (Lotka-Volterra)</span>
            <span className="tabular" style={{ fontSize: 11, color: '#64748B' }}>
              t={metrics?.tick ?? 0}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${phaseW} ${phaseH}`}
            style={{ width: '100%', height: 112, display: 'block' }}
            aria-label="Trayectoria en espacio de fases de presas frente a depredadores"
          >
            <line
              x1={14}
              y1={phaseH - 14}
              x2={phaseW - 8}
              y2={phaseH - 14}
              stroke="rgba(148,163,184,0.2)"
            />
            <line
              x1={14}
              y1={8}
              x2={14}
              y2={phaseH - 14}
              stroke="rgba(148,163,184,0.2)"
            />
            {phasePoints && (
              <polyline
                fill="none"
                stroke="rgba(56, 189, 248, 0.72)"
                strokeWidth={1.7}
                strokeLinejoin="round"
                points={phasePoints}
              />
            )}
            {lastPt && (
              <circle cx={lastX} cy={lastY} r={3.8} fill="#F1F5F9" />
            )}
          </svg>
          <p className="control-hint">
            Eje X: presas · Eje Y: depredadores. Los ciclos cerrados indican coexistencia oscilatoria estable.
          </p>
        </div>
      </div>
    </>
  );
}
