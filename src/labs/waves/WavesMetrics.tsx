import type { LabMetricsProps } from '../../core/types';
import type { WavesMetrics, WavesParams } from './engine';

export function WavesMetricsPanel({
  params,
  metrics,
}: LabMetricsProps<WavesParams, WavesMetrics>) {
  const waveform = metrics?.waveform ?? [];
  const width = 280;
  const height = 92;
  const midY = height / 2;

  const points = waveform
    .map((v, i) => {
      const x = (i / Math.max(1, waveform.length - 1)) * width;
      const y = midY - Math.max(-1, Math.min(1, v * 0.7)) * (midY - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <>
      <div className="panel-section">
        <p className="section-label">Telemetría del campo</p>
        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Frecuencia</span>
            <span className="kpi-value">{params.frequency.toFixed(1)} Hz</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Amplitud RMS sonda</span>
            <span className="kpi-value">
              {metrics ? metrics.probeRms.toFixed(2) : '0.00'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Longitud de onda (λ)</span>
            <span className="kpi-value">
              {metrics ? `${metrics.wavelengthPx.toFixed(1)} u` : '—'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Energía del tanque</span>
            <span className="kpi-value">
              {metrics ? metrics.fieldEnergy.toFixed(0) : '0'}
            </span>
          </div>
        </div>
      </div>

      <div className="panel-section">
        <div className="chart-box">
          <div className="chart-header">
            <span className="chart-title">Osciloscopio en sonda</span>
            <span className="tabular" style={{ fontSize: 11, color: '#FBBF24' }}>
              {metrics
                ? `(${Math.round(metrics.probeX * 100)}%, ${Math.round(metrics.probeY * 100)}%)`
                : ''}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: '100%', height: 96, display: 'block' }}
            aria-label="Forma de onda registrada en la sonda"
          >
            <line
              x1={0}
              y1={midY}
              x2={width}
              y2={midY}
              stroke="rgba(148,163,184,0.22)"
              strokeDasharray="3 4"
            />
            {points && (
              <polyline
                fill="none"
                stroke="#38BDF8"
                strokeWidth={2}
                strokeLinejoin="round"
                points={points}
              />
            )}
          </svg>
          <p className="control-hint">
            Arrastra el marcador amarillo <strong>SONDA</strong> en el lienzo para medir
            nodos de interferencia destructiva frente a crestas constructivas.
          </p>
        </div>
      </div>
    </>
  );
}
