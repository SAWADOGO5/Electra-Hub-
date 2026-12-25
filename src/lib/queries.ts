import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { groupCodeSchema, MESSAGES_PAGE } from "@/lib/validation";
import type { Category, PaymentStatus } from "@/lib/promotion";
import type { AdminRequests, CartLine, Comment, Conversation, ConversationState, Cursor, Device, Group, GroupDetails, GroupPreview, Listing, MarketContact, Media, MemberPage, MyStats, Message, Moderation, MyAd, Notification, Order, PaymentDetails, PaymentSettings, Person, Post, Referral, QuoteRequest, Review, SellerSummary, ShopSubscription, Story, StoryAuthor } from "@/lib/types";

export const PAGE_SIZE = 10;
const PERSON = "id,username,display_name,avatar_path,is_verified";
const MEMBER_PAGE = "id,name,category,bio,country,language,skills,services,links,avatar_path,cover_path,followers_count,posts_count,created_at,removed_at,is_shop,city,address,hours,delivery,on_web,owner:profiles!pages_owner_id_fkey(id,username)";
const SHARED = `id,body,created_at,link_url,link_title,link_source,author:profiles!posts_author_id_fkey(${PERSON}),page:pages(id,name,avatar_path),media:post_media(path,width,height,alt,position,video_path,video_seconds)`;
const POST = `${SHARED},visibility,reactions_count,comments_count,shares_count,removed_at,edited_at,pinned_at,trashed_at,comments_from,can_comment,is_share,original(${SHARED}),my_reaction,reaction_counts,is_saved`;

const inOrder = (media: Media[]) => [...media].sort((a, b) => a.position - b.position);
const toPost = (row: Post): Post => ({
  ...row,
  media: inOrder(row.media),
  original: row.original?.author ? { ...row.original, media: inOrder(row.original.media) } : null,
});

/** Seulement les publications avec photos, ou les réels. */
type MediaOnly = "photos" | "reels";
export type FeedSource = { kind: "discover" } | { kind: "following" } | { kind: "reels" } | { kind: "saved" } | { kind: "trash" } | { kind: "author"; authorId: string; only?: MediaOnly | undefined } | { kind: "page"; pageId: string; only?: MediaOnly | undefined };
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
  if (source.kind === "author" || source.kind === "page") {
    // Le profil ne montre pas ce qui est publié au nom d'une page.
    const { only } = source;
    const columns = only ? `${POST},tri:post_media!inner(video_path)` : POST;
    const from = () =>
      source.kind === "page"
        ? supabase.from("posts").select(columns).eq("page_id", source.pageId)
        : supabase.from("posts").select(columns).eq("author_id", source.authorId).is("page_id", null);
    let query = from()
      .is("trashed_at", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(PAGE_SIZE);
    if (cursor) query = query.or(`created_at.lt."${cursor.at}",and(created_at.eq."${cursor.at}",id.lt.${cursor.id})`);
    if (only) query = only === "photos" ? query.is("tri.video_path", null) : query.not("tri.video_path", "is", null);
    else query = query.is("pinned_at", null);
    // La publication épinglée ouvre la première page.
    const top = cursor || only ? null : from().not("pinned_at", "is", null).maybeSingle();
    const [{ data, error }, pinned] = await Promise.all([query, top]);
    if (error || pinned?.error) throw new Error("Publications indisponibles");
    const page = toPage(data as unknown as Post[]);
    return pinned?.data ? { ...page, items: [toPost(pinned.data as unknown as Post), ...page.items] } : page;
  }
  if (source.kind === "trash") {
    // Les règles de la base ne montrent la corbeille qu'à son auteur.
    let query = supabase.from("posts").select(POST).not("trashed_at", "is", null).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE_SIZE);
    if (cursor) query = query.or(`created_at.lt."${cursor.at}",and(created_at.eq."${cursor.at}",id.lt.${cursor.id})`);
    const { data, error } = await query;
    if (error) throw new Error("Corbeille indisponible");
    return toPage(data as unknown as Post[]);
  }
  if (source.kind === "saved") {
    // Classées par date d'enregistrement, et non de publication.
    let query = supabase
      .from("saves")
      .select(`created_at,post_id,post:posts(${POST})`)
      .order("created_at", { ascending: false })
      .order("post_id", { ascending: false })
      .limit(PAGE_SIZE);
    if (cursor) query = query.or(`created_at.lt."${cursor.at}",and(created_at.eq."${cursor.at}",post_id.lt.${cursor.id})`);
    const { data, error } = await query;
    if (error) throw new Error("Enregistrements indisponibles");
    const rows = data as unknown as { created_at: string; post_id: string; post: Post | null }[];
    const last = rows.at(-1);
    return {
      // Une publication devenue invisible (supprimée, retirée, privée) est ignorée.
      items: rows.flatMap(({ post }) => (post?.author && !post.trashed_at ? [toPost(post)] : [])),
      next: rows.length === PAGE_SIZE && last ? { at: last.created_at, id: last.post_id } : null,
    };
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
    .select(`id,parent_id,body,media_path,media_seconds,created_at,removed_at,author:profiles!comments_author_id_fkey(${PERSON})`)
    .eq("post_id", postId)
    .order("created_at")
    .order("id")
    .limit(COMMENTS_MAX);
  if (error) throw new Error("Commentaires indisponibles");
  return (data as unknown as Comment[]).filter((c) => c.author);
}

/** Une panne ici ne doit jamais bloquer le fil. */
export async function getStoryBar(): Promise<StoryAuthor[]> {
  const supabase = await createClient();
  const [{ data, error }, latest] = await Promise.all([
    supabase.rpc("story_bar"),
    supabase.from("stories").select("author_id,media_path,color,body").is("removed_at", null).order("created_at", { ascending: false }).limit(200),
  ]);
  if (error) console.error("Stories indisponibles", error.code);
  return ((data as StoryAuthor[] | null) ?? []).map((author) => ({ ...author, last: latest.data?.find((s) => s.author_id === author.id) }));
}

/** Stories visibles d'un membre, de la plus ancienne à la plus récente. */
export async function getStories(authorId: string, me: string): Promise<Story[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stories")
    .select("id,body,color,visibility,media_path,created_at,removed_at,story_views(viewer_id)")
    .eq("author_id", authorId)
    .eq("story_views.viewer_id", me)
    .order("created_at");
  if (error) throw new Error("Stories indisponibles");
  return (data as unknown as (Story & { story_views: unknown[] })[]).map(({ story_views, ...story }) => ({ ...story, seen: story_views.length > 0 }));
}

/** Qui a vu cette story ; la base ne répond qu'à son auteur. */
export async function getStoryViewers(storyId: string): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("story_views")
    .select(`person:profiles!story_views_viewer_id_fkey(${PERSON})`)
    .eq("story_id", storyId)
    .order("seen_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Vues indisponibles");
  return (data as unknown as { person: Person | null }[]).flatMap((r) => (r.person ? [r.person] : []));
}

export async function searchPeople(query: string): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_profiles", { p_query: query.slice(0, 60) }).select(PERSON);
  if (error) throw new Error("Recherche indisponible");
  return data as unknown as Person[];
}

/** Vide si la page n'existe pas ou n'est plus visible. */
export async function getPage(id: string): Promise<MemberPage | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("pages").select(MEMBER_PAGE).eq("id", id).maybeSingle();
  if (error) throw new Error("Page indisponible");
  return data as unknown as MemberPage | null;
}

/** Rien si la page n'appartient pas au membre. */
export async function getMyStats(page: string | null): Promise<MyStats | null> {
  if (page !== null && !z.uuid().safeParse(page).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_stats", page ? { p_page: page } : {});
  if (error) throw new Error("Statistiques indisponibles");
  return data as MyStats | null;
}

export async function getMyPages(me: string): Promise<MemberPage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("pages").select(MEMBER_PAGE).eq("owner_id", me).order("created_at");
  if (error) throw new Error("Pages indisponibles");
  return data as unknown as MemberPage[];
}

/** Les pages suivies, la plus récente d'abord. */
export async function getFollowedPages(me: string): Promise<MemberPage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("page_followers")
    .select(`page:pages(${MEMBER_PAGE})`)
    .eq("user_id", me)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Pages indisponibles");
  return (data as unknown as { page: MemberPage | null }[]).flatMap((r) => (r.page ? [r.page] : []));
}

export async function isFollowingPage(id: string, me: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("page_followers").select("page_id").match({ page_id: id, user_id: me }).maybeSingle();
  return Boolean(data);
}

export async function searchPages(query: string): Promise<MemberPage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_pages", { p_query: query.slice(0, 60) }).select(MEMBER_PAGE);
  if (error) throw new Error("Recherche indisponible");
  return data as unknown as MemberPage[];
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

/** Les membres suivis le plus récemment, pour les raccourcis du menu. */
export async function getFollowing(me: string, limit: number): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("follows")
    .select(`person:profiles!follows_following_id_fkey(${PERSON})`)
    .eq("follower_id", me)
    .eq("status", "accepted")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Abonnements indisponibles");
  return (data as unknown as { person: Person | null }[]).flatMap((r) => (r.person ? [r.person] : []));
}

/** Les 50 plus récentes. */
export async function getNotifications(me: string): Promise<Notification[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select(`id,type,created_at,read_at,post_id,actor_id,actor:profiles!notifications_actor_id_fkey(${PERSON}),post:posts(body),comment:comments(body,media_seconds)`)
    .eq("user_id", me)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(50);
  if (error) throw new Error("Notifications indisponibles");
  return (data as unknown as Notification[]).filter((n) => n.actor || !n.actor_id);
}

export async function countNotifications(me: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", me)
    .is("read_at", null);
  return count ?? 0;
}

export type Sponsored = { id: string; post: Post };
/** Au plus une publicité par ouverture du fil. Une panne ici ne doit jamais bloquer le fil. */
export async function getSponsored(): Promise<Sponsored | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("next_sponsored");
  const ad = (data as { sponsorship_id: string; post_id: string }[] | null)?.[0];
  if (!ad) return null;
  const post = await getPost(ad.post_id).catch(() => null);
  return post && { id: ad.sponsorship_id, post };
}

/** Les 50 dernières ; la RLS ne montre que celles du membre. */
export async function getMyAds(): Promise<MyAd[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sponsorships")
    .select("id,post_id,status,country,days,ends_at,reach,amount,note,post:posts(body),payments:ad_payments(status,reference)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Publicités indisponibles");
  return data as unknown as MyAd[];
}

/** Prix par durée, ou null quand les publicités sont gratuites. */
export async function getAdPrices(): Promise<Record<string, number> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ad_prices");
  if (error) throw new Error("Prix indisponibles");
  return data as Record<string, number> | null;
}

/** Prix du badge pour un an, ou null quand les demandes sont fermées. */
export async function getBadgePrice(): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("badge_price");
  if (error) throw new Error("Prix indisponible");
  return data as number | null;
}

export async function getPaymentDetails(id: string): Promise<PaymentDetails | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("payment_details", { p_id: id });
  return data as PaymentDetails | null;
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_payment_settings");
  if (error) throw new Error("Réglages indisponibles");
  return data as PaymentSettings;
}

/** Ma dernière demande de badge, et la fin de la période déjà payée. */
export async function getMyVerification() {
  const supabase = await createClient();
  const [last, paid] = await Promise.all([
    supabase
      .from("verification_requests")
      .select("id,category,evidence,status,note,amount,ends_at,payments:ad_payments(status)")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("verification_requests").select("ends_at").eq("status", "approved").not("ends_at", "is", null).order("ends_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (last.error || paid.error) throw new Error("Demande indisponible");
  return {
    last: last.data as {
      id: string;
      category: Category;
      evidence: string;
      status: "pending" | "awaiting_payment" | "approved" | "refused";
      note: string;
      amount: number | null;
      payments: { status: PaymentStatus }[];
    } | null,
    paidUntil: (paid.data?.ends_at ?? null) as string | null,
  };
}

export async function getAdminRequests(): Promise<AdminRequests> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_requests");
  if (error) throw new Error("Demandes indisponibles");
  return data as AdminRequests;
}

/** Mes conversations, la plus récente d'abord (100 au plus). */
export async function getConversations(): Promise<Conversation[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) throw new Error("Messages indisponibles");
  return data as Conversation[];
}

export async function countUnreadConversations(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("unread_conversations");
  return (data as number | null) ?? 0;
}

export async function getConversationWith(personId: string): Promise<ConversationState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("conversation_with", { p_user: personId });
  if (error) throw new Error("Conversation indisponible");
  return data as ConversationState;
}

const MESSAGE = "id,author_id,body,media_path,media_width,media_height,media_seconds,created_at,updated_at,deleted_at,removed_at";

/** Du plus ancien au plus récent ; « before » charge la page précédente. */
export const getMessages = (conversationId: string, before: Cursor | null = null) => messagesOf("conversation_id", conversationId, MESSAGE, before);
export const getGroupMessages = (groupId: string, before: Cursor | null = null) =>
  messagesOf("group_id", groupId, `${MESSAGE},event,author:profiles!messages_author_id_fkey(${PERSON})`, before);

async function messagesOf(place: "conversation_id" | "group_id", id: string, columns: string, before: Cursor | null): Promise<Message[]> {
  const supabase = await createClient();
  let query = supabase
    .from("messages")
    .select(columns)
    .eq(place, id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(MESSAGES_PAGE);
  if (before) query = query.or(`created_at.lt."${before.at}",and(created_at.eq."${before.at}",id.lt.${before.id})`);
  const { data, error } = await query;
  if (error) throw new Error("Messages indisponibles");
  return (data as unknown as Message[]).reverse();
}

export async function getGroups(): Promise<Group[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_groups");
  if (error) throw new Error("Groupes indisponibles");
  return data as Group[];
}

/** Vide si je n'en suis pas membre. */
export async function getGroup(id: string): Promise<GroupDetails | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_details", { p_id: id });
  if (error) throw new Error("Groupe indisponible");
  return data as GroupDetails | null;
}

/** Les personnes que je peux ajouter à ce groupe, ou à un nouveau. */
export async function getGroupCandidates(groupId: string | null = null): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_candidates", { p_id: groupId });
  if (error) throw new Error("Liste indisponible");
  return data as Person[];
}

export async function getGroupByLink(code: string): Promise<GroupPreview | null> {
  if (!groupCodeSchema.safeParse(code).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_by_link", { p_code: code });
  if (error) throw new Error("Groupe indisponible");
  return data as GroupPreview | null;
}

/** Mon numéro, au format international ; vide si je ne l'ai pas donné. */
export async function getMyPhone(me: string): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profile_private").select("phone").eq("user_id", me).single();
  if (error) throw new Error("Numéro indisponible");
  return (data.phone as string | null) ?? "";
}

/** Mes 100 derniers filleuls. */
export async function getReferrals(me: string): Promise<Referral[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("referrals")
    .select(`created_at,validated_at,person:profiles!referrals_referred_id_fkey(${PERSON})`)
    .eq("referrer_id", me)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Parrainages indisponibles");
  return data as unknown as Referral[];
}

/** Jours de publicité offerts restants. */
export async function getFreeDays(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("free_ad_days");
  if (error) throw new Error("Jours offerts indisponibles");
  return data as number;
}

export async function getInviteCode(me: string): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profile_private").select("invite_code").eq("user_id", me).single();
  if (error) throw new Error("Lien indisponible");
  return data.invite_code as string;
}

/** Appareils où le compte est ouvert, celui-ci en premier. */
export async function getDevices(): Promise<Device[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_devices");
  if (error) throw new Error("Appareils indisponibles");
  return data as Device[];
}

const LISTING = `id,title,description,price,currency,category,condition,country,city,sold_at,removed_at,pending,created_at,stock,min_quantity,tiers,resale,source_id,page:pages(id,name,avatar_path,on_web),seller:profiles!listings_seller_id_fkey(${PERSON}),media:listing_media(path,width,height,position)`;
const toListings = (rows: unknown) =>
  (rows as Listing[]).filter((l) => l.seller).map((l) => ({ ...l, media: [...l.media].sort((a, b) => a.position - b.position) }));

const MARKET_PAGE = 20;
export type MarketFilter = { query?: string; category?: string | null; country?: string | null; seller?: string; page?: string; kind?: "gros" | "revente" | null };
/** Les plus récentes d'abord. Sans « seller », les articles vendus sont exclus. */
export async function getListings({ query = "", category, country, seller, page, kind }: MarketFilter, before: Cursor | null = null): Promise<Page<Listing>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("market_listings", {
      p_query: query,
      p_category: category ?? null,
      p_country: country ?? null,
      p_seller: seller ?? null,
      p_before: before?.at ?? null,
      p_before_id: before?.id ?? null,
      p_page: page ?? null,
      p_kind: kind ?? null,
    })
    .select(LISTING);
  if (error) throw new Error("Marché indisponible");
  const rows = data as unknown as Listing[];
  const last = rows.at(-1);
  return { items: toListings(rows), next: rows.length === MARKET_PAGE && last ? { at: last.created_at, id: last.id } : null };
}

/** Favoris : les plus récemment ajoutés d'abord. « hidden » : articles que le vendeur ou la modération a retirés. */
export async function getSavedListings(before: Cursor | null = null): Promise<Page<Listing> & { hidden: number }> {
  const supabase = await createClient();
  let query = supabase
    .from("listing_saves")
    .select(`created_at,listing_id,listing:listings(${LISTING})`)
    .order("created_at", { ascending: false })
    .order("listing_id", { ascending: false })
    .limit(MARKET_PAGE);
  if (before) query = query.or(`created_at.lt."${before.at}",and(created_at.eq."${before.at}",listing_id.lt.${before.id})`);
  const { data, error } = await query;
  if (error) throw new Error("Favoris indisponibles");
  const rows = data as unknown as { created_at: string; listing_id: string; listing: Listing | null }[];
  const items = toListings(rows.flatMap(({ listing }) => (listing ? [listing] : [])));
  const last = rows.at(-1);
  return { items, hidden: rows.length - items.length, next: rows.length === MARKET_PAGE && last ? { at: last.created_at, id: last.listing_id } : null };
}

export async function isListingSaved(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("listing_saves").select("listing_id").eq("listing_id", id).maybeSingle();
  if (error) throw new Error("Favoris indisponibles");
  return Boolean(data);
}

export async function getListing(id: string): Promise<Listing | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("listings").select(LISTING).eq("id", id).maybeSingle();
  if (error) throw new Error("Annonce indisponible");
  return data ? (toListings([data])[0] ?? null) : null;
}

/** Boutiques ouvertes, les plus suivies d'abord. */
export async function getShops(query: string, country: string | null): Promise<MemberPage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("market_shops", { p_query: query, p_country: country }).select(MEMBER_PAGE);
  if (error) throw new Error("Boutiques indisponibles");
  return data as unknown as MemberPage[];
}

export async function getMyShop(me: string): Promise<MemberPage | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("pages").select(MEMBER_PAGE).eq("owner_id", me).eq("is_shop", true).maybeSingle();
  if (error) throw new Error("Boutique indisponible");
  return data as unknown as MemberPage | null;
}

export async function isShopOpen(owner: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_shop_open", { p_owner: owner });
  if (error) throw new Error("Boutique indisponible");
  return data as boolean;
}

/** FCFA, ou null quand l'ouverture de boutiques est fermée. */
export async function getShopPrices(): Promise<{ month: number; year: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("shop_prices");
  if (error) throw new Error("Prix indisponible");
  return data as { month: number; year: number } | null;
}

/** Mon abonnement à payer, s'il y en a un, et la dernière période ouverte. */
export async function getMySubscription(me: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_subscriptions")
    .select("id,plan,amount,status,note,ends_at,payments:ad_payments(status)")
    .eq("user_id", me)
    .order("ends_at", { ascending: false, nullsFirst: true })
    .limit(2);
  if (error) throw new Error("Abonnement indisponible");
  const rows = data as unknown as ShopSubscription[];
  return { due: rows.find((s) => s.status === "awaiting_payment") ?? null, current: rows.find((s) => s.status === "active") ?? null };
}

export async function getCart(): Promise<CartLine[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("cart_items").select(`listing_id,quantity,listing:listings(${LISTING})`).order("created_at");
  if (error) throw new Error("Panier indisponible");
  return (data as unknown as CartLine[]).map((line) => ({ ...line, listing: line.listing ? (toListings([line.listing])[0] ?? null) : null }));
}

export async function countCart(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("cart_items").select("listing_id", { count: "exact", head: true });
  return count ?? 0;
}

/** Commandes reçues qui attendent ma réponse. */
export async function countNewOrders(me: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("seller_id", me).eq("status", "pending");
  return count ?? 0;
}

/** Vingt commandes, la plus récente d'abord ; « before » est le numéro de la dernière affichée. */
export async function getOrders(selling: boolean, before: number | null): Promise<Order[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_orders", { p_selling: selling, p_before: before });
  if (error) throw new Error("Commandes indisponibles");
  return data as Order[];
}

export type QuoteView = "open" | "mine" | "sent";
type QuoteFilter = { query?: string; category?: string | null; country?: string | null; before?: string | null };

/** Vingt demandes de devis, la plus récente d'abord ; « before » est la date de la dernière affichée. */
export async function getQuoteRequests(view: QuoteView, filter: QuoteFilter): Promise<QuoteRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_board", { p_view: view, p_query: filter.query ?? "", p_category: filter.category ?? null, p_country: filter.country ?? null, p_before: filter.before ?? null });
  if (error) throw new Error("Demandes de devis indisponibles");
  return data as QuoteRequest[];
}

export async function getQuoteRequest(id: string): Promise<QuoteRequest | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_board", { p_view: "one", p_id: id });
  if (error) throw new Error("Demande de devis indisponible");
  return (data as QuoteRequest[])[0] ?? null;
}

/** Vide si le vendeur est bloqué ou suspendu. */
export async function getSellerSummary(seller: string): Promise<SellerSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("seller_summary", { p_seller: seller });
  if (error) throw new Error("Vendeur indisponible");
  return data as SellerSummary | null;
}

/** Les 50 derniers avis reçus par ce vendeur. */
export async function getReviews(seller: string): Promise<Review[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .select(`id,title,rating,received,body,reply,created_at,removed_at,author:profiles!reviews_author_id_fkey(${PERSON})`)
    .eq("seller_id", seller)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Avis indisponibles");
  return data as unknown as Review[];
}

/** Les vendeurs que j'ai contactés, et mes avis. */
export async function getMarketContacts(): Promise<MarketContact[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_market_contacts");
  if (error) throw new Error("Avis indisponibles");
  return data as MarketContact[];
}
