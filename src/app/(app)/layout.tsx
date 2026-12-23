import { Search, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Navigation } from "@/components/layout/navigation";
import { PushSync } from "@/components/notifications/push";
import { Avatar } from "@/components/profile/avatar";
import { SettingsProvider } from "@/components/settings-context";
import { Wordmark } from "@/components/ui/brand";
import { Toaster } from "@/components/ui/toast";
import { countFollowRequests, countNotifications, countReports, countUnreadConversations } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

const icon = "flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full text-gold";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireMember();
  const [requests, unread, messages, reports, settings] = await Promise.all([
    countFollowRequests(me.id),
    countNotifications(me.id),
    countUnreadConversations(),
    me.role ? countReports() : null,
    getSettings(me.id),
  ]);
  return (
    <div className="mx-auto max-w-5xl lg:flex lg:gap-10 lg:px-6">
      <Navigation username={me.username} requests={requests} unread={unread} messages={messages} reports={reports} />
      <div className="min-w-0 flex-1 pb-24 lg:max-w-2xl lg:pb-12">
        <header className="flex min-h-16 items-center gap-1 pl-4 pr-3 lg:hidden">
          <Link href="/fil" aria-label="VELORA, accueil" className="mr-auto">
            <Wordmark />
          </Link>
          {reports !== null && (
            <Link href="/moderation" aria-label={`Modération : ${reports} à traiter`} className={icon}>
              <ShieldCheck className="size-6" strokeWidth={1.6} aria-hidden />
              {reports > 0 && <span className="text-sm font-semibold">{reports}</span>}
            </Link>
          )}
          <Link href="/marche" aria-label="Marché" className={icon}>
            <Store className="size-6" strokeWidth={1.6} aria-hidden />
          </Link>
          <Link href="/recherche" aria-label="Recherche" className={icon}>
            <Search className="size-6" strokeWidth={1.6} aria-hidden />
          </Link>
          <Link href={`/u/${me.username}`} aria-label="Mon profil" className={icon}>
            <Avatar person={me} size="sm" />
          </Link>
        </header>
        <main className="px-3 sm:px-4 lg:pt-8">
          <SettingsProvider dataSaver={settings.data_saver} sounds={settings.sounds}>
            {children}
          </SettingsProvider>
        </main>
      </div>
      <PushSync me={me.id} />
      <Toaster />
    </div>
  );
}
