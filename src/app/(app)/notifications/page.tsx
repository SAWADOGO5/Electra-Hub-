import { NotificationList } from "@/components/notifications/notification-list";
import { PushSettings } from "@/components/notifications/push";
import { EmptyState } from "@/components/ui/states";
import { getNotifications } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { isStoreApp } from "@/lib/store";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const me = await requireMember();
  const [store, all] = await Promise.all([isStoreApp(), getNotifications(me.id)]);
  // Rien sur le paiement dans l'application Play Store.
  const items = store ? all.filter((n) => n.type !== "sponsor_to_pay" && n.type !== "payment_missing" && !n.type.startsWith("badge_")) : all;
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Notifications</h1>
      <PushSettings me={me.id} compact />
      <div className="sheet overflow-hidden">
        {items.length ? (
          <NotificationList items={items} />
        ) : (
          <EmptyState title="Aucune notification">Les réactions, commentaires et abonnements qui vous concernent s&apos;afficheront ici.</EmptyState>
        )}
      </div>
    </div>
  );
}
