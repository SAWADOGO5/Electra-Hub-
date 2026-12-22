import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Comment, Cursor, Moderation, Person, Post } from "@/lib/types";

export const PAGE_SIZE = 10;
const PERSON = "id,username,display_name,avatar_path,is_verified";
const POST = `id,body,visibility,reactions_count,comments_count,created_at,removed_at,author:profiles!posts_author_id_fkey(${PERSON}),media:post_media(path,width,height,alt,position),my_reaction`;

const toPost = (row: Post): Post => ({ ...row, media: [...row.media].sort((a, b) => a.position - b.position) });

export type FeedSource = { kind: "discover" } | { kind: "following" } | { kind: "author"; authorId: string };
export type Page<T> = { items: T[]; next: Cursor | null };

function toPage(rows: Post[]): Page<Post> {
  const last = rows.at(-1);
  // L'auteur peut manquer s'il vient de supprimer son compte : on ignore la ligne.
  return {
    items: rows.filter((r) => r.author).map(toPost),
    next: rows.length === PAGE_SIZE && last ? { at: last.created_at, id: last.id } : null,
  };
}

export async function getPosts(source: FeedSource, cursor: Cursor | null = null): Promise<Page<Post>> {
  const supabase = await createClient();
  if (source.kind === "author") {
    let query = supabase
      .from("posts")
      .select(POST)
      .eq("author_id", source.authorId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(PAGE_SIZE);
    if (cursor) query = query.or(`created_at.lt."${cursor.at}",and(created_at.eq."${cursor.at}",id.lt.${cursor.id})`);
    const { data, error } = await query;
    if (error) throw new Error("Publications indisponibles");
    return toPage(data as unknown as Post[]);
  }
  const { data, error } = await supabase
    .rpc("feed", { p_mode: source.kind, p_before: cursor?.at ?? null, p_before_id: cursor?.id ?? null, p_limit: PAGE_SIZE })
    .select(POST);
  if (error) throw new Error("Fil indisponible");
  return toPage(data as unknown as Post[]);
}

export async function getPost(id: string): Promise<Post | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("posts").select(POST).eq("id", id).maybeSingle();
  if (error) throw new Error("Publication indisponible");
  return data ? toPost(data as unknown as Post) : null;
}

export const COMMENTS_MAX = 200;
export async function getComments(postId: string): Promise<Comment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comments")
    .select(`id,parent_id,body,created_at,removed_at,author:profiles!comments_author_id_fkey(${PERSON})`)
    .eq("post_id", postId)
    .order("created_at")
    .order("id")
    .limit(COMMENTS_MAX);
  if (error) throw new Error("Commentaires indisponibles");
  return (data as unknown as Comment[]).filter((c) => c.author);
}

export async function searchPeople(query: string): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_profiles", { p_query: query.slice(0, 60) }).select(PERSON);
  if (error) throw new Error("Recherche indisponible");
  return data as unknown as Person[];
}

export async function getFollowRequests(me: string): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("follows")
    .select(`person:profiles!follows_follower_id_fkey(${PERSON})`)
    .eq("following_id", me)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Demandes indisponibles");
  return (data as unknown as { person: Person | null }[]).flatMap((r) => (r.person ? [r.person] : []));
}

export async function countFollowRequests(me: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("follows")
    .select("follower_id", { count: "exact", head: true })
    .eq("following_id", me)
    .eq("status", "pending");
  return count ?? 0;
}

export async function getBlockedPeople(me: string): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blocks")
    .select(`person:profiles!blocks_blocked_id_fkey(${PERSON})`)
    .eq("blocker_id", me)
    .limit(200);
  if (error) throw new Error("Liste indisponible");
  return (data as unknown as { person: Person | null }[]).flatMap((r) => (r.person ? [r.person] : []));
}

/** Signalements ouverts ; la base répond 0 à un membre sans rôle. */
export async function countReports(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("moderation_count");
  return (data as number | null) ?? 0;
}

export async function getModeration(): Promise<Moderation> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("moderation_overview");
  if (error) throw new Error("Modération indisponible");
  return data as Moderation;
}
