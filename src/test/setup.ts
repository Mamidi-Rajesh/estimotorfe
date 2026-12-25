import "@testing-library/jest-dom";

// jsdom lacks these browser APIs used by charts and responsive helpers.
class RO {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
const g = globalThis as unknown as Record<string, unknown>;
g.ResizeObserver ??= RO;
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (q: string) => ({ matches: false, media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList;
}
if (typeof window !== "undefined") window.scrollTo = () => {};
