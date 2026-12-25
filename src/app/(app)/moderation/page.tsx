import Link from "next/link";
import { notFound } from "next/navigation";
import { Decision, UndoButton } from "@/components/moderation/decision";
import { Ads, Shops, Verifications } from "@/components/moderation/requests";
import { PersonRow } from "@/components/profile/person-row";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { messageMediaUrl, postImageUrl, profileImageUrl, videoUrl } from "@/lib/media";
import { ACTION_LABELS, KIND_LABELS, REASONS, suspensionEnd, type Reason } from "@/lib/moderation";
import { getAdminRequests, getModeration } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Modération" };

const isVoice = (path: string) => /\.(webm|m4a)$/.test(path);
/** Une vidéo a une taille d'image, un message vocal n'en a pas. */
const isVideo = (m: { path: string; width: number | null }) => /\.(mp4|webm)$/.test(m.path) && Boolean(m.width);

/** Motifs du plus cité au moins cité. */
function tally(reasons: Reason[]): [Reason, number][] {
  const counts = new Map<Reason, number>();
  for (const reason of reasons) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function Tabs({ active, counts }: { active: "" | "badges" | "publicites" | "boutiques"; counts: [number, number, number, number] }) {
  const tabs = [
    ["", "Signalements", counts[0]],
    ["badges", "Badges", counts[1]],
    ["publicites", "Publicités", counts[2]],
    ["boutiques", "Boutiques", counts[3]],
  ] as const;
  return (
    <nav aria-label="Sections de la modération" className="flex gap-5 overflow-x-auto px-1 [&>a]:shrink-0">
      {tabs.map(([key, label, count]) => (
        <Link
          key={key}
          href={key ? `/moderation?vue=${key}` : "/moderation"}
          aria-current={key === active ? "page" : undefined}
          className={`min-h-11 border-b-2 py-2 ${key === active ? "border-gold text-ivory" : "border-transparent text-muted"}`}
        >
          {label}
          {count > 0 && ` (${count})`}
        </Link>
      ))}
    </nav>
  );
}

export default async function ModerationPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const me = await requireMember();
  if (!me.role) notFound();
  const isAdmin = me.role === "admin";
  const { vue } = await searchParams;
  const [{ queue, suspended, history }, requests] = await Promise.all([getModeration(), isAdmin ? getAdminRequests() : null]);
  const active = vue === "badges" || vue === "publicites" || vue === "boutiques" ? vue : "";
  const tabs = requests && (
    <Tabs
      active={active}
      counts={[queue.length, requests.verifications.length, requests.ads.filter((ad) => ad.status === "pending" || ad.payment).length, requests.shops.length]}
    />
  );
  if (requests && active) {
    return (
      <div className="space-y-4">
        <h1 className="px-1 font-display text-2xl font-light">Modération</h1>
        {tabs}
        {active === "badges" ? <Verifications {...requests} /> : active === "boutiques" ? <Shops {...requests} /> : <Ads {...requests} />}
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="px-1 font-display text-2xl font-light">Modération</h1>
        {tabs}
        {queue.length === 0 && (
          <div className="sheet">
            <EmptyState title="Aucun signalement à traiter">Les contenus signalés par les membres apparaîtront ici.</EmptyState>
          </div>
        )}
        <ul className="space-y-4">
          {queue.map((item) => {
            const reasons = tally(item.reasons);
            // Une annonce cachée et encore à traiter attend une autorisation.
            const held = (item.kind === "listing" || item.kind === "request") && item.removed;
            return (
              <li key={item.id} className="sheet space-y-4 p-4 sm:p-5">
                {item.reasons.includes("child_safety") && <p className="font-semibold text-danger">Prioritaire : la sécurité d&apos;un enfant est en jeu</p>}
                <p className="text-sm text-muted">
                  {KIND_LABELS[item.kind]} · {item.reasons.length} signalement{item.reasons.length > 1 && "s"} ·{" "}
                  {reasons.map(([reason, n]) => `${REASONS[reason]}${n > 1 ? ` (${n})` : ""}`).join(", ")} · {timeAgo(item.first_at)}
                </p>
                <ul className="-mx-4 -mt-3">
                  <PersonRow person={item.author} />
                </ul>
                {(item.author_removed > 0 || item.author_suspended || item.removed) && (
                  <p className="text-sm text-danger">
                    {[
                      item.author_suspended && "Compte déjà suspendu",
                      held ? `${item.kind === "request" ? "Demande" : "Annonce"} cachée en attendant votre décision` : item.removed && "Contenu déjà retiré",
                      item.author_removed > 0 && `${item.author_removed} sanction${item.author_removed > 1 ? "s" : ""} auparavant`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {item.body ? (
                  <p dir="auto" className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed">
                    {item.body}
                  </p>
                ) : (
                  <p className="text-muted">{item.kind === "profile" ? "Pas de biographie." : "Aucun texte."}</p>
                )}
                {item.media.length > 0 && (
                  <details>
                    <summary className="min-h-11 py-2.5 font-semibold text-accent">
                      {item.media.some((m) => isVideo(m))
                        ? "Voir la vidéo"
                        : item.media.some((m) => isVoice(m.path))
                        ? "Écouter le message vocal"
                        : `Voir ${item.media.length > 1 ? `les ${item.media.length} photos` : "la photo"}`}
                    </summary>
                    <div className="mt-2 grid gap-2">
                      {item.media.map((m) =>
                        isVideo(m) ? (
                          <video key={m.path} src={videoUrl(m.path)} controls playsInline preload="none" className="max-h-[70dvh] w-full rounded-xl bg-black" />
                        ) : isVoice(m.path) ? (
                          <audio key={m.path} src={item.kind === "message" ? messageMediaUrl(m.path) : postImageUrl(m.path)} controls preload="none" className="w-full" />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={m.path} src={item.kind === "page" ? profileImageUrl(m.path) : item.kind === "message" ? messageMediaUrl(m.path) : postImageUrl(m.path)} alt={m.alt || "Photo signalée"} width={m.width} height={m.height} loading="lazy" className="h-auto w-full rounded-xl bg-raised" />
                        ),
                      )}
                    </div>
                  </details>
                )}
                <Decision kind={item.kind} id={item.id} username={item.author.username} suggested={reasons[0]?.[0] ?? "other"} removed={item.removed && !held} held={held} />
              </li>
            );
          })}
        </ul>
      </section>

      {suspended.length > 0 && (
        <section className="sheet space-y-2 p-4 sm:p-5">
          <h2 className="font-display text-xl">Comptes suspendus</h2>
          <ul className="divide-y divide-line">
            {suspended.map(({ person, reason, until }) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{person.display_name}</p>
                  <p className="text-sm text-muted">
                    @{person.username} · {REASONS[reason]}, {suspensionEnd(until)}
                  </p>
                </div>
                <UndoButton kind="profile" id={person.id} action="unsuspend" label="Lever la suspension" question={`Rendre son compte à @${person.username} ?`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section className="sheet space-y-2 p-4 sm:p-5">
          <h2 className="font-display text-xl">Dernières décisions</h2>
          <ul className="divide-y divide-line">
            {history.map((entry) => (
              <li key={entry.id} className="space-y-1 py-3">
                <p className="font-semibold">
                  {ACTION_LABELS[entry.action]}
                  {entry.reason && ` : ${(REASONS[entry.reason] ?? "Autre raison").toLowerCase()}`}
                </p>
                <p className="text-sm text-muted">
                  {KIND_LABELS[entry.kind]} de{" "}
                  <Link href={`/u/${entry.member}`} className="underline underline-offset-4">
                    @{entry.member}
                  </Link>{" "}
                  · {entry.moderator ? `par @${entry.moderator}` : "modérateur parti"} · {timeAgo(entry.created_at)}
                </p>
                {entry.excerpt && (
                  <p dir="auto" className="line-clamp-2 break-words text-sm">
                    {entry.excerpt}
                  </p>
                )}
                {entry.can_restore && entry.kind !== "profile" && (
                  <UndoButton kind={entry.kind} id={entry.target_id} action="restore" label="Rétablir" question="Rendre ce contenu de nouveau visible ?" />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
