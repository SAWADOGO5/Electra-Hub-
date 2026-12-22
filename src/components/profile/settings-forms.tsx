"use client";

import { useActionState, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { deleteAccount, setAdsByCountry, setMessageRequests, setPrivacy, setProfileImage, setTheme, updateProfile } from "@/actions/profile";
import { Button, SubmitButton } from "@/components/ui/button";
import { Field, Notice, Select, TextArea } from "@/components/ui/field";
import { playSound, setSounds, soundsOn, watchSounds } from "@/lib/sounds";
import type { ActionState, Profile } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { LIMITS } from "@/lib/validation";

type Options = { code: string; label: string }[];
const START: ActionState = { ok: false };

export function ProfileForm({ me, countries, languages }: { me: Profile; countries: Options; languages: Options }) {
  const [values, setValues] = useState({
    display_name: me.display_name,
    username: me.username,
    bio: me.bio,
    country: me.country ?? "",
    language: me.language,
  });
  const [state, action] = useActionState(updateProfile, START);
  const bind = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: state.fields?.[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  return (
    <form action={action} className="space-y-4">
      <Field label="Nom" required maxLength={LIMITS.name} {...bind("display_name")} />
      <Field label="Nom d'utilisateur" required maxLength={30} autoCapitalize="none" spellCheck={false} {...bind("username")} />
      {me.is_verified && (values.display_name.trim() !== me.display_name || values.username !== me.username) && (
        <Notice>Votre badge certifie votre nom actuel. Si vous enregistrez ce changement, vous perdrez le badge.</Notice>
      )}
      <TextArea label="Biographie" rows={3} maxLength={LIMITS.bio} {...bind("bio")} />
      <Select label="Pays" options={countries} {...bind("country")} />
      <Select label="Langue principale" options={languages} {...bind("language")} />
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <SubmitButton>Enregistrer</SubmitButton>
    </form>
  );
}

export function ImagePicker({ me, kind, label }: { me: string; kind: "avatar" | "cover"; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>(START);
  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          start(async () => {
            try {
              const { path } = await uploadImage("profile-images", me, file, kind === "avatar" ? 400 : 1200);
              setState(await setProfileImage(kind, path));
            } catch (cause) {
              console.error("Envoi impossible", cause);
              setState({ ok: false, message: "La photo n'a pas pu être envoyée. Essayez-en une autre." });
            }
          });
        }}
      />
      <Button variant="line" pending={pending} onClick={() => input.current?.click()}>
        {label}
      </Button>
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void; disabled: boolean }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="relative h-7 w-12 shrink-0 appearance-none rounded-full border border-line bg-raised transition-colors before:absolute before:left-1 before:top-1 before:size-[1.125rem] before:rounded-full before:bg-muted before:transition-transform checked:border-accent checked:before:translate-x-5 checked:before:bg-accent"
      />
    </label>
  );
}

export function Preferences({ isPrivate, adsByCountry, messageRequests, theme }: { isPrivate: boolean; adsByCountry: boolean; messageRequests: boolean; theme: "nuit" | "ivoire" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const sounds = useSyncExternalStore(watchSounds, soundsOn, () => true);
  return (
    <div className="space-y-5">
      <Toggle
        label="Compte privé"
        hint="Vous approuvez chaque abonné. Vos publications ne sont visibles que par eux."
        checked={isPrivate}
        disabled={pending}
        onChange={(on) =>
          start(async () => {
            const result = await setPrivacy(on).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
            setError(result.ok ? "" : (result.message ?? ""));
          })
        }
      />
      <Toggle
        label="Demandes de message"
        hint="Les personnes que vous ne suivez pas peuvent vous envoyer un premier texte. Avant 18 ans, seules celles que vous suivez peuvent vous écrire."
        checked={messageRequests}
        disabled={pending}
        onChange={(on) =>
          start(async () => {
            const result = await setMessageRequests(on).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
            setError(result.ok ? "" : (result.message ?? ""));
          })
        }
      />
      <Toggle
        label="Publicités de mon pays"
        hint="Votre pays peut servir à choisir les publicités que vous voyez. L'annonceur ne sait pas qui vous êtes."
        checked={adsByCountry}
        disabled={pending}
        onChange={(on) =>
          start(async () => {
            const result = await setAdsByCountry(on).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
            setError(result.ok ? "" : (result.message ?? ""));
          })
        }
      />
      <Toggle
        label="Lecture ivoire"
        hint="Texte noir sur fond ivoire, plus lisible au soleil."
        checked={theme === "ivoire"}
        disabled={pending}
        onChange={(on) => start(() => setTheme(on ? "ivoire" : "nuit"))}
      />
      <Toggle
        label="Sons"
        hint="Un petit son confirme vos publications, réactions et commentaires, et signale une notification. Réglage de cet appareil."
        checked={sounds}
        disabled={false}
        onChange={(on) => {
          setSounds(on);
          if (on) void playSound("notification");
        }}
      />
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function DeleteAccountForm() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(deleteAccount, START);
  if (!open) {
    return (
      <Button variant="danger" onClick={() => setOpen(true)}>
        Supprimer mon compte
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <p>
        Votre profil, vos publications, vos photos et vos commentaires seront effacés <strong>définitivement</strong>. Personne ne pourra les
        récupérer.
      </p>
      <Field
        label="Votre mot de passe, pour confirmer"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={state.fields?.password}
      />
      {state.message && <Notice>{state.message}</Notice>}
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="danger">Supprimer définitivement</SubmitButton>
        <Button variant="quiet" onClick={() => setOpen(false)}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
