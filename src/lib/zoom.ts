/** Zoom globale dell'app (⌘+ ⌘− ⌘0). È una preferenza di questo dispositivo, non entra nei backup. */
const KEY = "hanzi.zoom";
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 1.6;
export const ZOOM_STEP = 0.1;

export function loadZoom(): number {
  try {
    const v = Number(globalThis.localStorage?.getItem(KEY));
    return Number.isFinite(v) && v >= ZOOM_MIN && v <= ZOOM_MAX ? v : 1;
  } catch {
    return 1;
  }
}

export function clampZoom(v: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(v * 100) / 100));
}

export function applyZoom(v: number): void {
  document.documentElement.style.setProperty("zoom", String(v));
  try {
    globalThis.localStorage?.setItem(KEY, String(v));
  } catch {
    /* non è grave */
  }
  window.dispatchEvent(new CustomEvent("hanzi-zoom", { detail: v }));
}

/** Applica lo zoom salvato e attiva le scorciatoie. */
export function initZoom(): void {
  document.documentElement.style.setProperty("zoom", String(loadZoom()));
  window.addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      applyZoom(clampZoom(loadZoom() + ZOOM_STEP));
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      applyZoom(clampZoom(loadZoom() - ZOOM_STEP));
    } else if (e.key === "0") {
      e.preventDefault();
      applyZoom(1);
    }
  });
}
