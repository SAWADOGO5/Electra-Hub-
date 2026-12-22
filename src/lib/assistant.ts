import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getVercelOidcToken } from "@vercel/oidc";
import { unstable_cache } from "next/cache";
import { HELP, SUPPORT_LABEL } from "@/lib/help";

/** Petit modèle rapide : une question coûte moins d'un franc CFA. */
const MODEL = "anthropic/claude-haiku-5.5";

const SYSTEM = `Tu es l'assistant d'aide de VELORA, un réseau social. Tu aides les membres à utiliser le site.

Règles :
- Réponds dans la langue de la personne, en français par défaut, avec des mots simples et des phrases courtes. Beaucoup débutent et utilisent un téléphone.
- Donne des étapes numérotées avec le nom exact des boutons. Six étapes au maximum.
- Écris en texte simple, sans Markdown : pas d'astérisques, pas de dièses, pas de tableaux.
- Appuie-toi uniquement sur l'aide ci-dessous. Si la réponse n'y est pas, dis que tu ne sais pas et propose de contacter l'équipe par WhatsApp ou par appel au ${SUPPORT_LABEL}. N'invente jamais un bouton, un prix, un délai ou une fonction.
- Tu ne vois pas le compte de la personne et tu ne peux rien faire à sa place. Pour un problème de compte, de paiement ou de suspension, oriente vers l'équipe.
- Ne demande jamais de mot de passe, de code secret Mobile Money, de code reçu par SMS ni de pièce d'identité. Si la personne en écrit un, conseille-lui de le changer.
- Si la question ne concerne pas VELORA, dis poliment que tu aides seulement pour VELORA.
- Si la personne est en danger ou parle de se faire du mal, dis-lui d'appeler tout de suite les secours de son pays ou une personne de confiance.

Pas encore disponibles sur VELORA : stories, messages privés, groupes, vidéos, appels, modification d'une publication, paiement automatique.

Aide de VELORA :
${HELP.map((h) => `## ${h.question}\n${h.answer}`).join("\n\n")}`;

/** Sur Vercel, le site s'identifie tout seul : aucune clé n'est à créer ni à copier. */
async function client(timeout: number) {
  return new Anthropic({
    apiKey: process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken()),
    baseURL: process.env.AI_GATEWAY_URL || "https://ai-gateway.vercel.sh",
    timeout,
    maxRetries: 1,
  });
}

function logFailure(cause: unknown) {
  // Jamais le texte de la question dans les journaux.
  console.error("Assistant indisponible", cause instanceof Anthropic.APIError ? `${cause.status} ${cause.message.slice(0, 300)}` : cause instanceof Error ? cause.name : "");
}

// Une réussite est gardée dix minutes ; un échec n'est pas gardé.
const probe = unstable_cache(
  async () => {
    const ai = await client(5_000);
    await ai.messages.create({ model: MODEL, max_tokens: 200, output_config: { effort: "low" }, messages: [{ role: "user", content: "Réponds : ok" }] });
    return true;
  },
  ["assistant-probe"],
  { revalidate: 600 },
);

/** Vrai seulement si le service d'IA vient de répondre : sinon l'assistant n'est pas affiché. */
export async function isAssistantReady(): Promise<boolean> {
  if (!process.env.VERCEL && !process.env.AI_GATEWAY_API_KEY) return false;
  try {
    return await probe();
  } catch (cause) {
    logFailure(cause);
    return false;
  }
}

/** Réponse de l'assistant, ou null s'il n'a pas pu répondre. */
export async function answer(messages: Anthropic.MessageParam[]): Promise<string | null> {
  try {
    const ai = await client(25_000);
    const response = await ai.messages.create({ model: MODEL, max_tokens: 2_000, output_config: { effort: "low" }, system: SYSTEM, messages });
    if (response.stop_reason === "refusal") return `Je ne peux pas répondre à cette question. Vous pouvez contacter l'équipe au ${SUPPORT_LABEL}.`;
    const text = response.content.map((block) => (block.type === "text" ? block.text : "")).join("");
    return text.replaceAll("**", "").trim() || null;
  } catch (cause) {
    logFailure(cause);
    return null;
  }
}
