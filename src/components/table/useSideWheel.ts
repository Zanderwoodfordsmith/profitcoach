"use client";

import { useEffect, type RefObject } from "react";

/** A mouse's side wheel always moves this box sideways while the pointer is over it. */
export function useSideWheel(boxRef: RefObject<HTMLElement | null>) {
  // Zander's Logitech side wheel was sometimes ignored (7 Dec): move the box ourselves on a
  // sideways turn. Listens on the whole page from the start, because the browser ties a turn begun
  // on the loading screen to that screen, even once the box is there.
  useEffect(() => {
    let lastAt = -Infinity;
    let browserHasIt = false;
    const onWheel = (e: WheelEvent) => {
      const box = boxRef.current;
      // What's under the pointer now; e.target can still be the loading screen.
      const overBox = Boolean(box?.contains(document.elementFromPoint(e.clientX, e.clientY)));
      // A new turn: if it began on the box, the browser can scroll the box with it.
      if (e.timeStamp - lastAt > 400) browserHasIt = overBox && e.cancelable;
      lastAt = e.timeStamp;
      if (!box || !overBox || e.ctrlKey || e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      if (e.cancelable) e.preventDefault();
      else if (browserHasIt) return; // Already scrolling it: moving it too would double the speed.
      box.scrollLeft += e.deltaX;
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [boxRef]);
}
