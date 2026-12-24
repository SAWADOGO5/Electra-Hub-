import { notFound } from "next/navigation";
import { z } from "zod";
import { Comments } from "@/components/posts/comments";
import { SinglePost } from "@/components/posts/single-post";
import { getComments, getPost } from "@/lib/queries";
import { signature } from "@/lib/pages";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Publication" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const me = await requireMember();
  const [post, comments] = await Promise.all([getPost(id), getComments(id)]);
  if (!post) notFound();
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Publication de {signature(post).person.display_name}</h1>
      <SinglePost post={post} me={me.id} />
      {!post.trashed_at && (
        <Comments postId={post.id} postAuthorId={post.author.id} me={me.id} comments={comments} canComment={post.can_comment} from={post.comments_from} />
      )}
    </div>
  );
}
