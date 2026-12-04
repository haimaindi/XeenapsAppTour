import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useGuidedTour } from '@logic/context/GuidedTourContext';

export const normalizeTourRoutePath = (path?: string): string => {
  if (!path) return '';
  const trimmed = path.trim();
  if (!trimmed) return '';
  return trimmed === '/' ? '/' : trimmed.replace(/\/+$/, '');
};

export const useReopenTourHub = (
  hubId: string,
  onReopen: () => void
): void => {
  const location = useLocation();
  const { reopenHubRequest, clearReopenHubRequest } = useGuidedTour();
  const onReopenRef = useRef(onReopen);
  onReopenRef.current = onReopen;

  useEffect(() => {
    if (!reopenHubRequest || reopenHubRequest.hubId !== hubId) return;
    const requestedRoute = normalizeTourRoutePath(reopenHubRequest.returnRoute);
    const currentRoute = normalizeTourRoutePath(location.pathname);
    if (requestedRoute && requestedRoute !== currentRoute) {
      return;
    }
    onReopenRef.current();
    clearReopenHubRequest();
  }, [hubId, reopenHubRequest, location.pathname, clearReopenHubRequest]);
};
