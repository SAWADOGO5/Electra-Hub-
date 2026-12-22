import Link from "next/link";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";

export default function NotFound() {
  return (
    <main className="grid min-h-[70dvh] place-items-center">
      <EmptyState
        title="Cette page est introuvable"
        action={
          <Link href="/fil" className={buttonClass()}>
            Retour au fil
          </Link>
        }
      >
        Elle a été supprimée, ou vous n&apos;avez pas l&apos;autorisation de la voir.
      </EmptyState>
    </main>
  );
}
