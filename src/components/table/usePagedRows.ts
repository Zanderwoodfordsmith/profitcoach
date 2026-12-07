"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const boxRef = useRef<HTMLDivElement | null>(null);
  // Zander's Logitech side wheel was sometimes ignored (7 Dec): move the columns ourselves
  // on a sideways turn, rather than rely on the browser's own choice of what to scroll.
  const scrollRef = useCallback((box: HTMLDivElement | null) => {
    boxRef.current = box;
    if (!box) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.cancelable || e.ctrlKey || e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      box.scrollLeft += e.deltaX;
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      box.removeEventListener("wheel", onWheel);
      boxRef.current = null;
    };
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
    boxRef.current?.scrollTo({ top: 0 });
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
