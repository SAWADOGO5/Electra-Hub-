import { ExternalLink, Share2 } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { getNews, TOPICS, type Article, type Topic } from "@/lib/news";
import { NewsImage } from "./news-image";

function Headlines({ articles }: { articles: Article[] }) {
  return (
    <ul className="divide-y divide-line">
      {articles.map((article, i) => (
        <li key={article.url}>
          <a href={article.url} target="_blank" rel="noopener noreferrer" className="block px-4 pt-4 pb-1 hover:bg-raised">
            {/* La première actualité en grand, les suivantes en vignette. */}
            {i === 0 && article.image && <NewsImage article={article.url} wide />}
            <span className="flex items-start gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted">
                <strong className="text-accent">{article.source}</strong> ·{" "}
                <time dateTime={article.published_at} suppressHydrationWarning>
                  {timeAgo(article.published_at)}
                </time>
              </span>
              <span className="mt-1 block break-words leading-snug">{article.title}</span>
            </span>
              {i > 0 && article.image ? (
                <NewsImage article={article.url} />
              ) : (
                <ExternalLink className="mt-1 size-4 shrink-0 text-muted" aria-hidden />
              )}
              <span className="sr-only">Ouvre le site du média</span>
            </span>
          </a>
          <Link href={`/publier?actualite=${encodeURIComponent(article.url)}`} className="mb-1 ml-1 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm text-muted hover:text-accent">
            <Share2 className="size-4" aria-hidden />
            Partager
            <span className="sr-only"> : {article.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Onglet « Actualités » du fil. */
export async function News({ topic }: { topic: Topic }) {
  const articles = await getNews(topic);
  return (
    <section aria-label="Actualités" className="space-y-3">
      <nav aria-label="Sujets" className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
        {(Object.keys(TOPICS) as Topic[]).map((key) => (
          <Link
            key={key}
            href={`/fil?vue=actualites&sujet=${key}`}
            aria-current={key === topic ? "true" : undefined}
            className={`flex min-h-11 shrink-0 items-center rounded-full border px-5 ${key === topic ? "border-gold text-gold" : "border-line text-muted"}`}
          >
            {TOPICS[key]}
          </Link>
        ))}
      </nav>
      <div className="sheet sheet-wide overflow-hidden">
        {articles.length ? (
          <Headlines articles={articles} />
        ) : (
          <EmptyState title="Aucun titre pour le moment">Choisissez un autre sujet, ou revenez un peu plus tard.</EmptyState>
        )}
      </div>
      <p className="px-1 text-sm text-muted">
        Titres et images choisis automatiquement parmi des médias reconnus. L&apos;article s&apos;ouvre sur le site du média, seul responsable de son contenu. Recensement :{" "}
        <a href="https://www.gdeltproject.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
          The GDELT Project
        </a>
        .
      </p>
    </section>
  );
}

/** Trois titres dans « Découvrir », après les premières publications. Rien ne s'affiche s'il n'y en a pas. */
export async function NewsPreview() {
  const articles = await getNews("football", 3);
  if (!articles.length) return null;
  return (
    <section aria-labelledby="news" className="sheet sheet-wide overflow-hidden">
      <h2 id="news" className="px-4 pt-4 font-display text-xl">
        Actualités football
      </h2>
      <Headlines articles={articles} />
      <div className="px-4 pb-4">
        <Link href="/fil?vue=actualites" className={buttonClass("line", "w-full")}>
          Toutes les actualités
        </Link>
      </div>
    </section>
  );
}
