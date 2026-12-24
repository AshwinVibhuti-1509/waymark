/**
 * Device-local, opt-in browser geolocation hook (`navigator.geolocation.watchPosition`).
 *
 * Strictly follows docs/NAVIGATION.md section 7:
 * - Never starts automatically; only after the visitor taps "Use my location".
 * - Clears the watch and clears cached fixes on stop, arrival, exit, tab switch,
 *   destination change, permission revocation, or unmount.
 * - Keeps fixes strictly in React component state (never stored, logged, or transmitted).
 * - Does not retry or nag after permission denial.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PositionFix } from '../contracts';

export const PRIVACY_STATEMENT = 'Your location stays on this phone. WAYMARK does not store or send it.';
export const PRIVACY_OS_NOTE =
  'Your phone or browser itself may ask its maker’s location service to determine a fix.';

export type LocationStatus = 'idle' | 'requesting' | 'watching' | 'denied' | 'unavailable' | 'error';

export interface DeviceLocationState {
  readonly status: LocationStatus;
  readonly fix: PositionFix | null;
  readonly heading: number | null;
  readonly errorMessage: string | null;
  readonly start: () => void;
  readonly stop: () => void;
}

export function useDeviceLocation(active: boolean): DeviceLocationState {
  const watchIdRef = useRef<number | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [fix, setFix] = useState<PositionFix | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearWatcherOnly = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearWatcherOnly();
    // Clear cached reading so a stopped or dismissed fix cannot linger as a start suggestion.
    setFix(null);
    setHeading(null);
    setStatus((prev) => (prev === 'denied' ? 'denied' : 'idle'));
  }, [clearWatcherOnly]);

  const markDenied = useCallback(
    (message = 'Location permission denied. Choose where you are from the list or scan a checkpoint QR code.') => {
      clearWatcherOnly();
      setFix(null);
      setHeading(null);
      setStatus('denied');
      setErrorMessage(message);
    },
    [clearWatcherOnly],
  );

  const start = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setErrorMessage('This browser does not offer geolocation. Choose a checkpoint from the list or scan a QR code.');
      return;
    }
    if (watchIdRef.current !== null) return;
    setStatus('requesting');
    setErrorMessage(null);
    watchIdRef.current = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        setStatus('watching');
        setErrorMessage(null);
        setFix({
          position: { latitude: coords.latitude, longitude: coords.longitude },
          accuracy: coords.accuracy,
          takenAt: timestamp,
        });
        setHeading(typeof coords.heading === 'number' && Number.isFinite(coords.heading) ? coords.heading : null);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          markDenied();
          return;
        }
        setStatus('error');
        setErrorMessage(
          err.code === err.POSITION_UNAVAILABLE
            ? 'Your device could not determine a position right now. You can pick your location from the list.'
            : 'Location request timed out. You can keep waiting or choose your location manually.',
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5_000,
        timeout: 15_000,
      },
    );
  }, [markDenied]);

  // Listen for mid-session permission revocation via read-only Permissions API where supported.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let cancelled = false;
    let permStatus: PermissionStatus | null = null;
    const onChange = () => {
      if (permStatus?.state === 'denied' && watchIdRef.current !== null) {
        markDenied('Location permission was revoked. Choose where you are from the list or scan a checkpoint QR code.');
      }
    };
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((res) => {
        if (cancelled) return;
        permStatus = res;
        res.addEventListener('change', onChange);
      })
      .catch(() => {
        // Permissions API is optional across browsers; watchPosition handles denial directly.
      });
    return () => {
      cancelled = true;
      permStatus?.removeEventListener('change', onChange);
    };
  }, [markDenied]);

  useEffect(() => {
    if (!active && watchIdRef.current !== null) {
      stop();
    }
  }, [active, stop]);

  useEffect(() => {
    return () => {
      clearWatcherOnly();
    };
  }, [clearWatcherOnly]);

  return { status, fix, heading, errorMessage, start, stop };
}
