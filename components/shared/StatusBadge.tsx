import { Badge } from "@/components/ui/badge";

const STATUS_STYLE_MAP: Record<
  string,
  "emerald" | "amber" | "red" | "blue" | "secondary" | "indigo" | "outline"
> = {
  Approved: "emerald",
  Cleared: "emerald",
  Settled: "emerald",
  Active: "emerald",
  Paid: "emerald",
  Balanced: "emerald",
  Submitted: "blue",
  Issued: "blue",
  "In Progress": "blue",
  "Pending Encashment": "amber",
  "Pending Approval": "amber",
  Partial: "amber",
  Unsettled: "amber",
  "Overdue (>3d)": "red",
  Overdue: "red",
  Void: "red",
  Rejected: "red",
  Dishonored: "red",
  Cancelled: "red",
  Inactive: "red",
  Locked: "red",
  Archived: "secondary",
  Draft: "secondary",
  Pending: "amber",
  System: "blue",
  Cash: "secondary",
  Bank: "emerald",
  MFS: "indigo",
  Unused: "outline",
  "Liability Only": "indigo",
};

export function StatusBadge({ status }: { status: string }) {
  const variant = STATUS_STYLE_MAP[status] ?? "secondary";
  return <Badge variant={variant}>{status}</Badge>;
}
