import { ReelForm } from "@/components/reels/reel-form";
import { getMyPages } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Nouveau réel" };

export default async function NewReelPage({ searchParams }: { searchParams: Promise<{ page?: unknown }> }) {
  const me = await requireMember();
  const [{ page }, settings, pages] = await Promise.all([searchParams, getSettings(me.id), getMyPages(me.id)]);
  const open = pages.filter((p) => !p.removed_at);
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Nouveau réel</h1>
      <ReelForm me={me} pages={open} startPage={open.find((p) => p.id === page)?.id ?? ""} defaults={{ visibility: settings.post_visibility, comments: settings.post_comments }} />
    </div>
  );
}
