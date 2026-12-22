import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Wordmark } from "@/components/ui/brand";
import { isConfigured } from "@/lib/env";

export const metadata = { title: "Configuration" };

/** Affichée tant que le site n'est pas relié à Supabase. */
export default async function Configuration() {
  await connection();
  if (isConfigured) redirect("/");
  return (
    <main className="mx-auto max-w-lg space-y-6 px-5 py-16">
      <Wordmark />
      <h1 className="font-display text-3xl font-light">Encore une étape</h1>
      <p className="text-muted">
        Le site fonctionne, mais il n&apos;est pas encore relié à sa base de données. Ajoutez ces deux variables dans Vercel, puis relancez le
        déploiement :
      </p>
      <ul className="sheet space-y-2 p-4 font-mono text-sm break-all">
        <li>NEXT_PUBLIC_SUPABASE_URL</li>
        <li>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</li>
      </ul>
      <p className="text-muted">Le détail se trouve dans le fichier docs/INSTALLATION.md du dépôt GitHub.</p>
    </main>
  );
}
