"use client";

import { useRouter } from "next/navigation";
import type { Post } from "@/lib/types";
import { PostCard } from "./post-card";

/** Publication seule ; revient au fil si son auteur la supprime. */
export function SinglePost({ post, me }: { post: Post; me: string }) {
  const router = useRouter();
  return <PostCard post={post} me={me} full onDeleted={() => router.replace("/fil")} />;
}
