import { HELP } from "@/lib/help";

type Entry = (typeof HELP)[number];

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const IGNORED = new Set(
  "a ai au aux avec bonjour c ca ce ces cet cette comment dans de des d du elle en est et etre faire fait faut il ils j je l la le les leur lui m ma mais me mes moi mon n ne nous on ou par pas peut peux plus pour pourquoi qu quand que quel quelle quelles quels qui quoi s sa salut se ses si son suis sur svp t ta te tes toi ton tu un une velora veux voir vos votre vous y".split(" "),
);

/** Mots des membres → mots de l'aide. Une entrée par famille, sans accent. */
const FAMILIES = [
  "publier poster post publication partager",
  "photo image",
  "message mp dm inbox ecrire discuter discussion tchat chat",
  "vocal audio micro voix",
  "groupe",
  "numero telephone tel contact",
  "vendre vente vendeur annonce article marche boutique marketplace",
  "acheter achat acheteur arnaque arnaquer arnaqueur escroc escroquerie voleur",
  "avis note etoile",
  "supprimer effacer enlever retirer",
  "compte profil",
  "nom pseudo couverture modifier changer",
  "prive cacher confidentialite",
  "bloquer signaler deranger derange harceler harcelement insulte menace",
  "notification alerte son sonnerie",
  "badge verifie verification certifie certification",
  "publicite pub booster boost sponsoriser promouvoir promotion",
  "payer paiement argent prix orange moov",
  "inviter invitation ami parrainage gagner",
  "passe password mdp oublie connexion connecter",
  "email mail e courriel confirmation inscription inscrire recu",
  "donnees telecharger",
  "robot captcha verification coche",
  "lien site faux pirate piratage hacker securite",
  "interdit illegal drogue arme medicament",
].map((family) => family.split(" "));

/** « vendeurs » et « vendeur » se ressemblent ; « vendre » et « vocal » non. */
const stem = (word: string) => word.replace(/(ements?|ations?|euses?|eurs?|ees?|ers?|es|s|x|e)$/, "") || word;

/** Une lettre de trop, oubliée ou changée, sur les mots assez longs. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i] && i < a.length) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}

const same = (a: string, b: string) => near(a, b) || (stem(a).length > 2 && stem(a) === stem(b));
const words = (text: string) => plain(text).split(" ").filter((w) => w && !IGNORED.has(w));

const INDEX = HELP.map((entry) => ({ entry, question: words(`${entry.question} ${entry.words ?? ""}`), answer: words(entry.answer) }));
/** Un mot présent partout (« touchez ») aide moins à choisir qu'un mot rare. */
const rarity = (word: string) => 1 / (1 + INDEX.filter((d) => d.question.concat(d.answer).some((w) => same(w, word))).length / 4);

/** Les réponses écrites les plus proches, la meilleure en premier. Rien n'est inventé ni envoyé. */
export function searchHelp(question: string, store = false): Entry[] {
  const asked = [...new Set(words(question.slice(0, 300)))];
  if (!asked.length) return [];
  const scored = INDEX.map(({ entry, ...doc }) => {
    let score = 0;
    let matched = 0;
    for (const word of asked) {
      const family = FAMILIES.find((f) => f.some((w) => same(w, word))) ?? [];
      const weight = rarity(word);
      const points = doc.question.some((w) => same(w, word))
        ? 3
        : doc.question.some((w) => family.some((f) => same(f, w)))
          ? 1.8
          : doc.answer.some((w) => same(w, word))
            ? 1
            : 0;
      if (points) matched++;
      score += points * weight;
    }
    return { entry, score: score * (matched / asked.length) };
  }).filter((s) => !store || !s.entry.web).sort((a, b) => b.score - a.score);
  const best = scored[0]!.score;
  return best < 0.45 ? [] : scored.filter((s) => s.score >= best * 0.45).slice(0, 3).map((s) => s.entry);
}
