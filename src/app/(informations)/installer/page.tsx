import Link from "next/link";
import { Install } from "@/components/install/install";
import { FEATURES } from "@/lib/features";

export const metadata = { title: "Installer VELORA", description: "Installez VELORA sur votre téléphone, gratuitement." };

export default function InstallPage() {
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/velora-192.png" alt="" width={192} height={192} className="size-20 shrink-0" />
        <div>
          <h1 className="font-display text-3xl font-light">Installer VELORA</h1>
          <p className="text-muted">Gratuit, sur votre écran d&apos;accueil.</p>
        </div>
      </header>
      <section aria-label="Installation" className="sheet space-y-4 p-4 sm:p-6">
        <Install />
        <p className="text-sm text-muted">
          L&apos;application prend très peu de place et se met à jour toute seule. Il faut une connexion Internet et un compte de 18 ans ou plus.
        </p>
      </section>
      <section aria-labelledby="fonctions" className="sheet space-y-3 p-4 sm:p-6">
        <h2 id="fonctions" className="font-display text-xl">
          Ce que vous pouvez faire
        </h2>
        <dl className="space-y-3">
          {FEATURES.map(([title, text]) => (
            <div key={title}>
              <dt className="font-semibold">{title}</dt>
              <dd className="text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="ancienne" className="sheet space-y-2 p-4 sm:p-6">
        <h2 id="ancienne" className="font-display text-xl">
          Vous voyez encore l&apos;ancienne icône ?
        </h2>
        <p>Supprimez l&apos;ancienne icône VELORA de votre téléphone, puis installez de nouveau depuis cette page. Votre compte et vos publications restent en ligne.</p>
      </section>
      <p className="text-sm text-muted">
        Pour votre sécurité : VELORA s&apos;installe seulement depuis cette page. L&apos;application n&apos;est pas encore sur le Play Store ni l&apos;App Store. Refusez tout
        fichier « APK » envoyé par une autre personne. Une question ?{" "}
        <Link href="/aide" className="text-accent underline underline-offset-4">
          Aide et contact
        </Link>
      </p>
    </div>
  );
}
