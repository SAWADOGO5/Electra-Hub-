import { notFound } from "next/navigation";
import { z } from "zod";
import { EditForm } from "@/components/posts/edit-form";
import { getPost } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Modifier la publication" };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const me = await requireMember();
  const post = await getPost(id);
  if (!post || post.author.id !== me.id || post.trashed_at || post.removed_at) notFound();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Modifier la publication</h1>
      <EditForm post={post} />
    </div>
  );
}
