"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-[70dvh] place-items-center">
      <EmptyState title="La page n'a pas pu se charger" action={<Button onClick={reset}>Réessayer</Button>}>
        Vérifiez votre connexion Internet, puis réessayez.
      </EmptyState>
    </main>
  );
}
