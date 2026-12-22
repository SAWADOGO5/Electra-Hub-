"use client";

import { BookUser, MessageCircle, Search } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { findByPhone, savePhone, type PhoneSearch } from "@/actions/contacts";
import { PersonRow } from "@/components/profile/person-row";
import { Button } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { Field, Notice } from "@/components/ui/field";
import type { ActionState } from "@/lib/types";

const LOST = { ok: false, message: "Connexion interrompue. Réessayez." };

/** Répertoire du téléphone : Chrome sur Android seulement. Il ne donne que le contact choisi. */
type ContactsManager = { select: (fields: ["tel"], options: { multiple: false }) => Promise<{ tel?: string[] }[]> };
const directory = () => (navigator as Navigator & { contacts?: ContactsManager }).contacts;

export function FindByPhone({ invite }: { invite: string }) {
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<PhoneSearch | null>(null);
  const [pending, start] = useTransition();
  const canPick = useSyncExternalStore(
    () => () => {},
    () => Boolean(directory()?.select),
    () => false,
  );
  const search = (value: string) => start(async () => setResult(await findByPhone(value).catch(() => LOST)));

  async function pick() {
    try {
      const [contact] = (await directory()!.select(["tel"], { multiple: false })) ?? [];
      const number = contact?.tel?.[0];
      if (!number) return;
      setPhone(number);
      search(number);
    } catch {
      setResult({ ok: false, message: "Le répertoire n'a pas pu s'ouvrir. Écrivez le numéro." });
    }
  }

  return (
    <div className="space-y-4">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          search(phone);
        }}
      >
        <Field
          label="Numéro de la personne"
          name="phone"
          type="tel"
          autoComplete="off"
          required
          maxLength={30}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          hint="Pour un autre pays, commencez par + et l'indicatif, par exemple +225."
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={pending}>
            {!pending && <Search className="size-5" aria-hidden />}
            Chercher
          </Button>
          {canPick && (
            <Button variant="line" disabled={pending} onClick={pick}>
              <BookUser className="size-5" aria-hidden />
              Choisir dans mes contacts
            </Button>
          )}
        </div>
      </form>
      {result && !result.ok && <Notice>{result.message}</Notice>}
      {result?.people && (
        <div role="status" className="space-y-3 border-t border-line pt-4">
          {result.people.length > 0 ? (
            <>
              <ul className="-mx-4 divide-y divide-line">
                {result.people.map((person) => (
                  <PersonRow key={person.id} person={person}>
                    <Link href={`/messages/${person.username}`} className={buttonClass()}>
                      Message
                    </Link>
                  </PersonRow>
                ))}
              </ul>
              <p className="text-sm text-muted">
                Le {result.number} a été écrit par ce membre, sans vérification par SMS. Assurez-vous que c&apos;est bien la personne que vous connaissez,
                surtout avant de parler d&apos;argent.
              </p>
            </>
          ) : (
            <>
              <p>
                Aucun membre ne se trouve avec le {result.number}. La personne n&apos;est peut-être pas encore sur VELORA, ou n&apos;a pas ajouté son numéro.
              </p>
              <a
                href={`https://wa.me/${result.wa}?text=${encodeURIComponent(`Rejoins-moi sur VELORA pour discuter : ${invite}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass()}
              >
                <MessageCircle className="size-5" aria-hidden />
                L&apos;inviter par WhatsApp
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function MyPhone({ current }: { current: string }) {
  const [phone, setPhone] = useState(current);
  const [state, setState] = useState<ActionState>({ ok: true });
  const [pending, start] = useTransition();
  const save = (value: string) =>
    start(async () => {
      const result = await savePhone(value).catch(() => LOST);
      setState(result);
      if (result.ok) setPhone(value);
    });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(phone);
      }}
    >
      <Field label="Mon numéro" name="my-phone" type="tel" autoComplete="tel" required maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          Enregistrer mon numéro
        </Button>
        {current && (
          <Button variant="danger" pending={pending} onClick={() => save("")}>
            Retirer mon numéro
          </Button>
        )}
      </div>
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
    </form>
  );
}
