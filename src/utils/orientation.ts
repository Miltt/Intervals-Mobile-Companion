import { useEffect, useState } from 'react';

interface AndroidOrientationBridge {
  setDetailViewOpen?: (isOpen: boolean) => void;
  setForceLandscapeChart?: (forceLandscape: boolean) => void;
}

function getAndroidOrientationBridge(): AndroidOrientationBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AndroidOrientation?: AndroidOrientationBridge;
  };
  return win.AndroidOrientation || null;
}

/**
 * Notifies the native Android Activity whether a detail view (Completed Activity or Planned Workout)
 * is currently open.
 * - On phones (<600dp): unlocks sensor rotation when a detail view is open, and locks back to Portrait when closed.
 * - On tablets (>=600dp): full sensor rotation remains enabled at all times.
 */
export function notifyDetailViewOpen(isOpen: boolean): void {
  try {
    const bridge = getAndroidOrientationBridge();
    if (bridge && typeof bridge.setDetailViewOpen === 'function') {
      bridge.setDetailViewOpen(isOpen);
    }
  } catch {
    // Ignore on web or unsupported environments
  }
}

/**
 * Forces the native Android Activity into Landscape (even if system Auto-Rotate is disabled)
 * when the user taps the Maximize Chart button, or returns to Portrait when minimized.
 */
export function requestNativeChartLandscape(forceLandscape: boolean): void {
  try {
    const bridge = getAndroidOrientationBridge();
    if (bridge && typeof bridge.setForceLandscapeChart === 'function') {
      bridge.setForceLandscapeChart(forceLandscape);
      return;
    }

    // Fallback for mobile web / PWA browsers supporting Screen Orientation lock API
    if (typeof screen !== 'undefined' && 'orientation' in screen) {
      const scrOrientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
        unlock?: () => void;
      };
      if (forceLandscape && typeof scrOrientation.lock === 'function') {
        scrOrientation.lock('landscape').catch(() => {});
      } else if (!forceLandscape && typeof scrOrientation.unlock === 'function') {
        scrOrientation.unlock();
      }
    }
  } catch {
    // Ignore on browsers that disallow orientation lock outside fullscreen
  }
}

/**
 * Detects whether the current viewport is a phone in physical landscape orientation
 * (width > height and short vertical height < 540px, excluding large 900x600+ tablets).
 */
export function useIsPhonePhysicalLandscape(): boolean {
  const [isPhoneLandscape, setIsPhoneLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const w = window.innerWidth;
    const h = window.innerHeight;
    return w > h && h < 540;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const evaluate = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsPhoneLandscape(w > h && h < 540);
    };
    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
    };
  }, []);

  return isPhoneLandscape;
}
