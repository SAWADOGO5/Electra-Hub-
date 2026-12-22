import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Navigation } from "@/components/layout/navigation";
import { Wordmark } from "@/components/ui/brand";
import { countFollowRequests, countReports } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireMember();
  const [requests, reports] = await Promise.all([countFollowRequests(me.id), me.role ? countReports() : null]);
  return (
    <div className="mx-auto max-w-5xl lg:flex lg:gap-10 lg:px-6">
      <Navigation username={me.username} requests={requests} reports={reports} />
      <div className="min-w-0 flex-1 pb-24 lg:max-w-2xl lg:pb-12">
        <header className="flex min-h-16 items-center justify-between px-4 lg:hidden">
          <Link href="/fil" aria-label="VELORA, fil">
            <Wordmark />
          </Link>
          {reports !== null && (
            <Link href="/moderation" className="flex min-h-11 items-center gap-2 text-sm text-gold">
              <ShieldCheck className="size-5" strokeWidth={1.75} aria-hidden />
              Modération{reports > 0 && ` (${reports})`}
            </Link>
          )}
        </header>
        <main className="px-3 sm:px-4 lg:pt-8">{children}</main>
      </div>
    </div>
  );
}
