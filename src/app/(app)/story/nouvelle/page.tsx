import { StoryForm } from "@/components/stories/story-form";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Nouvelle story" };

export default async function NewStoryPage() {
  const me = await requireMember();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Nouvelle story</h1>
      <StoryForm me={me.id} isPrivate={me.is_private} />
    </div>
  );
}
