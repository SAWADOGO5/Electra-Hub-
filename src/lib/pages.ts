import type { PageRef, Person, Post } from "@/lib/types";

/** Les mêmes codes que dans la base (table « pages »). */
export const PAGE_CATEGORIES = {
  shop: "Commerce ou boutique",
  food: "Restaurant et cuisine",
  creator: "Artiste ou créateur",
  media: "Média et actualité",
  sport: "Sport",
  association: "Association",
  education: "École et formation",
  service: "Artisan ou service",
  company: "Entreprise ou marque",
  community: "Communauté",
  other: "Autre",
} as const;
export type PageCategory = keyof typeof PAGE_CATEGORIES;
/** Limite vérifiée par la base. */
export const MAX_PAGES = 5;

/** Une page s'affiche avec les mêmes composants qu'un membre. */
export const pagePerson = (page: PageRef): Person => ({ id: page.id, username: "", display_name: page.name, avatar_path: page.avatar_path, is_verified: false });

/** Qui signe une publication : la page si elle est publiée en son nom, sinon le membre. */
export const signature = (post: Pick<Post, "author" | "page">) =>
  post.page ? { person: pagePerson(post.page), href: `/pages/${post.page.id}` } : { person: post.author, href: `/u/${post.author.username}` };
