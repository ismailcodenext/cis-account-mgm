"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  changeOwnPasswordAction,
  revokeOtherSessionsAction,
  revokeOwnSessionAction,
} from "@/actions/profile.actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import type { WorkspaceSummary } from "@/types";

interface ProfileSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

interface ProfileClientProps {
  user: {
    name: string;
    email: string;
    username: string;
    phone: string | null;
    designation: string | null;
    roleName: string;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
  };
  workspaces: WorkspaceSummary[];
  permissionsCount: number;
  sessions: ProfileSession[];
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

function summarizeUserAgent(ua: string | null): string {
  if (!ua) return "Unknown Device";
  const browser = ua.includes("Edg/")
    ? "Microsoft Edge"
    : ua.includes("Chrome/")
    ? "Google Chrome"
    : ua.includes("Firefox/")
    ? "Mozilla Firefox"
    : ua.includes("Safari/")
    ? "Safari"
    : "Web Browser";
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS X")
    ? "macOS"
    : ua.includes("Linux")
    ? "Linux"
    : ua.includes("Android")
    ? "Android"
    : ua.includes("iPhone")
    ? "iOS"
    : "Desktop";
  return `${browser} on ${os}`;
}

export function ProfileClient({
  user,
  workspaces,
  permissionsCount,
  sessions,
}: ProfileClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pwFeedback, setPwFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [sessionFeedback, setSessionFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onChangePassword = (values: PasswordFormValues) => {
    setPwFeedback(null);
    startTransition(async () => {
      const result = await changeOwnPasswordAction(values);
      if (!result.success) {
        setPwFeedback({
          type: "error",
          text: result.error ?? "Password update failed.",
        });
        return;
      }
      reset();
      setPwFeedback({
        type: "success",
        text: result.message ?? "Password updated.",
      });
      router.refresh();
    });
  };

  const handleRevokeSession = (sessionId: string) => {
    setSessionFeedback(null);
    startTransition(async () => {
      const result = await revokeOwnSessionAction(sessionId);
      if (!result.success) {
        setSessionFeedback({
          type: "error",
          text: result.error ?? "Failed to revoke session.",
        });
        return;
      }
      if (result.data?.signedOutSelf) {
        router.replace("/login");
        router.refresh();
        return;
      }
      setSessionFeedback({
        type: "success",
        text: result.message ?? "Session revoked.",
      });
      router.refresh();
    });
  };

  const handleRevokeOthers = () => {
    setSessionFeedback(null);
    startTransition(async () => {
      const result = await revokeOtherSessionsAction();
      if (!result.success) {
        setSessionFeedback({
          type: "error",
          text: result.error ?? "Failed to revoke other sessions.",
        });
        return;
      }
      setSessionFeedback({
        type: "success",
        text: result.message ?? "Other sessions revoked.",
      });
      router.refresh();
    });
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div>
      <PageHeader
        title="Profile & Active Sessions"
        description="Review your CIS workspace access, rotate your password, and manage live database-backed sessions."
        badge={user.roleName}
        badgeVariant="default"
      />

      {user.mustChangePassword && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-semibold">Password Update Required</p>
            <p className="text-xs text-amber-800 mt-0.5">
              An administrator flagged your account for an immediate password
              change. Please update your password below before continuing.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account Overview + Change Password */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Identity &amp; Workspace Scope</CardTitle>
              <CardDescription>
                Server-verified account profile &amp; workspace scope
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Full Name</span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {user.name}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Username</span>
                  <p className="font-mono text-slate-900 mt-0.5">
                    @{user.username}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Email</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {user.email}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Designation</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {user.designation ?? "—"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Last Login</span>
                  <p className="text-slate-700 mt-0.5">
                    {formatDateTime(user.lastLoginAt)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">RBAC Permissions</span>
                  <p className="text-slate-700 mt-0.5 font-medium">
                    {permissionsCount} granted
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500 mb-2">
                  Authorized Workspaces
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {workspaces.map((ws) => (
                    <Badge
                      key={ws.id}
                      variant={ws.isGeneral ? "amber" : "outline"}
                    >
                      {ws.code}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-slate-600" />
                Change Password
              </CardTitle>
              <CardDescription>
                Updating your password immediately revokes all other active
                sessions across devices.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSubmit(onChangePassword)}
                className="space-y-4"
              >
                {pwFeedback && (
                  <div
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                      pwFeedback.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-red-200 bg-red-50 text-red-700"
                    }`}
                  >
                    {pwFeedback.type === "success" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <span>{pwFeedback.text}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="currentPassword">Current Password</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    disabled={isPending}
                    {...register("currentPassword")}
                  />
                  {errors.currentPassword && (
                    <p className="text-xs text-red-600">
                      {errors.currentPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters"
                    disabled={isPending}
                    {...register("newPassword")}
                  />
                  {errors.newPassword && (
                    <p className="text-xs text-red-600">
                      {errors.newPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    disabled={isPending}
                    {...register("confirmPassword")}
                  />
                  {errors.confirmPassword && (
                    <p className="text-xs text-red-600">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button type="submit" disabled={isPending} className="w-full">
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Updating Password...
                    </>
                  ) : (
                    "Update Password & Rotate Session"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Active Sessions Panel */}
        <div className="lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0 border-b border-slate-100">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Active Sessions ({sessions.length})
                </CardTitle>
                <CardDescription className="mt-1">
                  Sessions are server-verified on every request. Revoke any
                  unrecognized session immediately.
                </CardDescription>
              </div>
              {otherSessionsCount > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  disabled={isPending}
                  onClick={handleRevokeOthers}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out Others ({otherSessionsCount})
                </Button>
              )}
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {sessionFeedback && (
                <div
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                    sessionFeedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {sessionFeedback.type === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{sessionFeedback.text}</span>
                </div>
              )}

              {sessions.map((session) => (
                <div
                  key={session.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
                    session.isCurrent
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Laptop className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {summarizeUserAgent(session.userAgent)}
                        </p>
                        {session.isCurrent && (
                          <Badge variant="emerald">Current Device</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono">
                        IP: {session.ipAddress ?? "Unknown"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Signed in: {formatDateTime(session.createdAt)} · Expires:{" "}
                        {formatDateTime(session.expiresAt)}
                      </p>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700 shrink-0"
                    onClick={() => handleRevokeSession(session.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {session.isCurrent ? "Sign Out" : "Revoke"}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
