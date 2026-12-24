"use client";

import { useActionState, useState, useTransition } from "react";
import { deletePage, followPage, savePage } from "@/actions/pages";
import { AboutFields } from "@/components/profile/about-fields";
import { Button, SubmitButton } from "@/components/ui/button";
import { Field, Notice, Select, TextArea } from "@/components/ui/field";
import { PAGE_CATEGORIES } from "@/lib/pages";
import type { ActionState, MemberPage } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

const START: ActionState = { ok: false };
const CATEGORIES = Object.entries(PAGE_CATEGORIES).map(([code, label]) => ({ code, label }));

type Options = { code: string; label: string }[];

export function PageForm({ page, countries, languages }: { page?: MemberPage; countries: Options; languages: Options }) {
  const [values, setValues] = useState({ name: page?.name ?? "", category: page?.category ?? "", bio: page?.bio ?? "", country: page?.country ?? "", language: page?.language ?? "" });
  const [state, action] = useActionState(savePage, START);
  const bind = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: state.fields?.[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  return (
    <form action={action} className="space-y-4">
      {page && <input type="hidden" name="id" value={page.id} />}
      <Field label="Nom de la page" required minLength={2} maxLength={LIMITS.name} {...bind("name")} />
      <Select label="Catégorie" required placeholder="Choisir" options={CATEGORIES} {...bind("category")} />
      <TextArea label="Présentation (facultatif)" rows={3} maxLength={LIMITS.bio} hint="Que trouve-t-on sur cette page ? 300 caractères maximum." {...bind("bio")} />
      <Select label="Pays (facultatif)" placeholder="Non indiqué" options={countries} {...bind("country")} />
      <Select label="Langue (facultatif)" placeholder="Non indiquée" options={languages} {...bind("language")} />
      <AboutFields {...(page ? { about: page } : {})} errors={state.fields} />
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <SubmitButton>{page ? "Enregistrer" : "Créer la page"}</SubmitButton>
    </form>
  );
}

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (action: () => Promise<ActionState | undefined>) =>
    start(async () => {
      // Une redirection ne renvoie rien : ce n'est pas une erreur.
      const result = await action();
      setError(!result || result.ok ? "" : (result.message ?? ""));
    });
  const alert = error && (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  );
  return { pending, run, alert };
}

export function FollowPageButton({ id, following }: { id: string; following: boolean }) {
  const { pending, run, alert } = useRun();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button variant={following ? "soft" : "gold"} pending={pending} onClick={() => run(() => followPage(id, !following).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." })))}>
        {following ? "Abonné" : "S'abonner"}
      </Button>
      {alert}
    </span>
  );
}

export function DeletePageButton({ id, name }: { id: string; name: string }) {
  const { pending, run, alert } = useRun();
  return (
    <div className="space-y-2">
      <Button
        variant="danger"
        pending={pending}
        onClick={() => window.confirm(`Supprimer définitivement la page « ${name} » et toutes ses publications ?`) && run(() => deletePage(id))}
      >
        Supprimer la page
      </Button>
      {alert}
    </div>
  );
}
