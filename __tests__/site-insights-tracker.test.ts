import { useEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import SiteInsightsTracker from "@/components/SiteInsightsTracker";

vi.mock("react", () => ({
  useEffect: vi.fn(),
  useRef: () => ({ current: null }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/cursos" }));

class TrackedSection {
  getAttribute() { return "catalogo"; }
  closest(selector: string) { return selector.startsWith("input") ? null : this; }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("agrupa la visita con la primera sección y filtra clics rápidos en la misma celda", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const section = new TrackedSection();
  const documentListeners = new Map<string, (event: unknown) => void>();
  const page = new EventTarget();
  const post = vi.fn<typeof fetch>(async () => new Response());
  let onIntersection: IntersectionObserverCallback | undefined;
  const lifecycle: { cleanup?: () => void } = {};
  vi.mocked(useEffect).mockImplementation((effect) => { lifecycle.cleanup = effect() || undefined; });
  vi.stubGlobal("fetch", post);
  vi.stubGlobal("Element", TrackedSection);
  vi.stubGlobal("window", Object.assign(page, {
    matchMedia: () => ({ matches: false }),
    setTimeout,
    clearTimeout,
    cancelAnimationFrame: vi.fn(),
  }));
  vi.stubGlobal("document", {
    visibilityState: "visible",
    documentElement: { scrollWidth: 120, scrollHeight: 240 },
    querySelectorAll: () => [section],
    addEventListener: (type: string, callback: (event: unknown) => void) => documentListeners.set(type, callback),
    removeEventListener: (type: string) => documentListeners.delete(type),
  });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: IntersectionObserverCallback) { onIntersection = callback; }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal("MutationObserver", class {
    observe() {}
    disconnect() {}
  });

  SiteInsightsTracker();
  expect(post).not.toHaveBeenCalled();
  onIntersection?.([{ target: section, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
  const click = (pageX: number) => documentListeners.get("click")?.({
    isTrusted: true, detail: 1, target: section, pageX, pageY: 5,
  });
  click(5);
  click(5);
  click(15);
  page.dispatchEvent(new Event("pagehide"));
  expect(post).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(post.mock.calls[0][1]?.body)).events).toEqual([
    { kind: "PAGE_VIEW" },
    { kind: "SECTION_VIEW", section: "catalogo" },
    { kind: "CLICK", section: "catalogo", cell: 0 },
    { kind: "CLICK", section: "catalogo", cell: 1 },
  ]);

  vi.advanceTimersByTime(2000);
  click(5);
  vi.advanceTimersByTime(1200);
  expect(post).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(post.mock.calls[1][1]?.body)).events).toEqual([
    { kind: "CLICK", section: "catalogo", cell: 0 },
  ]);
  lifecycle.cleanup?.();
  expect(post).toHaveBeenCalledTimes(2);
});
