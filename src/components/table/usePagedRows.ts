"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_TABLE_PAGE_SIZE,
  readStoredTablePageSize,
  storeTablePageSize,
} from "@/components/table/TablePaginationFooter";
import { useSideWheel } from "@/components/table/useSideWheel";

/**
 * One page of rows for a table with a TablePaginationFooter. The page size is
 * remembered in this browser; a new `resetKey` (search, filters, sort) goes
 * back to page 1. Put `scrollRef` on the scrolling box so a new page starts at the top
 * and a mouse's side wheel always moves the columns.
 */
export function usePagedRows<T>(rows: T[], storageKey: string, resetKey: string) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useSideWheel(scrollRef);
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
