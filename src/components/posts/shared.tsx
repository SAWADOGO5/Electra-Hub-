import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { timeAgo } from "@/lib/locale";
import { signature } from "@/lib/pages";
import type { SharedPost } from "@/lib/types";
import { Photos } from "./photos";

const EXCERPT = 400;

/** Titre d'un média partagé dans une publication. */
export function SharedNews({ url, title, source }: { url: string; title: string; source: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 rounded-2xl border border-line p-4 hover:border-accent">
      <span className="min-w-0 flex-1">
        <strong className="block text-sm text-accent">{source}</strong>
        <span className="mt-1 block break-words leading-snug">{title}</span>
      </span>
      <ExternalLink className="mt-1 size-4 shrink-0 text-muted" aria-label="Ouvre le site du média" />
    </a>
  );
}

export function SharedOriginal({ post }: { post: SharedPost | null }) {
  if (!post) return <p className="rounded-2xl border border-line p-4 text-muted">La publication partagée n&apos;est plus disponible.</p>;
  const { person } = signature(post);
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <Link href={`/publication/${post.id}`} className="block space-y-3 p-4 hover:bg-raised">
        <span className="flex items-center gap-3">
          <Avatar person={person} size="sm" />
          <span className="min-w-0 flex-1">
            <PersonName person={person} />
          </span>
          <time dateTime={post.created_at} suppressHydrationWarning className="shrink-0 text-sm text-muted">
            {timeAgo(post.created_at)}
          </time>
        </span>
        {post.body && (
          <span dir="auto" className="block whitespace-pre-wrap break-words leading-relaxed">
            {post.body.length > EXCERPT ? `${post.body.slice(0, EXCERPT).trimEnd()}…` : post.body}
          </span>
        )}
      </Link>
      {post.link_url && (
        <div className="px-4 pb-4">
          <SharedNews url={post.link_url} title={post.link_title!} source={post.link_source!} />
        </div>
      )}
      <Photos media={post.media} author={person.display_name} />
    </div>
  );
}
