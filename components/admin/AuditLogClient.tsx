"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Code2, RotateCcw, Shield } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/utils";
import type { SerializedAuditLogRow } from "@/types";

function getActionBadgeVariant(
  action: string
): "emerald" | "red" | "amber" | "blue" | "indigo" | "secondary" {
  if (action.includes("FAILED") || action.includes("DELETED")) return "red";
  if (action.includes("LOGIN") || action.includes("CREATED")) return "emerald";
  if (
    action.includes("STATUS") ||
    action.includes("LOGOUT") ||
    action.includes("REVOKED") ||
    action.includes("PASSWORD")
  ) {
    return "amber";
  }
  if (action.includes("ROLE") || action.includes("PROJECT")) return "indigo";
  return "blue";
}

export function AuditLogClient({ logs }: { logs: SerializedAuditLogRow[] }) {
  const [actorFilter, setActorFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [inspectLog, setInspectLog] = useState<SerializedAuditLogRow | null>(
    null
  );
  const [expandedJsonId, setExpandedJsonId] = useState<string | null>(null);

  const actorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) {
      const key = log.actorEmail ?? "__system__";
      const label = log.actorEmail
        ? `${log.actorName} (${log.actorEmail})`
        : "System / Unauthenticated";
      map.set(key, label);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [logs]);

  const actionOptions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs]
  );

  const entityOptions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entityType))).sort(),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;

    return logs.filter((log) => {
      const actorKey = log.actorEmail ?? "__system__";
      if (actorFilter !== "ALL" && actorKey !== actorFilter) return false;
      if (actionFilter !== "ALL" && log.action !== actionFilter) return false;
      if (entityFilter !== "ALL" && log.entityType !== entityFilter) return false;

      const createdMs = new Date(log.createdAt).getTime();
      if (fromMs !== null && createdMs < fromMs) return false;
      if (toMs !== null && createdMs > toMs) return false;

      return true;
    });
  }, [logs, actorFilter, actionFilter, entityFilter, dateFrom, dateTo]);

  const hasActiveFilters =
    actorFilter !== "ALL" ||
    actionFilter !== "ALL" ||
    entityFilter !== "ALL" ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const resetFilters = () => {
    setActorFilter("ALL");
    setActionFilter("ALL");
    setEntityFilter("ALL");
    setDateFrom("");
    setDateTo("");
  };

  const columns = useMemo<ColumnDef<SerializedAuditLogRow>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs font-mono text-slate-600 whitespace-nowrap">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        accessorKey: "actorName",
        header: "Actor",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-slate-900 text-xs">
              {row.original.actorName}
            </p>
            {row.original.actorEmail && (
              <p className="text-[11px] text-slate-500">
                {row.original.actorEmail}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "action",
        header: "Action",
        cell: ({ row }) => (
          <Badge variant={getActionBadgeVariant(row.original.action)}>
            {row.original.action}
          </Badge>
        ),
      },
      {
        accessorKey: "entityType",
        header: "Entity",
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-medium text-slate-800">
              {row.original.entityType}
            </span>
            {row.original.entityId && (
              <p className="font-mono text-[11px] text-slate-400 truncate max-w-[140px]">
                {row.original.entityId}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "ipAddress",
        header: "IP Address",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {row.original.ipAddress ?? "—"}
          </span>
        ),
      },
      {
        id: "metadata",
        header: "Metadata",
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              setInspectLog(row.original);
            }}
          >
            <Code2 className="h-3.5 w-3.5" />
            Inspect JSON
          </Button>
        ),
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title="Security & Audit Logs"
        badge="Read-Only · Immutable Trail"
        badgeVariant="indigo"
      />

      {/* Filter Bar */}
      <div className="mb-4 rounded-2xl border border-white/90 bg-white/85 p-4 ring-1 ring-slate-200/70 shadow-xs backdrop-blur-xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 @[1020px]/main:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Actor
            </label>
            <Select value={actorFilter} onValueChange={setActorFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Actors" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Actors</SelectItem>
                {actorOptions.map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Action Type
            </label>
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Actions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Actions</SelectItem>
                {actionOptions.map((act) => (
                  <SelectItem key={act} value={act}>
                    {act}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Entity Type
            </label>
            <Select value={entityFilter} onValueChange={setEntityFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Entities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Entities</SelectItem>
                {entityOptions.map((ent) => (
                  <SelectItem key={ent} value={ent}>
                    {ent}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor="audit-from-date"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              From Date
            </label>
            <DatePicker
              id="audit-from-date"
              size="sm"
              clearable
              placeholder="From date"
              value={dateFrom}
              onChange={(next) => {
                setDateFrom(next);
                if (dateTo && next && next > dateTo) setDateTo(next);
              }}
            />
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor="audit-to-date"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              To Date
            </label>
            <div className="flex items-center gap-2">
              <DatePicker
                id="audit-to-date"
                size="sm"
                clearable
                align="end"
                placeholder="To date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={setDateTo}
              />
              {hasActiveFilters && (
                <Button
                  size="icon"
                  variant="outline"
                  title="Reset filters"
                  onClick={resetFilters}
                  className="shrink-0"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredLogs}
        pageSize={15}
        searchPlaceholder="Search audit entries by actor, action, IP, or entity..."
        emptyMessage="No audit log records match the selected filters."
        onRowClick={(row) => setInspectLog(row)}
        renderMobileCard={(log) => {
          const isExpanded = expandedJsonId === log.id;
          return (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={getActionBadgeVariant(log.action)}>
                  {log.action}
                </Badge>
                <span className="font-mono text-[11px] text-slate-500">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-950">
                  {log.actorName}
                </p>
                {log.actorEmail && (
                  <p className="text-xs text-slate-500 truncate">
                    {log.actorEmail}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100 text-xs">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Entity
                  </p>
                  <p className="mt-0.5 font-medium text-slate-900 truncate">
                    {log.entityType}
                  </p>
                  {log.entityId && (
                    <p className="font-mono text-[10px] text-slate-400 truncate">
                      {log.entityId}
                    </p>
                  )}
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    IP Address
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-700 truncate">
                    {log.ipAddress ?? "—"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="flex-1 min-h-[36px] rounded-xl text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedJsonId((prev) =>
                      prev === log.id ? null : log.id
                    );
                  }}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {isExpanded ? "Hide JSON" : "Toggle JSON"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="min-h-[36px] rounded-xl text-xs text-[#0B46B8]"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectLog(log);
                  }}
                >
                  Full Details
                </Button>
              </div>

              {isExpanded && (
                <pre
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-52 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-emerald-300"
                >
                  {JSON.stringify(log.metadata ?? {}, null, 2)}
                </pre>
              )}
            </div>
          );
        }}
      />

      <Dialog
        open={Boolean(inspectLog)}
        onOpenChange={(open) => {
          if (!open) setInspectLog(null);
        }}
      >
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader icon={<Shield className="h-4 w-4" />}>
            <DialogTitle>Audit Record Detail</DialogTitle>
            <DialogDescription>
              Recorded {formatDateTime(inspectLog?.createdAt)} · ID{" "}
              <span className="font-mono text-slate-700">{inspectLog?.id}</span>
            </DialogDescription>
          </DialogHeader>

          {inspectLog && (
            <DialogBody className="space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-slate-500">Actor</span>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {inspectLog.actorName}
                  </p>
                  {inspectLog.actorEmail && (
                    <p className="text-slate-500">{inspectLog.actorEmail}</p>
                  )}
                </div>
                <div>
                  <span className="text-slate-500">Action</span>
                  <div className="mt-1">
                    <Badge variant={getActionBadgeVariant(inspectLog.action)}>
                      {inspectLog.action}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Entity</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {inspectLog.entityType}{" "}
                    {inspectLog.entityId ? `(${inspectLog.entityId})` : ""}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">IP Address</span>
                  <p className="mt-0.5 font-mono text-slate-800">
                    {inspectLog.ipAddress ?? "Unknown"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500">User-Agent</span>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-slate-700">
                    {inspectLog.userAgent ?? "Not captured"}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Structured JSON Metadata
                </p>
                <pre className="overflow-x-auto rounded-xl bg-[#0F172A] p-3.5 font-mono text-xs leading-relaxed text-emerald-300">
                  {JSON.stringify(inspectLog.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </DialogBody>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-4"
              onClick={() => setInspectLog(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
