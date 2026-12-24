import { Plus } from "lucide-react";
import Link from "next/link";
import { PageRow } from "@/components/pages/page-row";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { MAX_PAGES } from "@/lib/pages";
import { getFollowedPages, getMyPages } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Pages" };

export default async function PagesPage() {
  const me = await requireMember();
  const [mine, followed] = await Promise.all([getMyPages(me.id), getFollowedPages(me.id)]);
  return (
    <div className="space-y-6">
      <div className="space-y-1 px-1">
        <h1 className="font-display text-2xl font-light">Pages</h1>
        <p className="text-muted">Une page sert à publier au nom de votre commerce, de votre art, de votre équipe ou de votre association. C&apos;est gratuit.</p>
      </div>
      <section aria-labelledby="mes-pages" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 id="mes-pages" className="font-display text-xl">
            Mes pages
          </h2>
          {mine.length < MAX_PAGES && (
            <Link href="/pages/nouvelle" className={buttonClass()}>
              <Plus className="size-5" aria-hidden />
              Créer une page
            </Link>
          )}
        </div>
        <div className="sheet">
          {mine.length ? (
            <ul className="divide-y divide-line">
              {mine.map((page) => (
                <PageRow key={page.id} page={page} />
              ))}
            </ul>
          ) : (
            <EmptyState title="Vous n'avez pas encore de page">Créez-en une : elle est prête tout de suite.</EmptyState>
          )}
        </div>
        {mine.length >= MAX_PAGES && <p className="px-1 text-sm text-muted">Vous avez atteint le maximum de {MAX_PAGES} pages.</p>}
      </section>
      <section aria-labelledby="pages-suivies" className="space-y-2">
        <h2 id="pages-suivies" className="px-1 font-display text-xl">
          Pages que je suis
        </h2>
        <div className="sheet">
          {followed.length ? (
            <ul className="divide-y divide-line">
              {followed.map((page) => (
                <PageRow key={page.id} page={page} />
              ))}
            </ul>
          ) : (
            <EmptyState title="Vous ne suivez aucune page">Cherchez une page par son nom dans la Recherche, puis touchez « S&apos;abonner ».</EmptyState>
          )}
        </div>
      </section>
    </div>
  );
}
