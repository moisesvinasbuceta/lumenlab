import type { LabPreset } from '../core/types';

type GuidePanelProps = {
  presets: LabPreset<Record<string, unknown>>[];
  activePresetId: string | null;
  onSelectPreset: (preset: LabPreset<Record<string, unknown>>) => void;
};

export function GuidePanel({
  presets,
  activePresetId,
  onSelectPreset,
}: GuidePanelProps) {
  return (
    <div className="panel-section">
      <p className="section-label">Experimentos guiados</p>
      <div className="preset-list">
        {presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              id={`preset-${preset.id}`}
              type="button"
              className={`preset-card ${isActive ? 'is-active' : ''}`}
              onClick={() => onSelectPreset(preset)}
            >
              <div className="preset-title-row">
                <span className="preset-title">{preset.title}</span>
                <span className="preset-badge">{preset.badge}</span>
              </div>
              <p className="preset-desc">{preset.description}</p>
              <p className="preset-observe">
                <strong style={{ color: '#CBD5E1', fontWeight: 500 }}>Qué observar: </strong>
                {preset.observe}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
