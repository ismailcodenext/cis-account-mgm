import { ArrowUpRight } from "lucide-react";

export function WorkspaceFooter() {
  return (
    <footer className="mt-10 w-full border-t border-slate-200/80 pt-4 pb-6 pr-16 sm:pr-20">
      <div className="flex flex-col items-center justify-between gap-1.5 text-center sm:flex-row sm:text-left">
        <p className="text-xs text-slate-500">
          &copy; 2026 Community Initiative Society
        </p>
        <p className="text-xs text-slate-500">
          Developed by{" "}
          <a
            href="https://codenextit.com.bd/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-semibold text-[#0B46B8] transition-colors hover:text-[#1668E8]"
          >
            <span>CodeNext IT</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </p>
      </div>
    </footer>
  );
}
