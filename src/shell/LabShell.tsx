import {
  Activity,
  ArrowLeft,
  BookOpen,
  ExternalLink,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LABS, type AnyLabDefinition } from '../core/registry';
import type { LabCommand, LabId, LabPreset } from '../core/types';
import { buildLabUrl } from '../core/urlState';
import { ControlPanel } from './ControlPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { GuidePanel } from './GuidePanel';
import { ShareModal } from './ShareModal';

type LabShellProps = {
  lab: AnyLabDefinition;
  initialSearch: URLSearchParams;
  embed: boolean;
  onSelectLab: (id: LabId) => void;
  onGoHome: () => void;
};

type InspectorTab = 'controls' | 'metrics' | 'guide';

export function LabShell({
  lab,
  initialSearch,
  embed,
  onSelectLab,
  onGoHome,
}: LabShellProps) {
  const [params, setParams] = useState<Record<string, unknown>>(() => ({
    ...lab.defaultParams,
    ...lab.parseParams(initialSearch),
  }));
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [panelOpen, setPanelOpen] = useState(!embed);
  const [activeTab, setActiveTab] = useState<InspectorTab>('controls');
  const [activePresetId, setActivePresetId] = useState<string | null>(
    lab.presets[0]?.id ?? null,
  );
  const [metrics, setMetrics] = useState<unknown>(null);
  const [command, setCommand] = useState<LabCommand | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const nonceRef = useRef(1);

  // Sync serialized parameters into browser address bar without cluttering history
  useEffect(() => {
    const originAndPath = `${window.location.origin}${window.location.pathname}`;
    const url = buildLabUrl(originAndPath, lab.id, lab.serializeParams(params), { embed });
    window.history.replaceState(null, '', url);
  }, [lab, params, embed]);

  const handleParamsChange = useCallback((patch: Record<string, unknown>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    setActivePresetId(null);
  }, []);

  const dispatchCommand = useCallback((name: string, payload?: unknown) => {
    nonceRef.current += 1;
    setCommand({ name, payload, nonce: nonceRef.current });
  }, []);

  const handleSelectPreset = useCallback(
    (preset: LabPreset<Record<string, unknown>>) => {
      setParams((prev) => ({ ...prev, ...preset.params }));
      setActivePresetId(preset.id);
      if (preset.sceneCommand) {
        dispatchCommand(preset.sceneCommand);
      }
    },
    [dispatchCommand],
  );

  const originAndPath = `${window.location.origin}${window.location.pathname}`;
  const shareUrl = useMemo(
    () => buildLabUrl(originAndPath, lab.id, lab.serializeParams(params)),
    [originAndPath, lab, params],
  );
  const embedUrl = useMemo(
    () => buildLabUrl(originAndPath, lab.id, lab.serializeParams(params), { embed: true }),
    [originAndPath, lab, params],
  );

  const Viewport = lab.Viewport;
  const MetricsPanel = lab.MetricsPanel;

  return (
    <div
      className="shell"
      style={{ '--accent-current': lab.accentColor } as React.CSSProperties}
    >
      {!embed && (
        <header className="shell-topbar">
          <div className="topbar-left">
            <button
              type="button"
              id="back-home-btn"
              className="btn btn-ghost btn-icon"
              onClick={onGoHome}
              title="Volver a la galería"
              aria-label="Volver a la galería"
            >
              <ArrowLeft size={16} />
            </button>
            <span className="brand hide-mobile" style={{ cursor: 'pointer' }} onClick={onGoHome}>
              LumenLab
            </span>
            <span className="topbar-divider hide-mobile" />
            <nav className="lab-switcher" aria-label="Selector de laboratorio">
              {LABS.map((item) => (
                <button
                  key={item.id}
                  id={`switch-lab-${item.id}`}
                  type="button"
                  className={`lab-switcher-btn ${item.id === lab.id ? 'is-active' : ''}`}
                  onClick={() => onSelectLab(item.id)}
                >
                  <span className="lab-dot" style={{ background: item.accentColor }} />
                  <span className="lab-switcher-label">{item.shortTitle}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="topbar-center">
            <button
              type="button"
              id="sim-toggle-play"
              className={`btn ${running ? '' : 'btn-primary'}`}
              onClick={() => setRunning((r) => !r)}
              aria-label={running ? 'Pausar simulación' : 'Reanudar simulación'}
            >
              {running ? <Pause size={14} /> : <Play size={14} />}
              <span className="hide-mobile">{running ? 'Pausa' : 'Reanudar'}</span>
            </button>

            <button
              type="button"
              id="sim-reset-btn"
              className="btn btn-icon"
              onClick={() => dispatchCommand('reset')}
              title="Reiniciar escena"
              aria-label="Reiniciar escena"
            >
              <RotateCcw size={14} />
            </button>

            <select
              id="sim-speed-select"
              className="speed-select hide-mobile"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="Velocidad de simulación"
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1.0×</option>
              <option value={1.5}>1.5×</option>
              <option value={2}>2.0×</option>
            </select>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              id="open-share-modal"
              className="btn"
              onClick={() => setShareOpen(true)}
            >
              <Share2 size={14} />
              <span className="hide-mobile">Compartir / Embed</span>
            </button>

            <button
              type="button"
              id="toggle-inspector-btn"
              className="btn btn-icon"
              onClick={() => setPanelOpen((o) => !o)}
              title={panelOpen ? 'Ocultar panel' : 'Mostrar panel'}
              aria-label={panelOpen ? 'Ocultar panel inspector' : 'Mostrar panel inspector'}
            >
              {panelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
            </button>
          </div>
        </header>
      )}

      <main className="shell-body">
        <section className="shell-viewport" aria-label={`Lienzo interactivo: ${lab.title}`}>
          {embed && (
            <div className="embed-toolbar">
              <div className="embed-pill">
                <span className="lab-dot" style={{ background: lab.accentColor }} />
                <strong>{lab.title}</strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRunning((r) => !r)}
                >
                  {running ? <Pause size={12} /> : <Play size={12} />}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => dispatchCommand('reset')}
                >
                  <RotateCcw size={12} />
                </button>
              </div>
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="embed-pill"
              >
                <span>Abrir en LumenLab</span>
                <ExternalLink size={12} />
              </a>
            </div>
          )}

          <ErrorBoundary key={lab.id}>
            <Suspense
              fallback={
                <div className="viewport-loading">
                  <span className="spinner" />
                  <span>Inicializando {lab.title}…</span>
                </div>
              }
            >
              <Viewport
                params={params}
                running={running}
                speed={speed}
                embed={embed}
                command={command}
                onParamsChange={handleParamsChange}
                onMetrics={setMetrics}
              />
            </Suspense>
          </ErrorBoundary>

          {!embed && (
            <div className="viewport-hud">
              <div className="hud-chip">
                <span className="lab-dot" style={{ background: lab.accentColor }} />
                <span>{lab.interactionHint}</span>
              </div>
            </div>
          )}
        </section>

        {!embed && (
          <aside
            className={`shell-panel ${panelOpen ? '' : 'is-collapsed'}`}
            aria-label="Inspector del laboratorio"
          >
            <div className="panel-tabs" role="tablist">
              <button
                type="button"
                id="tab-controls"
                role="tab"
                aria-selected={activeTab === 'controls'}
                className={`panel-tab ${activeTab === 'controls' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('controls')}
              >
                <SlidersHorizontal size={13} /> Controles
              </button>
              <button
                type="button"
                id="tab-metrics"
                role="tab"
                aria-selected={activeTab === 'metrics'}
                className={`panel-tab ${activeTab === 'metrics' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('metrics')}
              >
                <Activity size={13} /> Datos
              </button>
              <button
                type="button"
                id="tab-guide"
                role="tab"
                aria-selected={activeTab === 'guide'}
                className={`panel-tab ${activeTab === 'guide' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('guide')}
              >
                <BookOpen size={13} /> Guía
              </button>
            </div>

            <div className="panel-content">
              {activeTab === 'controls' && (
                <ControlPanel
                  controls={lab.controls}
                  actions={lab.actions}
                  params={params}
                  onChange={handleParamsChange}
                  onCommand={(cmd) => dispatchCommand(cmd)}
                />
              )}

              {activeTab === 'metrics' && (
                <MetricsPanel
                  params={params}
                  metrics={metrics}
                  onCommand={dispatchCommand}
                />
              )}

              {activeTab === 'guide' && (
                <GuidePanel
                  presets={lab.presets}
                  activePresetId={activePresetId}
                  onSelectPreset={handleSelectPreset}
                />
              )}
            </div>
          </aside>
        )}
      </main>

      {shareOpen && (
        <ShareModal
          title={lab.title}
          shareUrl={shareUrl}
          embedUrl={embedUrl}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
