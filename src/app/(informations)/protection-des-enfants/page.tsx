import { ContactButtons } from "@/components/help/contact";
import { LegalPage, LegalSection } from "@/components/legal/legal";

export const metadata = { title: "Protection des enfants" };

// Exigée par Google Play pour un réseau social : normes publiques contre l'exploitation sexuelle des enfants.
export default function ChildSafetyPage() {
  return (
    <LegalPage
      title="Protection des enfants"
      intro="VELORA est réservé aux personnes de 18 ans ou plus. L'exploitation et les abus sexuels d'enfants y sont interdits, sans aucune exception."
    >
      <LegalSection title="Ce qui est interdit">
        <ul>
          <li>toute image, vidéo, texte ou dessin qui montre un enfant de façon sexuelle, même créé par ordinateur ;</li>
          <li>approcher un enfant dans un but sexuel, ou lui demander des images ou une rencontre ;</li>
          <li>menacer un enfant de diffuser ses images, ou lui réclamer de l&apos;argent ;</li>
          <li>vendre, demander, échanger ou partager un lien vers ces contenus ;</li>
          <li>la traite d&apos;enfants, et tout ce qui encourage ou banalise ces actes.</li>
        </ul>
        <p>Cela vaut partout sur VELORA : profils, publications, commentaires, messages privés, groupes et Marché.</p>
      </LegalSection>
      <LegalSection title="Signaler">
        <p>
          Dans VELORA, touchez les trois points près du contenu, ou les options du message, puis « Signaler ». La personne signalée ne saura pas que
          c&apos;est vous. Vous pouvez aussi nous écrire sans avoir de compte :
        </p>
        <ContactButtons />
        <p>
          N&apos;envoyez pas l&apos;image elle-même et ne la partagez avec personne : dites-nous seulement où elle se trouve. Si un enfant est en danger
          maintenant, appelez d&apos;abord la police ou les secours de votre pays.
        </p>
      </LegalSection>
      <LegalSection title="Ce que nous faisons">
        <ul>
          <li>Une personne de l&apos;équipe examine ces signalements en priorité.</li>
          <li>Un contenu confirmé est retiré et le compte est suspendu sans limite de durée.</li>
          <li>Un cas confirmé est transmis aux autorités compétentes, et nous répondons à leurs demandes légales.</li>
          <li>Le compte d&apos;une personne de moins de 18 ans est fermé quand nous l&apos;apprenons.</li>
        </ul>
        <p>
          Nos limites : l&apos;âge est déclaré par le membre, et les photos et messages privés ne sont pas analysés automatiquement. Vos signalements
          sont donc essentiels.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
