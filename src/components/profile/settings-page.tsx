import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { GEMS, type Gem } from "@/components/ui/gems";

/** Une page de réglages, avec le retour vers la liste. */
export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <div>
        <Link href="/parametres" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-accent">
          <ChevronLeft className="size-5" aria-hidden />
          Paramètres
        </Link>
        <h1 className="px-1 font-display text-2xl font-light">{title}</h1>
      </div>
      {children}
    </div>
  );
}

export function SettingsSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="sheet space-y-5 p-4 sm:p-6">
      {title && <h2 className="font-display text-xl">{title}</h2>}
      {children}
    </section>
  );
}

export type SettingsEntry = { href: string; label: string; hint: string; Icon: LucideIcon; gem: Gem };

export function SettingsList({ entries }: { entries: SettingsEntry[] }) {
  return (
    <ul className="sheet divide-y divide-line overflow-hidden">
      {entries.map(({ href, label, hint, Icon, gem }) => (
        <li key={href}>
          <Link href={href} className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-raised">
            <span className={`grid size-11 shrink-0 place-items-center rounded-2xl border ${GEMS[gem]}`}>
              <Icon className="size-5" strokeWidth={1.7} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{label}</span>
              <span className="block text-sm text-muted">{hint}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
