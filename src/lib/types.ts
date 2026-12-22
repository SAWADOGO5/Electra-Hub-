import type { ModerationAction, Reason, TargetKind } from "@/lib/moderation";

export type Visibility = "public" | "followers" | "private";
export type ReactionType = "love" | "bravo" | "laugh" | "wow" | "sad";

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  cover_path: string | null;
  country: string | null;
  language: string;
  is_private: boolean;
  account_type: "standard" | "creator" | "business";
  is_verified: boolean;
  followers_count: number;
  following_count: number;
  posts_count: number;
  created_at: string;
};

export type Suspension = { reason: Reason; until: string | null };
/** Le membre connecté : son profil, son rôle et son éventuelle suspension. */
export type Account = Profile & { role: "moderator" | "admin" | null; suspension: Suspension | null };

/** Le strict nécessaire pour afficher un membre dans une liste. */
export type Person = Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_verified">;

export type Media = { path: string; width: number; height: number; alt: string; position: number };

export type Post = {
  id: string;
  body: string;
  visibility: Visibility;
  reactions_count: number;
  comments_count: number;
  created_at: string;
  /** Retiré par la modération : seul l'auteur le voit encore. */
  removed_at: string | null;
  author: Person;
  media: Media[];
  my_reaction: ReactionType | null;
  is_saved: boolean;
};

export type Notification = {
  id: string;
  type: "follow" | "follow_request" | "follow_accepted" | "reaction" | "comment" | "reply";
  created_at: string;
  read_at: string | null;
  post_id: string | null;
  actor: Person;
  post: { body: string } | null;
  comment: { body: string } | null;
};

export type Comment = {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  /** Retiré par la modération : seul l'auteur le voit encore. */
  removed_at: string | null;
  author: Person;
};

export type Moderation = {
  queue: {
    kind: TargetKind;
    id: string;
    reasons: Reason[];
    first_at: string;
    removed: boolean;
    body: string;
    media: Omit<Media, "position">[];
    author: Person;
    author_suspended: boolean;
    author_removed: number;
  }[];
  suspended: (Suspension & { created_at: string; person: Person })[];
  history: {
    id: number;
    kind: TargetKind;
    target_id: string;
    action: ModerationAction;
    reason: Reason | null;
    until: string | null;
    excerpt: string;
    created_at: string;
    member: string;
    moderator: string | null;
    can_restore: boolean;
  }[];
};

/** Position dans une liste, pour charger la suite. */
export type Cursor = { at: string; id: string };

/** Réponse uniforme de toutes les actions serveur. */
export type ActionState = { ok: boolean; message?: string; fields?: Record<string, string> };
