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
  Inactive: "red",
  Locked: "red",
  Draft: "secondary",
  Unused: "outline",
  "Liability Only": "indigo",
};

export function StatusBadge({ status }: { status: string }) {
  const variant = STATUS_STYLE_MAP[status] ?? "secondary";
  return <Badge variant={variant}>{status}</Badge>;
}
