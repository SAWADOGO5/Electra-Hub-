import { ReelForm } from "@/components/reels/reel-form";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Nouveau réel" };

export default async function NewReelPage() {
  const me = await requireMember();
  const settings = await getSettings(me.id);
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Nouveau réel</h1>
      <ReelForm me={me.id} defaults={{ visibility: settings.post_visibility, comments: settings.post_comments }} />
    </div>
  );
}
