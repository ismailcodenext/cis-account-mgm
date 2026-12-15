import fs from "fs";
import path from "path";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getFirstAllowedWorkspacePath } from "@/lib/rbac";
import { LoginShell } from "@/components/auth/LoginShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: "Sign In | CIS Accounts Management",
  },
};

function detectLocalVideos(): string[] {
  const videosDir = path.join(process.cwd(), "public", "videos");
  try {
    if (!fs.existsSync(videosDir)) {
      return ["/videos/bd-1.mp4"];
    }
    const mp4Files = fs
      .readdirSync(videosDir)
      .filter((file) => file.toLowerCase().endsWith(".mp4"))
      .filter((file) => {
        try {
          const stat = fs.statSync(path.join(videosDir, file));
          return stat.isFile() && stat.size > 0;
        } catch {
          return false;
        }
      })
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((file) => `/videos/${file}`);

    return mp4Files.length > 0 ? mp4Files : ["/videos/bd-1.mp4"];
  } catch {
    return ["/videos/bd-1.mp4"];
  }
}

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const auth = await getCurrentSession();
  if (auth) {
    redirect(getFirstAllowedWorkspacePath(auth));
  }

  const params = await searchParams;
  const videoSources = detectLocalVideos();

  return <LoginShell videoSources={videoSources} nextPath={params.next} />;
}
