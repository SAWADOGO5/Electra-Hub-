import { Bell, Bookmark, Database, Gift, KeyRound, LifeBuoy, Lock, Palette, SquarePen, Trash2, UserRound, UserRoundX } from "lucide-react";
import Link from "next/link";
import { LegalLinks } from "@/components/legal/legal";
import { SignOutForm } from "@/components/notifications/push";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { SettingsList } from "@/components/profile/settings-page";
import { SubmitButton } from "@/components/ui/button";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Paramètres" };

/** Uniquement des réglages qui marchent : ajouter une ligne quand la page existe. */
export default async function SettingsHome() {
  const me = await requireMember();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Paramètres</h1>
      <Link href={`/u/${me.username}`} className="sheet flex items-center gap-3 p-4">
        <Avatar person={me} />
        <span className="min-w-0">
          <PersonName person={me} />
          <span className="block truncate text-sm text-muted">@{me.username}</span>
        </span>
      </Link>
      <SettingsList
        entries={[
          { href: "/parametres/profil", label: "Profil", hint: "Nom, photo, couverture, biographie, pays, services, liens", Icon: UserRound, gem: "gold" },
          { href: "/parametres/compte", label: "Compte et sécurité", hint: "Mot de passe, appareils connectés, mes données", Icon: KeyRound, gem: "emerald" },
          { href: "/parametres/confidentialite", label: "Confidentialité", hint: "Compte privé, messages, membres bloqués", Icon: Lock, gem: "sapphire" },
          { href: "/parametres/publications", label: "Publications", hint: "Qui voit et qui commente par défaut", Icon: SquarePen, gem: "amethyst" },
        ]}
      />
      <SettingsList
        entries={[
          { href: "/parametres/notifications", label: "Notifications et sons", hint: "Téléphone, réactions, commentaires, abonnés", Icon: Bell, gem: "ruby" },
          { href: "/parametres/affichage", label: "Affichage et accessibilité", hint: "Thème, taille du texte, contraste, animations", Icon: Palette, gem: "amber" },
          { href: "/parametres/donnees", label: "Données mobiles", hint: "Économiser votre forfait Internet", Icon: Database, gem: "turquoise" },
        ]}
      />
      <SettingsList
        entries={[
          { href: "/enregistrements", label: "Enregistrements", hint: "Les publications que vous gardez", Icon: Bookmark, gem: "gold" },
          { href: "/corbeille", label: "Corbeille", hint: "Restaurer ou effacer vos publications", Icon: Trash2, gem: "ruby" },
          { href: "/parrainage", label: "Inviter des amis", hint: "Votre lien d'invitation", Icon: Gift, gem: "emerald" },
          { href: "/aide", label: "Aide et contact", hint: "Réponses rapides, nous écrire", Icon: LifeBuoy, gem: "sapphire" },
        ]}
      />
      <SignOutForm>
        <SubmitButton variant="line" className="w-full">
          Se déconnecter
        </SubmitButton>
      </SignOutForm>
      <SettingsList entries={[{ href: "/parametres/supprimer", label: "Supprimer mon compte", hint: "Effacement définitif", Icon: UserRoundX, gem: "ruby" }]} />
      <LegalLinks className="px-1" />
    </div>
  );
}
