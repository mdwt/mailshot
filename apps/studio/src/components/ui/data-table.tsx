"use client";

import * as React from "react";
import {
  flexRender,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type OnChangeFn,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export const studioTableFeatures = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
});

export type StudioTableFeatures = typeof studioTableFeatures;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DataTableColumnDef<TData extends RowData> = ColumnDef<StudioTableFeatures, TData, any>;

export type { OnChangeFn, RowSelectionState, SortingState };

export type DataTablePagination =
  | {
      mode: "cursor";
      pageIndex: number; // 0-based
      pageSize: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
      onNextPage: () => void;
      onPreviousPage: () => void;
      onPageSizeChange?: (size: number) => void;
      pageSizeOptions?: number[];
      itemCount: number;
      summaryLabel?: string;
    }
  | {
      mode: "offset";
      page: number; // 1-based
      pageSize: number;
      total: number;
      onPageChange: (page: number) => void;
      onPageSizeChange?: (size: number) => void;
      pageSizeOptions?: number[];
    };

export interface DataTableProps<TData extends RowData> {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  /** True during the initial load when no rows exist yet (renders full skeleton rows). */
  isLoading?: boolean;
  /** True during subsequent server-side page/search/filter/sort fetches (renders subtle progress bar, keeps rows visible). */
  isFetching?: boolean;
  /** Number of skeleton rows to show on initial load. */
  skeletonRows?: number;

  /** Server-side search input state (parent handles debounced server fetch). */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Enable pressing `/` anywhere outside inputs to focus this search input. Defaults to true when search is shown. */
  enableSearchShortcut?: boolean;

  /** Optional compact filter controls rendered alongside search. */
  filters?: React.ReactNode;
  /** Optional right-aligned actions in the toolbar. */
  actions?: React.ReactNode;

  /** Server-side sorting state (`manualSorting: true`). */
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;

  /** Server-side pagination (`manualPagination: true`). */
  pagination?: DataTablePagination;

  /** Optional row selection for bulk actions. */
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  getRowId?: (row: TData, index: number) => string;
  bulkActions?: (selectedRows: TData[]) => React.ReactNode;

  /** Clicking a row navigates or opens details. */
  onRowClick?: (row: TData) => void;
  /** Optional accessible label for the table. */
  ariaLabel?: string;
  /** Custom empty state when data is empty and not loading. */
  emptyState?: React.ReactNode;
  className?: string;
}

function getVisiblePageNumbers(current: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  isLoading = false,
  isFetching = false,
  skeletonRows = 6,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search…",
  enableSearchShortcut = true,
  filters,
  actions,
  sorting,
  onSortingChange,
  pagination,
  rowSelection,
  onRowSelectionChange,
  getRowId,
  bulkActions,
  onRowClick,
  ariaLabel,
  emptyState,
  className,
}: DataTableProps<TData>) {
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const table = useTable<StudioTableFeatures, TData>({
    features: studioTableFeatures,
    data,
    columns,
    manualSorting: true,
    state: {
      ...(sorting !== undefined ? { sorting } : {}),
      ...(rowSelection !== undefined ? { rowSelection } : {}),
    },
    ...(onSortingChange ? { onSortingChange } : {}),
    ...(onRowSelectionChange ? { onRowSelectionChange } : {}),
    ...(getRowId ? { getRowId } : {}),
    enableRowSelection: Boolean(onRowSelectionChange),
  });

  const selectedRows = React.useMemo(
    () => (onRowSelectionChange ? table.getSelectedRowModel().rows.map((r) => r.original) : []),
    [onRowSelectionChange, rowSelection, data, table],
  );

  const showToolbar = Boolean(onSearchChange || filters || actions);
  const showSkeleton = isLoading && data.length === 0;
  const showProgressBar = isFetching && !showSkeleton;

  const totalPages =
    pagination?.mode === "offset"
      ? Math.max(1, Math.ceil(pagination.total / Math.max(1, pagination.pageSize)))
      : 1;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {onSearchChange && (
              <div className="w-full sm:w-64 md:w-72">
                <Input
                  ref={searchInputRef}
                  type="search"
                  name="table-search"
                  variant="search"
                  value={searchValue ?? ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  data-table-search={enableSearchShortcut ? "true" : undefined}
                  leadingIcon={<Search className="size-3.5 shrink-0" />}
                  trailingAction={
                    searchValue ? (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          onSearchChange("");
                          searchInputRef.current?.focus();
                        }}
                        className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-content-tertiary hover:bg-surface-hover hover:text-content-primary"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    ) : enableSearchShortcut ? (
                      <kbd className="pointer-events-none hidden rounded border border-border-subtle bg-surface-raised px-1.5 py-0.5 text-[11px] leading-none text-content-tertiary sm:inline-block">
                        /
                      </kbd>
                    ) : undefined
                  }
                />
              </div>
            )}
            {filters}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}

      {selectedRows.length > 0 && bulkActions && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-sunken px-3 py-2 text-xs">
          <span className="font-medium text-content-primary tabular-nums">
            {selectedRows.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">{bulkActions(selectedRows)}</div>
        </div>
      )}

      {/* Table canvas: zero outer box/border, horizontal hairlines only, two-div overflow wrapper */}
      <div className="relative">
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden transition-opacity duration-150",
            showProgressBar ? "opacity-100" : "opacity-0",
          )}
          aria-hidden={!showProgressBar}
        >
          <div className="studio-progress-bar h-full w-1/2 rounded-full bg-accent" />
        </div>

        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <div className="inline-block min-w-full align-middle">
            <table
              aria-label={ariaLabel}
              className={cn(
                "w-full border-collapse text-left text-[0.8125rem] transition-opacity duration-150",
                showProgressBar && "opacity-65",
              )}
            >
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="hairline-b">
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort() && Boolean(onSortingChange);
                      const sorted = header.column.getIsSorted();
                      const alignRight =
                        (header.column.columnDef.meta as { align?: "left" | "right" } | undefined)
                          ?.align === "right";

                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={
                            sorted === "asc"
                              ? "ascending"
                              : sorted === "desc"
                                ? "descending"
                                : canSort
                                  ? "none"
                                  : undefined
                          }
                          className={cn(
                            "px-3 py-2.5 text-xs font-medium whitespace-nowrap text-content-tertiary first:pl-1 last:pr-1",
                            alignRight && "text-right",
                          )}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 -mx-1 transition-colors hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                                sorted && "text-content-primary",
                                alignRight && "flex-row-reverse",
                              )}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {sorted === "asc" ? (
                                <ArrowUp
                                  className="size-3 shrink-0 text-accent"
                                  aria-hidden="true"
                                />
                              ) : sorted === "desc" ? (
                                <ArrowDown
                                  className="size-3 shrink-0 text-accent"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ArrowUpDown
                                  className="size-3 shrink-0 opacity-45"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>

              <tbody>
                {showSkeleton ? (
                  Array.from({ length: skeletonRows }).map((_, rowIdx) => (
                    <tr key={`skeleton-${rowIdx}`} className="hairline-b">
                      {columns.map((_, colIdx) => (
                        <td
                          key={`skeleton-${rowIdx}-${colIdx}`}
                          className="px-3 py-3 first:pl-1 last:pr-1"
                        >
                          <Skeleton
                            className={cn(
                              "h-4",
                              colIdx === 0
                                ? "w-44"
                                : colIdx === columns.length - 1
                                  ? "ml-auto w-16"
                                  : "w-24",
                            )}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="py-6">
                      {emptyState ?? (
                        <p className="py-6 text-center text-sm text-content-secondary">
                          No matching records found.
                        </p>
                      )}
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => {
                    const clickable = Boolean(onRowClick);
                    return (
                      <tr
                        key={row.id}
                        data-selected={row.getIsSelected() ? "true" : undefined}
                        onClick={
                          clickable
                            ? (event) => {
                                const target = event.target as HTMLElement | null;
                                if (
                                  target?.closest(
                                    'a, button, input, select, textarea, [role="checkbox"], [data-row-click-stop="true"]',
                                  )
                                ) {
                                  return;
                                }
                                onRowClick?.(row.original);
                              }
                            : undefined
                        }
                        className={cn(
                          "hairline-b transition-colors duration-100",
                          clickable && "cursor-pointer hover:bg-surface-hover/55",
                          !clickable && "hover:bg-surface-hover/35",
                          row.getIsSelected() && "bg-accent-soft/45",
                        )}
                      >
                        {row.getAllCells().map((cell) => {
                          const alignRight =
                            (cell.column.columnDef.meta as { align?: "left" | "right" } | undefined)
                              ?.align === "right";
                          return (
                            <td
                              key={cell.id}
                              className={cn(
                                "px-3 py-2.5 align-middle text-content-primary first:pl-1 last:pr-1",
                                alignRight && "text-right tabular-nums",
                              )}
                            >
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Pagination footer */}
      {pagination && !showSkeleton && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-content-secondary">
          <div className="flex items-center gap-3 tabular-nums">
            {pagination.mode === "offset" ? (
              <span>
                {pagination.total === 0
                  ? "0 results"
                  : `Showing ${(pagination.page - 1) * pagination.pageSize + 1}–${Math.min(
                      pagination.page * pagination.pageSize,
                      pagination.total,
                    )} of ${pagination.total.toLocaleString()}`}
              </span>
            ) : (
              <span>
                {pagination.summaryLabel ??
                  (pagination.itemCount === 0
                    ? "0 results"
                    : `Page ${pagination.pageIndex + 1} (${pagination.itemCount} shown)`)}
              </span>
            )}

            {pagination.onPageSizeChange && (
              <label className="hidden items-center gap-1.5 text-content-tertiary sm:inline-flex">
                <span>Rows</span>
                <select
                  aria-label="Rows per page"
                  value={pagination.pageSize}
                  onChange={(e) => pagination.onPageSizeChange?.(Number(e.target.value))}
                  className="h-7 cursor-pointer rounded-md border border-border-subtle bg-surface-raised px-1.5 text-xs text-content-primary focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {(pagination.pageSizeOptions ?? [15, 25, 50]).map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <nav aria-label="Pagination" className="flex items-center gap-1">
            {pagination.mode === "offset" ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  iconSide="left"
                  disabled={pagination.page <= 1 || isFetching}
                  onClick={() => pagination.onPageChange(pagination.page - 1)}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </Button>

                <div className="hidden items-center gap-0.5 sm:flex">
                  {getVisiblePageNumbers(pagination.page, totalPages).map((entry, idx) =>
                    entry === "ellipsis" ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-content-tertiary select-none"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={entry}
                        type="button"
                        aria-current={entry === pagination.page ? "page" : undefined}
                        disabled={isFetching}
                        onClick={() => pagination.onPageChange(entry)}
                        className={cn(
                          "inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium tabular-nums transition-colors",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                          entry === pagination.page
                            ? "bg-primary text-primary-foreground"
                            : "text-content-secondary hover:bg-surface-hover hover:text-content-primary",
                        )}
                      >
                        {entry}
                      </button>
                    ),
                  )}
                </div>

                <Button
                  size="sm"
                  variant="ghost"
                  iconSide="right"
                  disabled={pagination.page >= totalPages || isFetching}
                  onClick={() => pagination.onPageChange(pagination.page + 1)}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  iconSide="left"
                  disabled={!pagination.hasPreviousPage || isFetching}
                  onClick={pagination.onPreviousPage}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  iconSide="right"
                  disabled={!pagination.hasNextPage || isFetching}
                  onClick={pagination.onNextPage}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
