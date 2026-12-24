import { requireAccount } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;

/** Export des données personnelles au format JSON. */
export async function GET() {
  const me = await requireAccount();
  const supabase = await createClient();

  // Lit tout, par pages de 1 000 lignes (limite de l'API), dans un ordre stable.
  async function all(table: string, columns: string, owner: string, order: string[]): Promise<Row[]> {
    const rows: Row[] = [];
    for (let from = 0; ; from += 1000) {
      let query = supabase.from(table).select(columns).eq(owner, me.id);
      for (const column of order) query = query.order(column);
      const { data, error } = await query.range(from, from + 999);
      if (error) throw new Error(`Export impossible : ${table}`);
      rows.push(...(data as unknown as Row[]));
      if (data.length < 1000) return rows;
    }
  }

  const [user, privateInfo, posts, comments, reactions, following, followers, blocks, reports, saves, notifications, verifications, sponsorships, adPayments, devices, messages, invited, invitedBy, adDays, groups, listings, marketContacts, reviews, stories, storyViews, postViews, anonymousReceived, anonymousSent] = await Promise.all([
    supabase.auth.getUser(),
    all("profile_private", "birth_date,ads_by_country,message_requests,anonymous_messages,invite_code,phone,theme,text_size,high_contrast,reduce_motion,data_saver,sounds,post_visibility,post_comments,notify_reactions,notify_comments,notify_follows,notify_shares,notify_messages", "user_id", ["user_id"]),
    all("posts", "id,body,visibility,comments_from,created_at,edited_at,pinned_at,trashed_at,removed_at,is_share,shared_post_id,link_url,link_title,link_source,media:post_media(path,alt,video_path,video_seconds)", "author_id", ["created_at", "id"]),
    all("comments", "id,post_id,parent_id,body,media_path,media_seconds,created_at,removed_at", "author_id", ["created_at", "id"]),
    all("reactions", "post_id,type,created_at", "user_id", ["post_id"]),
    all("follows", "following_id,status,created_at", "follower_id", ["following_id"]),
    all("follows", "follower_id,status,created_at", "following_id", ["follower_id"]),
    all("blocks", "blocked_id,created_at", "blocker_id", ["blocked_id"]),
    all("reports", "post_id,comment_id,profile_id,message_id,listing_id,review_id,story_id,anonymous_id,reason,outcome,created_at", "reporter_id", ["created_at", "id"]),
    all("saves", "post_id,created_at", "user_id", ["post_id"]),
    all("notifications", "type,actor_id,post_id,comment_id,created_at,read_at", "user_id", ["created_at", "id"]),
    all("verification_requests", "category,evidence,status,note,created_at,decided_at", "user_id", ["created_at", "id"]),
    all("sponsorships", "post_id,country,days,status,note,starts_at,ends_at,reach,amount,free_days,created_at", "user_id", ["created_at", "id"]),
    all("ad_payments", "amount,operator,reference,payer_first_name,payer_last_name,payer_phone,proof_path,status,created_at,decided_at", "user_id", ["created_at", "id"]),
    all("push_subscriptions", "endpoint,created_at", "user_id", ["created_at"]),
    all("messages", "id,conversation_id,group_id,event,body,media_path,media_seconds,created_at,deleted_at,removed_at", "author_id", ["created_at", "id"]),
    all("referrals", "referred_id,created_at,validated_at", "referrer_id", ["created_at", "referred_id"]),
    all("referrals", "referrer_id,created_at", "referred_id", ["referred_id"]),
    all("ad_day_entries", "days,reason,created_at", "user_id", ["id"]),
    all("group_members", "group_id,is_admin,muted,joined_at", "user_id", ["group_id"]),
    all("listings", "id,title,description,price,currency,category,condition,country,city,sold_at,removed_at,created_at,media:listing_media(path)", "seller_id", ["created_at", "id"]),
    all("market_contacts", "seller_id,listing_id,title,created_at", "buyer_id", ["seller_id"]),
    all("reviews", "id,seller_id,title,rating,received,body,reply,created_at,removed_at", "author_id", ["created_at", "id"]),
    all("stories", "id,body,color,visibility,media_path,created_at,expires_at", "author_id", ["created_at", "id"]),
    all("story_views", "story_id,seen_at", "viewer_id", ["story_id"]),
    all("post_views", "post_id,seen_at", "viewer_id", ["post_id"]),
    all("anonymous_messages", "id,post_id,body,created_at", "recipient_id", ["created_at", "id"]),
    supabase.rpc("my_anonymous_sent").then(({ data, error }) => {
      if (error) throw new Error("Export impossible : messages anonymes");
      return data as Row[];
    }),
  ]);

  const content = {
    exported_at: new Date().toISOString(),
    email: user.data.user?.email,
    profile: { ...me, ...privateInfo[0] },
    posts,
    comments,
    reactions,
    following,
    followers,
    blocks,
    reports,
    saves,
    notifications,
    verification_requests: verifications,
    sponsorships,
    ad_payments: adPayments,
    notification_devices: devices,
    messages_sent: messages,
    invited_members: invited,
    invited_by: invitedBy[0] ?? null,
    free_ad_days: adDays,
    groups,
    listings,
    market_contacts: marketContacts,
    reviews_written: reviews,
    stories,
    stories_seen: storyViews,
    posts_seen: postViews,
    anonymous_messages_received: anonymousReceived,
    anonymous_messages_sent: anonymousSent,
  };
  return new Response(JSON.stringify(content, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="velora-${me.username}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
