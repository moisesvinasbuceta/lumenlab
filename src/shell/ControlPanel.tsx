import type { ControlSchema, LabAction } from '../core/types';

type ControlPanelProps = {
  controls: ControlSchema<Record<string, unknown>>[];
  actions?: LabAction[];
  params: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  onCommand: (command: string) => void;
};

export function ControlPanel({
  controls,
  actions,
  params,
  onChange,
  onCommand,
}: ControlPanelProps) {
  return (
    <>
      <div className="panel-section">
        <p className="section-label">Parámetros del experimento</p>
        {controls.map((ctrl) => {
          if (ctrl.type === 'segmented') {
            const current = String(params[ctrl.key] ?? '');
            return (
              <div className="control-group" key={ctrl.key}>
                <div className="control-header">
                  <span className="control-label">{ctrl.label}</span>
                </div>
                <div className="segmented" role="radiogroup" aria-label={ctrl.label}>
                  {ctrl.options.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      id={`ctrl-${ctrl.key}-${opt.value}`}
                      role="radio"
                      aria-checked={current === opt.value}
                      className={`segmented-item ${current === opt.value ? 'is-selected' : ''}`}
                      onClick={() => onChange({ [ctrl.key]: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {ctrl.hint && <p className="control-hint">{ctrl.hint}</p>}
              </div>
            );
          }

          if (ctrl.type === 'range') {
            const val = Number(params[ctrl.key] ?? ctrl.min);
            const display = ctrl.format
              ? ctrl.format(val)
              : `${val.toFixed(ctrl.step < 1 ? 1 : 0)}${ctrl.unit ? ` ${ctrl.unit}` : ''}`;
            return (
              <div className="control-group" key={ctrl.key}>
                <div className="control-header">
                  <label className="control-label" htmlFor={`ctrl-${ctrl.key}`}>
                    {ctrl.label}
                  </label>
                  <span className="control-value">{display}</span>
                </div>
                <input
                  id={`ctrl-${ctrl.key}`}
                  type="range"
                  className="range-input"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={val}
                  onChange={(e) => onChange({ [ctrl.key]: Number(e.target.value) })}
                />
                {ctrl.hint && <p className="control-hint">{ctrl.hint}</p>}
              </div>
            );
          }

          const checked = Boolean(params[ctrl.key]);
          return (
            <div className="control-group" key={ctrl.key}>
              <div className="toggle-row">
                <label className="control-label" htmlFor={`ctrl-${ctrl.key}`}>
                  {ctrl.label}
                </label>
                <button
                  id={`ctrl-${ctrl.key}`}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  className="toggle-switch"
                  onClick={() => onChange({ [ctrl.key]: !checked })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>
              {ctrl.hint && <p className="control-hint">{ctrl.hint}</p>}
            </div>
          );
        })}
      </div>

      {actions && actions.length > 0 && (
        <div className="panel-section">
          <p className="section-label">Acciones rápidas</p>
          <div className="action-grid">
            {actions.map((action) => (
              <button
                key={action.id}
                id={`action-${action.id}`}
                type="button"
                className="btn"
                onClick={() => onCommand(action.command)}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
