import { useCallback, useSyncExternalStore } from "react";

/** Breakpoints matching Tailwind's defaults, for layouts that must switch in JS, not just CSS. */
export const MEDIA = {
  lg: "(min-width: 1024px)",
  xl: "(min-width: 1280px)",
};

/** True while the CSS media query matches, e.g. useMediaQuery(MEDIA.lg). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );

  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
