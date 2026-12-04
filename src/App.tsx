import { useCallback, useEffect, useState } from 'react';
import { getLabById } from './core/registry';
import type { LabId } from './core/types';
import { buildLabUrl, readRouteFromLocation, type RouteState } from './core/urlState';
import { LandingPage } from './pages/LandingPage';
import { LabShell } from './shell/LabShell';

export default function App() {
  const [route, setRoute] = useState<RouteState>(() =>
    readRouteFromLocation(window.location),
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromLocation(window.location));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Keep page title descriptive for SEO and tabs
  useEffect(() => {
    if (route.labId) {
      const lab = getLabById(route.labId);
      document.title = `${lab.title} — LumenLab`;
    } else {
      document.title = 'LumenLab — Laboratorios Científicos Interactivos';
    }
  }, [route.labId]);

  const navigateToLab = useCallback((id: LabId) => {
    const originAndPath = `${window.location.origin}${window.location.pathname}`;
    const url = buildLabUrl(originAndPath, id, {});
    window.history.pushState(null, '', url);
    setRoute(readRouteFromLocation(window.location));
  }, []);

  const navigateHome = useCallback(() => {
    window.history.pushState(null, '', window.location.pathname);
    setRoute(readRouteFromLocation(window.location));
  }, []);

  if (!route.labId) {
    return <LandingPage onOpenLab={navigateToLab} />;
  }

  const lab = getLabById(route.labId);
  return (
    <LabShell
      key={lab.id}
      lab={lab}
      initialSearch={route.search}
      embed={route.embed}
      onSelectLab={navigateToLab}
      onGoHome={navigateHome}
    />
  );
}
