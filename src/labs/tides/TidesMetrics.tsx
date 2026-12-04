import type { LabMetricsProps } from '../../core/types';
import { computeTideHeightM, TIDAL_PERIOD_HOURS } from './engine';
import { POLLUTANT_SPECS, type TidesMetrics, type TidesParams } from './types';

export function TidesMetricsPanel({
  params,
  metrics,
}: LabMetricsProps<TidesParams, TidesMetrics>) {
  const history = metrics?.history ?? [];
  const hours = metrics?.hoursElapsed ?? 0;
  const spec = POLLUTANT_SPECS[params.pollutant];

  // 24-hour astronomical tide curve window centered around current hour
  const tideW = 280;
  const tideH = 84;
  const startH = Math.max(0, Math.floor(hours / 6) * 6 - 6);
  const windowHours = 24;
  const maxAmp = Math.max(2.2, params.tidalRange * 0.55);

  const tideCurvePts: string[] = [];
  for (let i = 0; i <= 72; i++) {
    const t = startH + (i / 72) * windowHours;
    const hVal = computeTideHeightM(t, params.tidalRange);
    const x = (i / 72) * tideW;
    const y = tideH / 2 - (hVal / maxAmp) * (tideH / 2 - 8);
    tideCurvePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const curX = Math.max(0, Math.min(tideW, ((hours - startH) / windowHours) * tideW));
  const curY =
    tideH / 2 -
    ((metrics?.tideHeightM ?? 0) / maxAmp) * (tideH / 2 - 8);

  // Pollutant mass budget evolution over hours
  const massW = 280;
  const massH = 100;
  const waterPts = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * massW;
      const y = massH - 8 - (pt.inWaterPct / 100) * (massH - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const strandPts = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * massW;
      const y = massH - 8 - (pt.strandedPct / 100) * (massH - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const lostPts = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * massW;
      const y = massH - 8 - (pt.decayedPct / 100) * (massH - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <>
      <div className="panel-section">
        <p className="section-label">Estado oceanográfico</p>
        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Tiempo transcurrido</span>
            <span className="kpi-value">{hours.toFixed(1)} h</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Marea ({metrics?.tidePhaseLabel ?? '—'})</span>
            <span className="kpi-value" style={{ color: '#2DD4BF' }}>
              {metrics
                ? `${metrics.tideHeightM >= 0 ? '+' : ''}${metrics.tideHeightM.toFixed(2)} m`
                : '0.00 m'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Área afectada</span>
            <span className="kpi-value">
              {metrics ? `${metrics.affectedAreaKm2.toFixed(2)} km²` : '0.00 km²'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Varado en costa</span>
            <span className="kpi-value" style={{ color: '#FB923C' }}>
              {metrics ? `${metrics.strandedPct.toFixed(0)}%` : '0%'}
            </span>
          </div>
        </div>
      </div>

      <div className="panel-section">
        <div className="chart-box">
          <div className="chart-header">
            <span className="chart-title">Curva de marea M2 (T = {TIDAL_PERIOD_HOURS} h)</span>
            <span className="tabular" style={{ fontSize: 11, color: '#94A3B8' }}>
              v_max {metrics ? `${metrics.maxCurrentMs.toFixed(2)} m/s` : '—'}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${tideW} ${tideH}`}
            style={{ width: '100%', height: 86, display: 'block' }}
            aria-label="Curva astronómica de marea atlántica"
          >
            <line
              x1={0}
              y1={tideH / 2}
              x2={tideW}
              y2={tideH / 2}
              stroke="rgba(148,163,184,0.22)"
              strokeDasharray="3 4"
            />
            <polyline
              fill="none"
              stroke="#2DD4BF"
              strokeWidth={2}
              points={tideCurvePts.join(' ')}
            />
            <circle cx={curX} cy={curY} r={4} fill="#F1F5F9" />
          </svg>
        </div>
      </div>

      <div className="panel-section">
        <div className="chart-box">
          <div className="chart-header">
            <span className="chart-title">Balance de masa del vertido (%)</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#F59E0B' }} />
                Agua
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#F87171' }} />
                Costa
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: '#64748B' }} />
                Evac./Degr.
              </span>
            </div>
          </div>
          <svg
            viewBox={`0 0 ${massW} ${massH}`}
            style={{ width: '100%', height: 102, display: 'block' }}
            aria-label="Evolución porcentual del contaminante en agua, varado y evacuado"
          >
            {lostPts && (
              <polyline
                fill="none"
                stroke="#64748B"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                points={lostPts}
              />
            )}
            {waterPts && (
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth={2}
                strokeLinejoin="round"
                points={waterPts}
              />
            )}
            {strandPts && (
              <polyline
                fill="none"
                stroke="#F87171"
                strokeWidth={2}
                strokeLinejoin="round"
                points={strandPts}
              />
            )}
          </svg>
          <p className="control-hint">
            <strong>Modelo:</strong> Advección-Difusión-Reacción 2D (
            <code>∂C/∂t + u·∇C = D∇²C − kC</code>) · {spec.label} (t½ ={' '}
            {spec.halfLifeHours > 1000 ? '∞' : `${spec.halfLifeHours} h`}).
          </p>
        </div>
      </div>
    </>
  );
}
