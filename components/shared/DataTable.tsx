"use client";

import * as React from "react";
import {
  type Cell,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  searchPlaceholder?: string;
  pageSize?: number;
  toolbarExtra?: React.ReactNode;
  emptyMessage?: string;
  onRowClick?: (row: TData) => void;
  /** Optional custom glassmorphic mobile card renderer (< 768px) */
  renderMobileCard?: (row: TData) => React.ReactNode;
  /** Optional summary card rendered below mobile cards */
  mobileFooter?: React.ReactNode;
}

function getCellHeaderLabel<TData, TValue>(
  cell: Cell<TData, TValue>
): string {
  const header = cell.column.columnDef.header;
  if (typeof header === "string") return header;
  return cell.column.id
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .trim();
}

export function DataTable<TData, TValue>({
  columns,
  data,
  searchPlaceholder = "Search records...",
  pageSize = 10,
  toolbarExtra,
  emptyMessage = "No matching records found.",
  onRowClick,
  renderMobileCard,
  mobileFooter,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  );
  const [globalFilter, setGlobalFilter] = React.useState("");

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
    initialState: {
      pagination: {
        pageSize,
      },
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const rows = table.getRowModel().rows;
  const filteredTotal = table.getFilteredRowModel().rows.length;

  return (
    <div className="space-y-3.5 min-w-0">
      {/* Adaptive Search & Filter Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={globalFilter ?? ""}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 sm:h-9 pl-9 rounded-xl bg-white/85 border-slate-200/85 backdrop-blur-sm"
          />
        </div>
        {toolbarExtra && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
            {toolbarExtra}
          </div>
        )}
      </div>

      {/* MOBILE CARD VIEW (< 768px) — Zero Horizontal Scroll */}
      <div className="block md:hidden space-y-3">
        {rows.length > 0 ? (
          rows.map((row) => {
            if (renderMobileCard) {
              return (
                <div
                  key={row.id}
                  onClick={
                    onRowClick ? () => onRowClick(row.original) : undefined
                  }
                  className={cn(
                    "rounded-2xl border border-white/90 bg-white/88 p-4 ring-1 ring-slate-200/75 shadow-[0_8px_24px_-12px_rgba(15,43,110,0.09)] backdrop-blur-xl transition-all",
                    onRowClick &&
                      "cursor-pointer active:scale-[0.995] hover:border-[#1668E8]/40"
                  )}
                >
                  {renderMobileCard(row.original)}
                </div>
              );
            }

            // Automatic Smart Card Fallback using TanStack row.getVisibleCells()
            const visibleCells = row.getVisibleCells();
            const titleCell = visibleCells[0];
            const footerCells = visibleCells.filter(
              (c) =>
                c.column.id === "actions" || c.column.id === "metadata"
            );
            const badgeCell = visibleCells.find(
              (c, idx) =>
                idx > 0 &&
                !footerCells.includes(c) &&
                /status|amount|balance|net/i.test(c.column.id)
            );
            const bodyCells = visibleCells.filter(
              (c, idx) =>
                idx > 0 && c !== badgeCell && !footerCells.includes(c)
            );

            return (
              <div
                key={row.id}
                onClick={
                  onRowClick ? () => onRowClick(row.original) : undefined
                }
                className={cn(
                  "rounded-2xl border border-white/90 bg-white/88 p-4 ring-1 ring-slate-200/75 shadow-[0_8px_24px_-12px_rgba(15,43,110,0.09)] backdrop-blur-xl",
                  onRowClick && "cursor-pointer active:scale-[0.995]"
                )}
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {titleCell &&
                      flexRender(
                        titleCell.column.columnDef.cell,
                        titleCell.getContext()
                      )}
                  </div>
                  {badgeCell && (
                    <div className="shrink-0">
                      {flexRender(
                        badgeCell.column.columnDef.cell,
                        badgeCell.getContext()
                      )}
                    </div>
                  )}
                </div>

                {/* Label-Value Body Grid */}
                {bodyCells.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-slate-100 pt-3">
                    {bodyCells.map((cell) => (
                      <div key={cell.id} className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          {getCellHeaderLabel(cell)}
                        </p>
                        <div className="mt-0.5 text-xs font-medium text-slate-900 font-tabular [&>span]:text-left">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Action Footer Bar */}
                {footerCells.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    {footerCells.map((cell) => (
                      <React.Fragment key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="rounded-2xl border border-white/90 bg-white/85 p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200/70 backdrop-blur-xl">
            {emptyMessage}
          </div>
        )}

        {mobileFooter}
      </div>

      {/* DESKTOP / TABLET TABLE VIEW (>= 768px) */}
      <div className="hidden md:block overflow-hidden rounded-2xl border border-white/90 bg-white/85 ring-1 ring-slate-200/70 shadow-[0_10px_30px_-12px_rgba(15,43,110,0.07)] backdrop-blur-xl">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id} className="whitespace-nowrap">
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors cursor-pointer uppercase"
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </button>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  onClick={
                    onRowClick ? () => onRowClick(row.original) : undefined
                  }
                  className={onRowClick ? "cursor-pointer" : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-28 text-center text-sm text-slate-500"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Responsive Touch-Friendly Pagination */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
        <div className="text-center sm:text-left">
          Showing{" "}
          <span className="font-medium text-slate-800 font-tabular">
            {filteredTotal === 0
              ? 0
              : table.getState().pagination.pageIndex *
                  table.getState().pagination.pageSize +
                1}
          </span>{" "}
          to{" "}
          <span className="font-medium text-slate-800 font-tabular">
            {Math.min(
              (table.getState().pagination.pageIndex + 1) *
                table.getState().pagination.pageSize,
              filteredTotal
            )}
          </span>{" "}
          of{" "}
          <span className="font-medium text-slate-800 font-tabular">
            {filteredTotal}
          </span>{" "}
          record(s)
        </div>
        <div className="flex items-center justify-center sm:justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            className="min-h-[40px] sm:min-h-[32px] px-3.5 rounded-xl"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </Button>
          <span className="px-2 font-medium text-slate-700 whitespace-nowrap font-tabular">
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {Math.max(1, table.getPageCount())}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="min-h-[40px] sm:min-h-[32px] px-3.5 rounded-xl"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
