import { Composer } from "@/components/posts/composer";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Publier" };

export default async function PublishPage() {
  const me = await requireMember();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Nouvelle publication</h1>
      <Composer me={me.id} />
    </div>
  );
}
