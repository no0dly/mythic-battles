"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

const MOBILE_MAX_WIDTH_QUERY = "(max-width: 639px)";
const SCROLL_DELTA_PX = 8;
const HIDE_AFTER_SCROLL_TOP_PX = 40;

/**
 * On mobile viewports, hides a chrome block while the linked element scrolls down,
 * and shows it again when the user scrolls up. Desktop always reports visible.
 * Manual show/hide overrides scroll until the next opposing scroll gesture.
 */
export function useHideFilterOnScroll(scrollRef: RefObject<HTMLElement | null>) {
  const [isMobile, setIsMobile] = useState(false);
  const [isFilterHidden, setIsFilterHidden] = useState(false);
  const lastScrollTopRef = useRef(0);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia(MOBILE_MAX_WIDTH_QUERY);
    const update = () => {
      const matches = mediaQuery.matches;
      setIsMobile(matches);
      if (!matches) {
        setIsFilterHidden(false);
      }
    };

    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!isMobile || !element) {
      return;
    }

    lastScrollTopRef.current = element.scrollTop;

    const onScroll = () => {
      const scrollTop = element.scrollTop;
      const delta = scrollTop - lastScrollTopRef.current;
      lastScrollTopRef.current = scrollTop;

      if (delta > SCROLL_DELTA_PX && scrollTop > HIDE_AFTER_SCROLL_TOP_PX) {
        setIsFilterHidden(true);
        return;
      }

      if (delta < -SCROLL_DELTA_PX) {
        setIsFilterHidden(false);
      }
    };

    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, [isMobile, scrollRef]);

  return {
    isMobile,
    isFilterHidden: isMobile && isFilterHidden,
    showFilter: () => setIsFilterHidden(false),
    hideFilter: () => setIsFilterHidden(true),
  };
}
