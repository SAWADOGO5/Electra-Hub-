import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { QuoteForm, RequestButtons } from "@/components/market/quote-actions";
import { OrderForm } from "@/components/market/shop-actions";
import { ItemMenu } from "@/components/posts/post-menu";
import { Avatar } from "@/components/profile/avatar";
import { PersonRow } from "@/components/profile/person-row";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { countryName, timeAgo } from "@/lib/locale";
import { averageLabel, MARKET_CATEGORIES, missingLabel, moneyLabel, quotesLabel, REQUEST_STATUS, reviewsLabel } from "@/lib/market";
import { pagePerson } from "@/lib/pages";
import { getMyShop, getQuoteRequest, isShopOpen } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Demande de devis" };

const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

export default async function QuoteRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const { id } = await params;
  const request = z.uuid().safeParse(id).success ? await getQuoteRequest(id) : null;
  if (!request) notFound();
  const mine = request.person.id === me.id;
  const open = request.status === "open";
  const canQuote = !mine && open && Boolean(await getMyShop(me.id).then((shop) => shop && !shop.removed_at && isShopOpen(me.id)));
  const { quantity, currency } = request;
  const sent = mine ? null : (request.quotes[0] ?? null);
  return (
    <div className="space-y-4">
      <article className="sheet space-y-4 p-4 sm:p-5">
        <div>
          <h1 dir="auto" className="break-words text-xl font-semibold">
            {request.title}
          </h1>
          <p className="text-sm text-muted">
            {MARKET_CATEGORIES[request.category]} · {timeAgo(request.created_at)}
          </p>
          <p className={`font-semibold ${request.status === "removed" ? "text-danger" : "text-accent"}`}>
            {REQUEST_STATUS[request.status]}
            {open && ` jusqu'au ${day.format(new Date(request.expires_at))}`}
          </p>
        </div>
        {request.status === "pending" && <p className="text-sm text-muted">Une personne de l&apos;équipe la lit avant de la montrer aux boutiques.</p>}
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-raised p-3">
          <div>
            <dt className="text-sm text-muted">Quantité</dt>
            <dd className="font-semibold">{quantity}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Budget pour le tout</dt>
            <dd className="font-semibold">{request.budget === null ? "Non précisé" : moneyLabel(request.budget, currency)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-sm text-muted">Livraison</dt>
            <dd className="font-semibold">
              {request.city}, {countryName(request.country)}
            </dd>
          </div>
        </dl>
        {request.description && (
          <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
            {request.description}
          </p>
        )}
        {mine ? (
          <RequestButtons id={request.id} open={open} canChange={request.status !== "pending" && request.status !== "removed"} />
        ) : (
          <div className="flex flex-wrap items-center">
            <ul className="-mx-4 min-w-0 flex-1">
              <PersonRow person={request.person} />
            </ul>
            {open && <ItemMenu target="request_id" id={request.id} canReport />}
          </div>
        )}
      </article>

      {mine && (
        <section className="space-y-3">
          <h2 className="px-1 text-lg font-semibold">{quotesLabel(request.quotes.length)}</h2>
          {request.quotes.length === 0 && open && (
            <div className="sheet">
              <EmptyState title="En attente des boutiques">Vous recevrez une notification à chaque devis.</EmptyState>
            </div>
          )}
          <ul className="space-y-3">
            {request.quotes.map((q) => (
              <li key={q.id} className="sheet space-y-3 p-4 sm:p-5">
                <Link href={`/pages/${q.shop.id}?vue=boutique`} className="flex items-center gap-3">
                  <Avatar person={pagePerson(q.shop)} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{q.shop.name}</span>
                    <span className="block text-sm text-muted">{q.summary?.average != null ? `${averageLabel(q.summary.average)} · ${reviewsLabel(q.summary.reviews)}` : "Pas encore d'avis"}</span>
                  </span>
                </Link>
                {q.summary && q.summary.not_received > 0 && <p className="text-sm text-danger">{missingLabel(q.summary.not_received)}</p>}
                <p>
                  <strong className="text-xl">{moneyLabel(q.price * quantity, currency)}</strong>
                  {quantity > 1 && (
                    <span className="block text-sm text-muted">
                      {quantity} × {moneyLabel(q.price, currency)}
                    </span>
                  )}
                </p>
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {q.message}
                </p>
                <ul className="-mx-4">
                  <PersonRow person={q.person}>
                    <Link href={`/messages/${q.person.username}`} className={buttonClass("line")}>
                      Message
                    </Link>
                  </PersonRow>
                </ul>
                {q.ordered && !open ? (
                  <Link href="/marche/commandes" className={buttonClass("line")}>
                    Devis accepté : voir la commande
                  </Link>
                ) : (
                  open && <OrderForm key={q.updated_at} quote={q.id} total={q.price * quantity} currency={currency} name={me.display_name} />
                )}
                <div className="flex flex-wrap items-center justify-between text-sm text-muted">
                  {timeAgo(q.updated_at)}
                  <ItemMenu target="page_id" id={q.shop.id} canReport />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!mine && (sent || open) && (
        <section className="sheet space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Mon devis</h2>
          {canQuote ? (
            <QuoteForm request={request.id} quantity={quantity} currency={currency} quote={sent} />
          ) : (
            <>
              {sent && (
                <p>
                  <strong>{moneyLabel(sent.price * quantity, currency)}</strong> ·{" "}
                  {sent.ordered ? "Accepté" : "Envoyé"}
                  <span dir="auto" className="mt-1 block whitespace-pre-wrap break-words text-muted">
                    {sent.message}
                  </span>
                </p>
              )}
              {sent?.ordered ? (
                <Link href="/marche/commandes?vue=ventes" className={buttonClass("line")}>
                  Voir mes ventes
                </Link>
              ) : open ? (
                <>
                  <p className="text-muted">Il faut une boutique ouverte pour répondre à cette demande.</p>
                  <Link href="/marche/boutique" className={buttonClass()}>
                    Ma boutique
                  </Link>
                </>
              ) : (
                <p className="text-muted">Cette demande n&apos;est plus ouverte.</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
