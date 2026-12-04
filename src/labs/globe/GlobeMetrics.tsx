import type { LabMetricsProps } from '../../core/types';
import { formatDayOfYear } from './cities';
import type { GlobeMetrics, GlobeParams } from './types';

export function GlobeMetricsPanel({
  params,
  metrics,
  onCommand,
}: LabMetricsProps<GlobeParams, GlobeMetrics>) {
  return (
    <>
      <div className="panel-section">
        <p className="section-label">Balance planetario</p>
        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Tierra emergida</span>
            <span className="kpi-value">
              {metrics ? `${metrics.landPercent.toFixed(1)}%` : '—'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Océano</span>
            <span className="kpi-value" style={{ color: '#60A5FA' }}>
              {metrics ? `${metrics.oceanPercent.toFixed(1)}%` : '—'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Luz a 40° N ({formatDayOfYear(params.dayOfYear)})</span>
            <span className="kpi-value">
              {metrics ? `${metrics.daylightNorth40.toFixed(1)} h` : '—'}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Luz Círculo Polar</span>
            <span className="kpi-value">
              {metrics ? `${metrics.daylightNorth66.toFixed(1)} h` : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="panel-section">
        <div className="chart-header">
          <p className="section-label">Ciudades costeras (clic para volar)</p>
          <span className="tabular" style={{ fontSize: 11, color: '#94A3B8' }}>
            {metrics ? `${metrics.submergedCities} sumergidas` : ''}
          </span>
        </div>

        <div className="city-list">
          {(metrics?.cities ?? []).map((city) => {
            const statusLabel =
              city.status === 'submerged'
                ? 'Sumergida'
                : city.status === 'risk'
                  ? 'En riesgo'
                  : `+${city.marginM.toFixed(0)} m`;
            const statusClass =
              city.status === 'submerged'
                ? 'status-tag status-submerged'
                : city.status === 'risk'
                  ? 'status-tag status-risk'
                  : 'status-tag status-safe';

            return (
              <button
                key={city.id}
                type="button"
                className="city-row"
                onClick={() => onCommand('fly-city', { lat: city.lat, lon: city.lon })}
              >
                <div>
                  <div className="city-name">
                    {city.name} <span style={{ color: '#64748B', fontWeight: 400 }}>{city.country}</span>
                  </div>
                  <div className="city-meta">Cota base: {city.elevationM} m</div>
                </div>
                <span className={statusClass}>{statusLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
