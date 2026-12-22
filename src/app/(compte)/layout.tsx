import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui/brand";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-8">
      <Link href="/" className="self-center text-lg" aria-label="VELORA, accueil">
        <Wordmark />
      </Link>
      <div className="animate-rise my-auto space-y-6 py-10">{children}</div>
      <Link href="/aide" className="inline-flex min-h-11 items-center self-center text-sm text-muted underline underline-offset-4">
        Besoin d&apos;aide ?
      </Link>
    </main>
  );
}
