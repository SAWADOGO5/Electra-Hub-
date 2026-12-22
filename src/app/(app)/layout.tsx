import Link from "next/link";
import type { ReactNode } from "react";
import { Navigation } from "@/components/layout/navigation";
import { Wordmark } from "@/components/ui/brand";
import { countFollowRequests } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireMember();
  const requests = await countFollowRequests(me.id);
  return (
    <div className="mx-auto max-w-5xl lg:flex lg:gap-10 lg:px-6">
      <Navigation username={me.username} requests={requests} />
      <div className="min-w-0 flex-1 pb-24 lg:max-w-2xl lg:pb-12">
        <header className="px-4 py-4 lg:hidden">
          <Link href="/fil" aria-label="VELORA, fil">
            <Wordmark />
          </Link>
        </header>
        <main className="px-3 sm:px-4 lg:pt-8">{children}</main>
      </div>
    </div>
  );
}
