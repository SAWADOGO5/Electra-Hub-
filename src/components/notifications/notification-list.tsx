"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { markNotificationsRead } from "@/actions/notifications";
import { Avatar } from "@/components/profile/avatar";
import { timeAgo } from "@/lib/locale";
import type { Notification } from "@/lib/types";

const TEXT: Record<Notification["type"], string> = {
  follow: "s'est abonné à vous.",
  follow_request: "demande à s'abonner à vous.",
  follow_accepted: "a accepté votre demande d'abonnement.",
  reaction: "a réagi à votre publication.",
  comment: "a commenté votre publication.",
  reply: "a répondu à votre commentaire.",
};

const target = (n: Notification) =>
  n.post_id ? `/publication/${n.post_id}` : n.type === "follow_request" ? "/demandes" : `/u/${n.actor.username}`;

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
              <Avatar person={n.actor} />
              <span className="min-w-0 flex-1">
                <span className="block break-words">
                  <strong>{n.actor.display_name}</strong> {TEXT[n.type]}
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
