import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { createRef } from "react";
import { useHideFilterOnScroll } from "../useHideFilterOnScroll";

type MediaListener = (event: MediaQueryListEvent) => void;

function mockMatchMedia(matches: boolean) {
  const listeners = new Set<MediaListener>();
  window.matchMedia = vi.fn(() => ({
    matches,
    media: "(max-width: 639px)",
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: (_type: string, listener: EventListener) => {
      listeners.add(listener as MediaListener);
    },
    removeEventListener: (_type: string, listener: EventListener) => {
      listeners.delete(listener as MediaListener);
    },
    dispatchEvent: vi.fn(),
  })) as typeof window.matchMedia;
  return listeners;
}

describe("useHideFilterOnScroll", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.unstubAllGlobals();
  });

  it("keeps the filter visible on desktop", () => {
    mockMatchMedia(false);
    const scrollRef = createRef<HTMLDivElement>();
    scrollRef.current = document.createElement("div");

    const { result } = renderHook(() => useHideFilterOnScroll(scrollRef));

    expect(result.current.isMobile).toBe(false);
    expect(result.current.isFilterHidden).toBe(false);
  });

  it("hides on scroll down and shows on scroll up on mobile", () => {
    mockMatchMedia(true);
    const element = document.createElement("div");
    Object.defineProperty(element, "scrollTop", { writable: true, value: 0 });
    const scrollRef = createRef<HTMLDivElement>();
    scrollRef.current = element;

    const { result } = renderHook(() => useHideFilterOnScroll(scrollRef));

    expect(result.current.isFilterHidden).toBe(false);

    act(() => {
      element.scrollTop = 80;
      element.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.isFilterHidden).toBe(true);

    act(() => {
      element.scrollTop = 50;
      element.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.isFilterHidden).toBe(false);
  });

  it("showFilter reveals a hidden filter", () => {
    mockMatchMedia(true);
    const element = document.createElement("div");
    Object.defineProperty(element, "scrollTop", { writable: true, value: 0 });
    const scrollRef = createRef<HTMLDivElement>();
    scrollRef.current = element;

    const { result } = renderHook(() => useHideFilterOnScroll(scrollRef));

    act(() => {
      element.scrollTop = 100;
      element.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.isFilterHidden).toBe(true);

    act(() => {
      result.current.showFilter();
    });
    expect(result.current.isFilterHidden).toBe(false);
  });

  it("hideFilter collapses the filter without scrolling", () => {
    mockMatchMedia(true);
    const element = document.createElement("div");
    Object.defineProperty(element, "scrollTop", { writable: true, value: 0 });
    const scrollRef = createRef<HTMLDivElement>();
    scrollRef.current = element;

    const { result } = renderHook(() => useHideFilterOnScroll(scrollRef));

    expect(result.current.isFilterHidden).toBe(false);

    act(() => {
      result.current.hideFilter();
    });
    expect(result.current.isFilterHidden).toBe(true);
  });
});
