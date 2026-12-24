import type { ReactNode } from "react";
import { Navigation } from "@/components/layout/navigation";
import { PushSync } from "@/components/notifications/push";
import { SettingsProvider } from "@/components/settings-context";
import { Toaster } from "@/components/ui/toast";
import { countFollowRequests, countNotifications, countReports, countUnreadConversations } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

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
      <Navigation me={me} requests={requests} unread={unread} messages={messages} reports={reports} />
      <div className="min-w-0 flex-1 pb-24 lg:max-w-2xl lg:pb-12">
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
