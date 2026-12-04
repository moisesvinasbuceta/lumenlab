import { Check, Code2, Copy, ExternalLink, X } from 'lucide-react';
import { useState } from 'react';
import { buildEmbedSnippet } from '../core/urlState';

type ShareModalProps = {
  title: string;
  shareUrl: string;
  embedUrl: string;
  onClose: () => void;
};

export function ShareModal({ title, shareUrl, embedUrl, onClose }: ShareModalProps) {
  const [embedHeight, setEmbedHeight] = useState(560);
  const [copiedField, setCopiedField] = useState<'url' | 'iframe' | null>(null);

  const iframeCode = buildEmbedSnippet(embedUrl, title, embedHeight);

  const copyText = async (text: string, field: 'url' | 'iframe') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Fallback for non-secure contexts
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog">
        <div className="modal-header">
          <h2 id="share-modal-title" className="modal-title">
            Compartir o embeber experimento
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Cerrar ventana"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="control-group">
            <span className="control-label">Enlace directo con estado actual</span>
            <p className="control-hint">
              Guarda todos los parámetros activos en la URL para reabrir exactamente este experimento.
            </p>
            <div className="copy-row">
              <input
                type="text"
                readOnly
                className="code-field"
                value={shareUrl}
                aria-label="Enlace compartible del experimento"
              />
              <button
                type="button"
                id="copy-share-url-btn"
                className="btn btn-primary"
                onClick={() => void copyText(shareUrl, 'url')}
              >
                {copiedField === 'url' ? <Check size={14} /> : <Copy size={14} />}
                {copiedField === 'url' ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="control-group" style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
            <div className="control-header">
              <span className="control-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Code2 size={14} /> Código embebible (Notion, Moodle, blogs)
              </span>
              <span className="control-value">{embedHeight}px</span>
            </div>
            <input
              type="range"
              className="range-input"
              min={360}
              max={820}
              step={20}
              value={embedHeight}
              onChange={(e) => setEmbedHeight(Number(e.target.value))}
              aria-label="Altura del iframe embebido"
            />
            <textarea
              readOnly
              rows={4}
              className="code-field"
              value={iframeCode}
              aria-label="Código HTML del iframe"
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <a
                href={embedUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-ghost btn-sm"
              >
                <ExternalLink size={13} /> Probar modo embed
              </a>
              <button
                type="button"
                id="copy-embed-code-btn"
                className="btn"
                onClick={() => void copyText(iframeCode, 'iframe')}
              >
                {copiedField === 'iframe' ? <Check size={14} /> : <Copy size={14} />}
                {copiedField === 'iframe' ? 'Snippet copiado' : 'Copiar iframe'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
