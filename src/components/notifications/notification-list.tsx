"use client";

import { BadgeCheck, FileText, Gift, Heart, Megaphone, MessageCircle, Package, Share2, Star, Store, UserRoundCheck, UserRoundPlus, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { markNotificationsRead } from "@/actions/notifications";
import { Avatar, VerifiedBadge } from "@/components/profile/avatar";
import { GEMS, type Gem } from "@/components/ui/gems";
import { timeAgo } from "@/lib/locale";
import type { Notification } from "@/lib/types";
import { isAdNotification, NOTIFICATION_TEXT, notificationUrl } from "../../../supabase/functions/push/message";

const MARK: Partial<Record<Notification["type"], [LucideIcon, Gem]>> = {
  follow: [UserRoundPlus, "sapphire"],
  follow_request: [UserRoundPlus, "amethyst"],
  follow_accepted: [UserRoundCheck, "emerald"],
  reaction: [Heart, "ruby"],
  comment: [MessageCircle, "turquoise"],
  reply: [MessageCircle, "amber"],
  share: [Share2, "emerald"],
  referral: [Gift, "amber"],
  review: [Star, "gold"],
  review_reply: [MessageCircle, "turquoise"],
  order_new: [Package, "gold"],
  order_update: [Package, "sapphire"],
  order_received: [Package, "emerald"],
  order_cancelled: [Package, "ruby"],
  quote_request: [FileText, "amethyst"],
  quote_new: [FileText, "emerald"],
  admin_shop: [Store, "emerald"],
  admin_ad: [Megaphone, "amber"],
  admin_payment: [Wallet, "emerald"],
  admin_badge: [BadgeCheck, "emerald"],
};
function Mark({ type }: { type: Notification["type"] }) {
  const mark = MARK[type];
  if (!mark) return null;
  const [Icon, gem] = mark;
  return (
    <span className="absolute -bottom-1 -right-1 rounded-full bg-surface" aria-hidden>
      <span className={`grid size-6 place-items-center rounded-full border ${GEMS[gem]}`}>
        <Icon className="size-3.5" strokeWidth={2} />
      </span>
    </span>
  );
}

// Un paiement sans publication concerne le badge.
const isAd = (n: Notification) => isAdNotification(n.type) && !(n.type === "payment_missing" && !n.post_id);
const target = (n: Notification) => notificationUrl(n.type, n.actor?.username, n.post_id);

export function NotificationList({ items }: { items: Notification[] }) {
  // Retenues à l'ouverture : les nouveautés restent repérables une fois marquées comme lues.
  const [fresh] = useState(() => new Set(items.filter((n) => !n.read_at).map((n) => n.id)));
  const hasUnread = items.some((n) => !n.read_at);
  useEffect(() => {
    if (hasUnread) markNotificationsRead().catch(() => {});
  }, [hasUnread]);
  return (
    <ul className="divide-y divide-line">
      {items.map((n) => {
        const isNew = fresh.has(n.id) || !n.read_at;
        const excerpt = n.comment?.media_seconds ? "Commentaire vocal" : (n.comment?.body ?? n.post?.body);
        return (
          <li key={n.id}>
            <Link href={target(n)} className={`flex gap-3 px-4 py-3 ${isNew ? "bg-raised" : ""}`}>
              {n.actor ? (
                <span className="relative size-11 shrink-0">
                  <Avatar person={n.actor} />
                  <Mark type={n.type} />
                </span>
              ) : (
                <span className={`grid size-11 shrink-0 place-items-center rounded-full border ${isAd(n) ? GEMS.amber : GEMS.emerald}`} aria-hidden>
                  {n.type.startsWith("shop_") ? <Store className="size-5" strokeWidth={1.6} /> : isAd(n) ? <Megaphone className="size-5" strokeWidth={1.6} /> : <VerifiedBadge className="size-6" />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block break-words">
                  {n.actor && <strong>{n.actor.display_name}</strong>} {NOTIFICATION_TEXT[n.type]}
                </span>
                {excerpt && (
                  <span dir="auto" className="block truncate text-sm text-muted">
                    {excerpt}
                  </span>
                )}
                <time dateTime={n.created_at} suppressHydrationWarning className="block text-sm text-muted">
                  {timeAgo(n.created_at)}
                </time>
              </span>
              {isNew && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accent" role="img" aria-label="Nouveau" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
