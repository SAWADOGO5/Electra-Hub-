import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { PushSettings, SignOutForm } from "@/components/notifications/push";
import { LegalLinks } from "@/components/legal/legal";
import { PersonRow } from "@/components/profile/person-row";
import { RelationButton } from "@/components/profile/relation-button";
import { DeleteAccountForm, ImagePicker, Preferences, ProfileForm } from "@/components/profile/settings-forms";
import { SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { countries, LANGUAGES } from "@/lib/locale";
import { getBlockedPeople, getPrivateChoices } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Paramètres" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sheet space-y-5 p-4 sm:p-6">
      <h2 className="font-display text-xl">{title}</h2>
      {children}
    </section>
  );
}

export default async function SettingsPage() {
  const me = await requireMember();
  const [blocked, choices, store] = await Promise.all([getBlockedPeople(me.id), getPrivateChoices(me.id), cookies()]);
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Paramètres</h1>
      <Section title="Profil">
        <div className="flex flex-wrap gap-3">
          <ImagePicker me={me.id} kind="avatar" label="Changer la photo de profil" />
          <ImagePicker me={me.id} kind="cover" label="Changer la couverture" />
        </div>
        <ProfileForm me={me} countries={countries()} languages={LANGUAGES} />
      </Section>
      <Section title="Confidentialité et affichage">
        <Preferences isPrivate={me.is_private} {...choices} theme={store.get("velora-theme")?.value === "ivoire" ? "ivoire" : "nuit"} />
      </Section>
      <Section title="Notifications">
        <PushSettings me={me.id} />
      </Section>
      <Section title="Membres bloqués">
        {blocked.length ? (
          <ul className="-mx-4 divide-y divide-line">
            {blocked.map((person) => (
              <PersonRow key={person.id} person={person}>
                <RelationButton action="unblock" personId={person.id} label="Débloquer" />
              </PersonRow>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Vous n&apos;avez bloqué personne.</p>
        )}
      </Section>
      <Section title="Vos données">
        <p className="text-muted">Téléchargez une copie de tout ce que VELORA conserve sur vous.</p>
        <a href="/export" download className={buttonClass("line")}>
          Télécharger mes données
        </a>
      </Section>
      <Section title="Session">
        <SignOutForm>
          <SubmitButton variant="line">Se déconnecter</SubmitButton>
        </SignOutForm>
      </Section>
      <Section title="Supprimer le compte">
        <DeleteAccountForm captcha={TURNSTILE_SITE_KEY} />
      </Section>
      <LegalLinks className="px-1" />
    </div>
  );
}
