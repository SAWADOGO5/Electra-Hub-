import Link from "next/link";
import { JsonLd } from "@/components/market/json-ld";
import { LegalLinks } from "@/components/legal/legal";
import { Wordmark } from "@/components/ui/brand";
import { buttonClass } from "@/components/ui/button-class";
import { PUBLIC_URL } from "@/lib/env";
import { FEATURES } from "@/lib/features";

const NEXT = ["Moments", "Shorts", "Appels", "Studio", "Espace pro"];

/** Méridiens d'un globe, tracés en or : la signature visuelle de VELORA. */
function Meridians() {
  return (
    <svg
      viewBox="-400 -400 800 800"
      fill="none"
      stroke="var(--gold)"
      strokeWidth="1"
      className="pointer-events-none absolute left-1/2 top-[74%] w-[62rem] max-w-none -translate-x-1/2 opacity-60"
      aria-hidden
    >
      {[390, 330, 240, 125, 1].map((rx, i) => (
        <ellipse key={rx} rx={rx} ry="390" pathLength={1} className="animate-trace" style={{ animationDelay: `${i * 90}ms` }} />
      ))}
      {[-250, -130, 0, 130, 250].map((y, i) => {
        const half = Math.sqrt(390 ** 2 - y ** 2);
        return <path key={y} d={`M${-half} ${y}H${half}`} pathLength={1} className="animate-trace" style={{ animationDelay: `${300 + i * 90}ms` }} />;
      })}
    </svg>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ compte?: string }> }) {
  const { compte } = await searchParams;
  return (
    <main className="overflow-hidden">
      <JsonLd data={{ "@type": "WebSite", name: "VELORA", url: `${PUBLIC_URL}/`, inLanguage: "fr" }} />
      <JsonLd data={{ "@type": "Organization", name: "VELORA", url: `${PUBLIC_URL}/`, logo: `${PUBLIC_URL}/icons/velora-512.png` }} />
      {compte === "supprime" && (
        <p role="status" className="bg-gold px-4 py-3 text-center text-night">
          Votre compte et vos données ont été supprimés.
        </p>
      )}
      <section className="relative isolate flex min-h-[92dvh] flex-col overflow-hidden px-5">
        <Meridians />
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-5">
          <Wordmark />
          <Link href="/connexion" className={buttonClass("quiet", "-mr-4")}>
            Se connecter
          </Link>
        </header>
        <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-7 pb-[26dvh] text-center">
          <h1 className="font-display text-[clamp(2.5rem,10vw,5.5rem)] font-light leading-[1.05] tracking-tight" lang="en">
            Connect the world.
            <br />
            <span className="text-gold">Elevate the experience.</span>
          </h1>
          <p className="max-w-md text-lg text-muted">
            Le réseau social né d&apos;une vision africaine et ouvert au monde entier. Léger sur votre forfait, exigeant sur votre vie privée.
          </p>
          <Link href="/inscription" className={buttonClass("gold", "px-8")}>
            Créer mon compte
          </Link>
        </div>
      </section>

      <section className="bg-surface px-5 py-16 sm:py-24">
        <div className="mx-auto max-w-5xl">
          <h2 className="font-display text-3xl font-light sm:text-4xl">Disponible dès maintenant</h2>
          <dl className="mt-10 grid gap-10 sm:grid-cols-3">
            {FEATURES.map(([title, text]) => (
              <div key={title} className="border-t border-accent pt-4">
                <dt className="font-display text-xl">{title}</dt>
                <dd className="mt-2 leading-relaxed text-muted">{text}</dd>
              </div>
            ))}
          </dl>
          <Link href="/boutiques" className={buttonClass("line", "mt-10")}>
            Voir les boutiques
          </Link>
        </div>
      </section>

      <section className="px-5 py-16 sm:py-24">
        <div className="mx-auto max-w-5xl">
          <h2 className="font-display text-3xl font-light sm:text-4xl">En préparation</h2>
          <p className="mt-3 max-w-lg text-muted">Ces espaces ne sont pas encore ouverts. Ils arriveront un par un, une fois testés.</p>
          <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3 font-display text-2xl font-light text-gold">
            {NEXT.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </section>
      <footer className="border-t border-line px-5 py-8 text-center text-sm text-muted">
        <LegalLinks className="justify-center" />
        <p className="mt-4">VELORA</p>
      </footer>
    </main>
  );
}
