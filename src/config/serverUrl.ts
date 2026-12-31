import { Capacitor } from '@capacitor/core';

// Default hosted multiplayer + voice signaling backend used when running inside the standalone Android APK.
// Override at build time with VITE_SERVER_URL (e.g. https://your-production-domain.com).
const DEFAULT_NATIVE_SERVER_URL =
  'https://ais-pre-fxttpiupqrertrnhkggxdw-1063222461885.asia-northeast1.run.app';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getBackendBaseUrl(): string {
  const configured = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    if (
      Capacitor.isNativePlatform() ||
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:'
    ) {
      return DEFAULT_NATIVE_SERVER_URL;
    }
  }
  return '';
}

export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getBackendBaseUrl()}${normalized}`;
}

export function getConvoyWsUrl(): string {
  const base = getBackendBaseUrl();
  if (base) {
    const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws/convoy`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/convoy`;
}
