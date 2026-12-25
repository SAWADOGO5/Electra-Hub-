import { LegalPage, LegalSection } from "@/components/legal/legal";

export const metadata = { title: "Règles de la communauté" };

export default function RulesPage() {
  return (
    <LegalPage title="Règles de la communauté" intro="VELORA réunit des personnes de pays, de langues et de croyances différents. Ces règles valent pour tout le monde, partout sur le site.">
      <LegalSection title="Ce qui est interdit">
        <ul>
          <li>
            <strong>Harcèlement :</strong> menacer, humilier, faire chanter, ou publier les informations privées de quelqu&apos;un.
          </li>
          <li>
            <strong>Haine :</strong> attaquer une personne pour son origine, son ethnie, sa religion, son sexe, son orientation sexuelle ou son
            handicap.
          </li>
          <li>
            <strong>Violence :</strong> appeler à la violence, soutenir le terrorisme, ou montrer des images choquantes pour les glorifier.
          </li>
          <li>
            <strong>Nudité :</strong> publier des images sexuelles, ou des images intimes d&apos;une personne sans son accord.
          </li>
          <li>
            <strong>Mise en danger d&apos;enfants :</strong> tout contenu sexuel ou abusif impliquant un mineur est retiré et le compte est suspendu
            sans limite de durée.
          </li>
          <li>
            <strong>Arnaque :</strong> faux investissements, faux concours, usurpation d&apos;identité, ou demande de code secret, ou lien vers un faux site.
          </li>
          <li>
            <strong>Spam :</strong> messages répétés, faux comptes, ou abonnements achetés.
          </li>
          <li>
            <strong>Activité illégale :</strong> vendre, proposer ou promouvoir ce que la loi interdit, partout sur VELORA : annonces,
            publications, commentaires, groupes et messages.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="Vendre sur le Marché">
        <p>Il faut avoir au moins 18 ans et posséder réellement ce que vous vendez, avec de vraies photos. Il est interdit de vendre :</p>
        <ul>
          <li>des armes, des munitions ou des explosifs ;</li>
          <li>des drogues, des médicaments ou des produits de santé non autorisés ;</li>
          <li>des objets volés, des contrefaçons, de la fausse monnaie ou de faux documents ;</li>
          <li>des animaux sauvages protégés, ou des objets fabriqués à partir d&apos;eux ;</li>
          <li>des services sexuels, des organes, ou tout ce qui exploite une personne ;</li>
          <li>des comptes, des codes ou des données d&apos;autres personnes ;</li>
          <li>des placements d&apos;argent, des prêts ou des jeux d&apos;argent.</li>
        </ul>
        <p>
          Dans une boutique, un service se montre avec une photo de votre propre travail. Un produit repris chez un fournisseur garde les photos du
          fournisseur, avec son accord. N&apos;acceptez que les commandes que vous pouvez livrer, et ne prenez jamais l&apos;adresse d&apos;un client pour autre chose.
        </p>
        <p>
          Une annonce qui nomme clairement un produit interdit est refusée. Si un mot laisse un doute, l&apos;annonce reste cachée jusqu&apos;à ce
          qu&apos;une personne de l&apos;équipe la lise. Ce contrôle ne voit pas tout : signalez ce qui vous paraît illégal.
        </p>
        <p>
          Les avis doivent raconter une expérience réelle. Il est interdit d&apos;en acheter, d&apos;en écrire pour un proche, ou de menacer quelqu&apos;un
          pour faire changer le sien.
        </p>
      </LegalSection>
      <LegalSection title="Signaler un contenu">
        <p>
          Touchez les trois points près d&apos;une publication, d&apos;un commentaire, d&apos;une annonce, d&apos;un avis ou d&apos;un profil, puis choisissez un motif. La personne
          signalée ne saura pas que c&apos;est vous. Vous pouvez aussi la bloquer depuis son profil.
        </p>
        <p>En cas de danger immédiat, appelez d&apos;abord la police ou les secours de votre pays. VELORA n&apos;est pas un service d&apos;urgence.</p>
      </LegalSection>
      <LegalSection title="Ce qui se passe ensuite">
        <p>
          Une personne examine le signalement. Selon la gravité, le contenu reste en ligne ou est retiré, et le compte peut être suspendu pour un
          jour, une semaine, un mois ou sans limite. Une erreur peut être corrigée : un contenu retiré peut être rétabli.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
