"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_TABLE_PAGE_SIZE,
  readStoredTablePageSize,
  storeTablePageSize,
} from "@/components/table/TablePaginationFooter";

/**
 * One page of rows for a table with a TablePaginationFooter. The page size is
 * remembered in this browser; a new `resetKey` (search, filters, sort) goes
 * back to page 1. Put `scrollRef` on the scrolling box so a new page starts at the top
 * and a mouse's side wheel always moves the columns.
 */
export function usePagedRows<T>(rows: T[], storageKey: string, resetKey: string) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Zander's Logitech side wheel was sometimes ignored (7 Dec): move the columns ourselves on a
  // sideways turn. Listens on the whole page from the start, because the browser ties a turn begun
  // on the loading screen to that screen, even once the table is there.
  useEffect(() => {
    let lastAt = -Infinity;
    let browserHasIt = false;
    const onWheel = (e: WheelEvent) => {
      const box = scrollRef.current;
      // What's under the pointer now; e.target can still be the loading screen.
      const overBox = Boolean(box?.contains(document.elementFromPoint(e.clientX, e.clientY)));
      // A new turn: if it began on the table, the browser can scroll the table with it.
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
  }, []);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [picked, setPicked] = useState({ page: 1, resetKey });

  useEffect(() => {
    setPageSize(readStoredTablePageSize(storageKey));
  }, [storageKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(picked.resetKey === resetKey ? picked.page : 1, totalPages);
  const start = (page - 1) * pageSize;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [page, pageSize, resetKey]);

  return {
    pageRows: rows.slice(start, start + pageSize),
    start,
    scrollRef,
    footer: {
      page,
      totalPages,
      pageSize,
      totalCount: rows.length,
      onPageChange: (next: number) => setPicked({ page: next, resetKey }),
      onPageSizeChange: (next: number) => {
        setPageSize(next);
        storeTablePageSize(storageKey, next);
        setPicked({ page: 1, resetKey });
      },
    },
  };
}
