import { ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { formatCount, timeAgo } from "@/lib/locale";
import { getMyPages, getMyStats } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { COUNTED_NOTE } from "@/lib/stats";

export const metadata = { title: "Statistiques" };

const plural = (n: number, word: string) => `${formatCount(n)} ${word}${n > 1 ? "s" : ""}`;

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ page?: unknown }> }) {
  const { page } = await searchParams;
  const me = await requireMember();
  const active = typeof page === "string" ? page : null;
  const [pages, stats] = await Promise.all([getMyPages(me.id), getMyStats(active)]);
  if (!stats) notFound();
  const month = [
    ["Personnes touchées", stats.people],
    ["Nouveaux abonnés", stats.new_followers],
  ] as const;
  const totals = [
    ["Abonnés", stats.followers],
    ["Publications", stats.posts],
    ["Vues", stats.views],
    ["Réactions", stats.reactions],
    ["Commentaires", stats.comments],
    ["Partages", stats.shares],
    ["Enregistrements", stats.saves],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="space-y-1 px-1">
        <h1 className="font-display text-2xl font-light">Statistiques</h1>
        <p className="text-muted">Vous seul voyez ces chiffres. {COUNTED_NOTE}</p>
      </div>
      {pages.length > 0 && (
        <nav aria-label="Profil ou page" className="flex gap-1 overflow-x-auto">
          {[{ id: null, name: "Mon profil" }, ...pages].map(({ id, name }) => (
            <Link
              key={id ?? ""}
              href={id ? `/statistiques?page=${id}` : "/statistiques"}
              aria-current={id === active ? "page" : undefined}
              className={`grid min-h-11 shrink-0 place-items-center rounded-full px-5 font-semibold ${id === active ? "bg-accent/15 text-accent" : "text-muted hover:bg-raised"}`}
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      <section aria-labelledby="mois" className="sheet p-4">
        <h2 id="mois" className="font-display text-lg">
          28 derniers jours
        </h2>
        <dl className="mt-2 grid grid-cols-2 gap-4">
          {month.map(([label, n]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-display text-4xl text-accent">{formatCount(n)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="total" className="sheet p-4">
        <h2 id="total" className="font-display text-lg">
          Depuis le début
        </h2>
        <dl className="mt-1 divide-y divide-line">
          {totals.map(([label, n]) => (
            <div key={label} className="flex min-h-11 items-center justify-between gap-4">
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums">{formatCount(n)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="recentes" className="sheet">
        <h2 id="recentes" className="p-4 pb-2 font-display text-lg">
          Dernières publications
        </h2>
        {stats.recent.length ? (
          <ul className="divide-y divide-line">
            {stats.recent.map((post) => (
              <li key={post.id}>
                <Link href={`/publication/${post.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised">
                  <ChartNoAxesColumn className="size-5 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0">
                    <span dir="auto" className="block truncate font-semibold">
                      {post.body || "Publication sans texte"}
                    </span>
                    <span className="block text-sm text-muted">
                      {timeAgo(post.created_at)} · {plural(post.views, "vue")} · {plural(post.reactions, "réaction")} · {plural(post.comments, "commentaire")} · {plural(post.shares, "partage")}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Aucune publication pour le moment"
            action={
              <Link href={active ? `/publier?page=${active}` : "/publier"} className={buttonClass()}>
                Publier
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}
