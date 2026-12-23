"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/actions/auth";
import { completeProfile } from "@/actions/profile";
import { Captcha } from "@/components/captcha";
import { SubmitButton } from "@/components/ui/button";
import { Field, Notice, Select } from "@/components/ui/field";
import type { ActionState } from "@/lib/types";

const START: ActionState = { ok: false };
const WAITING = "Vérification anti-robot…";

function Email({ error }: { error?: string | undefined }) {
  // Mémorisée pour ne pas devoir la retaper après une erreur.
  const [value, setValue] = useState("");
  return (
    <Field
      label="Adresse e-mail"
      name="email"
      type="email"
      autoComplete="email"
      inputMode="email"
      required
      value={value}
      onChange={(e) => setValue(e.target.value)}
      error={error}
    />
  );
}

function Password({ label = "Mot de passe", isNew = false, error }: { label?: string; isNew?: boolean; error?: string | undefined }) {
  const [visible, setVisible] = useState(false);
  // Gardé après une erreur, comme l'adresse : React vide sinon le champ.
  const [value, setValue] = useState("");
  return (
    <div>
      <Field
        label={label}
        name="password"
        type={visible ? "text" : "password"}
        autoComplete={isNew ? "new-password" : "current-password"}
        required
        value={value}
        onChange={(e) => setValue(e.target.value)}
        minLength={isNew ? 10 : undefined}
        hint={isNew ? "Au moins 10 caractères. Une courte phrase est plus sûre qu'un mot compliqué." : ""}
        error={error}
      />
      <button type="button" onClick={() => setVisible(!visible)} className="min-h-11 text-sm text-muted underline underline-offset-4">
        {visible ? "Masquer" : "Afficher"} le mot de passe
      </button>
    </div>
  );
}

export function SignInForm({ next, captcha }: { next: string; captcha: string }) {
  const [state, action] = useActionState(signIn, START);
  const [ready, setReady] = useState(!captcha);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="suite" value={next} />
      <Email />
      <Password />
      {state.message && <Notice>{state.message}</Notice>}
      <Captcha siteKey={captcha} attempt={state} onReady={setReady} />
      <SubmitButton className="w-full" disabled={!ready}>
        {ready ? "Se connecter" : WAITING}
      </SubmitButton>
    </form>
  );
}

function CheckInbox({ email, children }: { email: string; children: string }) {
  return (
    <div role="status" className="sheet space-y-3 p-5">
      <p className="font-display text-xl">Consultez vos e-mails</p>
      <p className="text-muted">
        {children} <strong className="break-all text-text">{email}</strong>
      </p>
      <p className="text-sm text-muted">Rien reçu après quelques minutes ? Regardez dans les courriers indésirables.</p>
    </div>
  );
}

export function SignUpForm({ invitation, captcha }: { invitation?: string | undefined; captcha: string }) {
  const [state, action] = useActionState(signUp, START);
  const [ready, setReady] = useState(!captcha);
  if (state.ok) return <CheckInbox email={state.message ?? ""}>Ouvrez le lien de confirmation envoyé à</CheckInbox>;
  return (
    <form action={action} className="space-y-4">
      {invitation && <input type="hidden" name="invitation" value={invitation} />}
      <Email error={state.fields?.email} />
      <Password isNew error={state.fields?.password} />
      {state.message && <Notice>{state.message}</Notice>}
      {/* Nouvel onglet : la saisie en cours n'est pas perdue. */}
      <p className="text-sm leading-relaxed text-muted">
        En créant un compte, vous confirmez avoir au moins 18 ans et vous acceptez les{" "}
        <Link href="/conditions" target="_blank" className="text-accent underline underline-offset-4">
          conditions d&apos;utilisation
        </Link>{" "}
        et les{" "}
        <Link href="/regles" target="_blank" className="text-accent underline underline-offset-4">
          règles de la communauté
        </Link>
        . Vos données sont décrites dans la page{" "}
        <Link href="/confidentialite" target="_blank" className="text-accent underline underline-offset-4">
          Confidentialité
        </Link>
        .
      </p>
      <Captcha siteKey={captcha} attempt={state} onReady={setReady} />
      <SubmitButton className="w-full" disabled={!ready}>
        {ready ? "Créer mon compte" : WAITING}
      </SubmitButton>
    </form>
  );
}

export function ForgotForm({ captcha }: { captcha: string }) {
  const [state, action] = useActionState(requestPasswordReset, START);
  const [ready, setReady] = useState(!captcha);
  if (state.ok) return <CheckInbox email={state.message ?? ""}>Si un compte existe, un lien a été envoyé à</CheckInbox>;
  return (
    <form action={action} className="space-y-4">
      <Email error={state.fields?.email} />
      {state.message && <Notice>{state.message}</Notice>}
      <Captcha siteKey={captcha} attempt={state} onReady={setReady} />
      <SubmitButton className="w-full" disabled={!ready}>
        {ready ? "Recevoir le lien" : WAITING}
      </SubmitButton>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action] = useActionState(updatePassword, START);
  return (
    <form action={action} className="space-y-4">
      <Password label="Nouveau mot de passe" isNew error={state.fields?.password} />
      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton className="w-full">Enregistrer</SubmitButton>
    </form>
  );
}

type Options = { code: string; label: string }[];

export function OnboardingForm({ countries, languages }: { countries: Options; languages: Options }) {
  // Les saisies sont mémorisées pour ne pas les perdre si le nom est déjà pris.
  const [values, setValues] = useState<Record<string, string>>({ language: "fr" });
  const [localAds, setLocalAds] = useState(false);
  const [state, action] = useActionState(completeProfile, START);
  const bind = (name: string) => ({
    name,
    value: values[name] ?? "",
    error: state.fields?.[name],
    required: true,
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  return (
    // React vide le formulaire après l'envoi, ce qui décocherait la case en cas d'erreur.
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <Field label="Votre nom" autoComplete="name" maxLength={60} {...bind("display_name")} />
      <Field
        label="Nom d'utilisateur"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
        hint="Unique sur VELORA. Lettres sans accent, chiffres, point ou tiret bas."
        {...bind("username")}
      />
      <Field label="Date de naissance" type="date" autoComplete="bday" hint="18 ans minimum. Jamais affichée aux autres membres." {...bind("birth_date")} />
      <Select label="Pays" placeholder="Choisir…" options={countries} {...bind("country")} />
      <Select label="Langue principale" options={languages} {...bind("language")} />
      <label className="flex items-start gap-3 text-sm leading-relaxed text-muted">
        <input
          type="checkbox"
          name="ads_by_country"
          checked={localAds}
          onChange={(e) => setLocalAds(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[var(--gold)]"
        />
        <span>Facultatif : j&apos;accepte que mon pays serve à choisir les publicités que je vois. Je peux changer d&apos;avis dans Paramètres.</span>
      </label>
      {state.message && <Notice>{state.message}</Notice>}
      <SubmitButton className="w-full">Entrer dans VELORA</SubmitButton>
    </form>
  );
}
