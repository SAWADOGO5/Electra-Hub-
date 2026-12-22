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
  author: Person;
  media: Media[];
  my_reaction: ReactionType | null;
};

export type Comment = {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  author: Person;
};

/** Position dans une liste, pour charger la suite. */
export type Cursor = { at: string; id: string };

/** Réponse uniforme de toutes les actions serveur. */
export type ActionState = { ok: boolean; message?: string; fields?: Record<string, string> };
