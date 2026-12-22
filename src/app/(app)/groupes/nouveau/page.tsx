import { NewGroup } from "@/components/groups/new-group";
import { getGroupCandidates } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Nouveau groupe" };

export default async function NewGroupPage() {
  await requireMember();
  const people = await getGroupCandidates();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Nouveau groupe</h1>
      <section className="sheet p-4 sm:p-6">
        <NewGroup people={people} />
      </section>
    </div>
  );
}
