import { Component, type ErrorInfo, type ReactNode } from 'react';

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  error: Error | null;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[LumenLab ErrorBoundary]', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="viewport-loading" role="alert">
          <p style={{ margin: 0, color: '#F1F5F9', fontWeight: 600 }}>
            No se pudo cargar este laboratorio
          </p>
          <p style={{ margin: 0, maxWidth: 420, textAlign: 'center', fontSize: 12.5 }}>
            {this.state.error.message}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Recargar vista
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
