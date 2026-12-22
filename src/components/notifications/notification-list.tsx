"use client";

import { Heart, Megaphone, MessageCircle, UserRoundCheck, UserRoundPlus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { markNotificationsRead } from "@/actions/notifications";
import { Avatar, VerifiedBadge } from "@/components/profile/avatar";
import { GEMS, type Gem } from "@/components/ui/gems";
import { timeAgo } from "@/lib/locale";
import type { Notification } from "@/lib/types";

const TEXT: Record<Notification["type"], string> = {
  follow: "s'est abonné à vous.",
  follow_request: "demande à s'abonner à vous.",
  follow_accepted: "a accepté votre demande d'abonnement.",
  reaction: "a réagi à votre publication.",
  comment: "a commenté votre publication.",
  reply: "a répondu à votre commentaire.",
  verified: "Votre compte est vérifié. Le badge apparaît à côté de votre nom.",
  verification_refused: "Votre demande de badge a été refusée.",
  unverified: "Votre badge de vérification a été retiré.",
  sponsor_to_pay: "Votre publicité est acceptée. Il reste à la payer.",
  payment_missing: "Votre paiement n'a pas été retrouvé. Vérifiez le numéro de transaction.",
  sponsor_active: "Votre publicité est en ligne.",
  sponsor_refused: "Votre demande de publicité a été refusée.",
  sponsor_stopped: "Votre publicité a été arrêtée.",
};

const MARK: Partial<Record<Notification["type"], [LucideIcon, Gem]>> = {
  follow: [UserRoundPlus, "sapphire"],
  follow_request: [UserRoundPlus, "amethyst"],
  follow_accepted: [UserRoundCheck, "emerald"],
  reaction: [Heart, "ruby"],
  comment: [MessageCircle, "turquoise"],
  reply: [MessageCircle, "amber"],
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

const isAd = (n: Notification) => n.type.startsWith("sponsor") || n.type === "payment_missing";
const target = (n: Notification) =>
  !n.actor ? (isAd(n) ? "/promouvoir" : "/verification") : n.post_id ? `/publication/${n.post_id}` : n.type === "follow_request" ? "/demandes" : `/u/${n.actor.username}`;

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
        const excerpt = n.comment?.body ?? n.post?.body;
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
                  {isAd(n) ? <Megaphone className="size-5" strokeWidth={1.6} /> : <VerifiedBadge className="size-6" />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block break-words">
                  {n.actor && <strong>{n.actor.display_name}</strong>} {TEXT[n.type]}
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
