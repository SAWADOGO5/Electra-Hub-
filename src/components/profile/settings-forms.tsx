"use client";

import { Camera } from "lucide-react";
import { useActionState, useOptimistic, useRef, useState, useTransition } from "react";
import { changePassword, deleteAccount, disconnectDevice, saveSettings, setPrivacy, setProfileImage, updateProfile } from "@/actions/profile";
import { setPageImage } from "@/actions/pages";
import { Captcha } from "@/components/captcha";
import { AboutFields } from "@/components/profile/about-fields";
import { AudienceFields } from "@/components/posts/audience-fields";
import { Button, SubmitButton } from "@/components/ui/button";
import { Field, Notice, Select, TextArea } from "@/components/ui/field";
import { showToast } from "@/components/ui/toast";
import { Toggle } from "@/components/ui/toggle";
import { TEXT_SIZES } from "@/lib/display";
import { syncPush } from "@/lib/push";
import { playSound, setSounds } from "@/lib/sounds";
import type { ActionState, Profile, Settings } from "@/lib/types";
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
      <AboutFields about={me} errors={state.fields} />
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <SubmitButton>Enregistrer</SubmitButton>
    </form>
  );
}

/** Photo du profil, ou d'une page si « page » est donné. */
export function ImagePicker({ me, page, kind, label, icon = false }: { me: string; page?: string; /** Rond avec un appareil photo, posé sur l'image. */ icon?: boolean; kind: "avatar" | "cover"; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>(START);
  const show = (result: ActionState) => (icon && result.ok ? showToast({ text: result.message ?? "" }) : setState(result));
  return (
    <div className={icon ? "" : "space-y-2"}>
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
              show(page ? await setPageImage(page, kind, path) : await setProfileImage(kind, path));
            } catch (cause) {
              console.error("Envoi impossible", cause);
              setState({ ok: false, message: "La photo n'a pas pu être envoyée. Essayez-en une autre." });
            }
          });
        }}
      />
      {icon ? (
        <button
          type="button"
          title={label}
          disabled={pending}
          onClick={() => input.current?.click()}
          className={`grid size-11 place-items-center rounded-full bg-raised text-text ${pending ? "animate-pulse" : ""}`}
        >
          <Camera className="size-5" aria-hidden />
          <span className="sr-only">{pending ? "Envoi de la photo" : label}</span>
        </button>
      ) : (
        <Button variant="line" pending={pending} onClick={() => input.current?.click()}>
          {label}
        </Button>
      )}
      {icon && !state.ok && state.message && (
        <p role="alert" className="absolute right-0 z-10 mt-1 w-56 rounded-xl border border-danger bg-surface p-3 text-sm text-danger">
          {state.message}
        </p>
      )}
      {!icon && state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
    </div>
  );
}

type BooleanSetting = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

/** Montre le choix tout de suite, puis l'enregistre ; en cas d'échec, l'ancienne valeur revient. */
function useSave<T>(saved: T) {
  const [value, show] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const save = (next: T, action: () => Promise<ActionState>, done?: () => void) =>
    start(async () => {
      show(next);
      const result = await action().catch((): ActionState => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
      setError(result.ok ? "" : (result.message ?? ""));
      if (result.ok) done?.();
    });
  return { value, pending, error, save };
}

export function SettingToggle({ name, label, hint, checked }: { name: BooleanSetting; label: string; hint: string; checked: boolean }) {
  const { value, pending, error, save } = useSave(checked);
  return (
    <div className="space-y-2">
      <Toggle
        label={label}
        hint={hint}
        checked={value}
        disabled={pending}
        onChange={(on) =>
          save(
            on,
            () => saveSettings({ [name]: on }),
            () => {
              if (name !== "sounds") return;
              setSounds(on);
              if (on) void playSound("notification");
            },
          )
        }
      />
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function PrivateToggle({ checked }: { checked: boolean }) {
  const { value, pending, error, save } = useSave(checked);
  return (
    <div className="space-y-2">
      <Toggle
        label="Compte privé"
        hint="Vous approuvez chaque abonné. Vos publications ne sont visibles que par eux. Vos pages restent publiques."
        checked={value}
        disabled={pending}
        onChange={(on) => save(on, () => setPrivacy(on))}
      />
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function ThemeToggle({ theme }: { theme: Settings["theme"] }) {
  const { value, pending, error, save } = useSave(theme === "sombre");
  return (
    <div className="space-y-2">
      <Toggle
        label="Mode sombre"
        hint="Fond noir et touches dorées, plus doux le soir."
        checked={value}
        disabled={pending}
        onChange={(on) => save(on, () => saveSettings({ theme: on ? "sombre" : "clair" }))}
      />
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function TextSize({ value: saved }: { value: Settings["text_size"] }) {
  const { value, pending, error, save } = useSave(saved);
  return (
    <fieldset disabled={pending} className="space-y-2">
      <legend className="font-semibold">Taille du texte</legend>
      <div className="flex flex-wrap gap-2 pt-1">
        {TEXT_SIZES.map((size) => (
          <button
            key={size.value}
            type="button"
            aria-pressed={size.value === value}
            onClick={() => save(size.value, () => saveSettings({ text_size: size.value }))}
            className={`min-h-11 rounded-full border px-5 ${size.value === value ? "border-accent font-semibold text-accent" : "border-line"}`}
          >
            {size.label}
          </button>
        ))}
      </div>
      {error && <Notice>{error}</Notice>}
    </fieldset>
  );
}

export function PostDefaults({ visibility, comments }: { visibility: Settings["post_visibility"]; comments: Settings["post_comments"] }) {
  const { value: shown, pending, error, save } = useSave({ visibility, comments });
  return (
    <div className="space-y-2">
      <AudienceFields
        visibility={shown.visibility}
        onVisibility={(value) => save({ ...shown, visibility: value }, () => saveSettings({ post_visibility: value }))}
        comments={shown.comments}
        onComments={(value) => save({ ...shown, comments: value }, () => saveSettings({ post_comments: value }))}
        disabled={pending}
      />
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

export function DisconnectButton({ id, label }: { id: string | null; label: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>(START);
  return (
    <div className="space-y-2">
      <Button
        variant={id ? "line" : "danger"}
        pending={pending}
        onClick={() => start(async () => setState(await disconnectDevice(id).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }))))}
      >
        {label}
      </Button>
      {state.message && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
    </div>
  );
}

export function PasswordForm({ me, captcha }: { me: string; captcha: string }) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(!captcha);
  const [state, action] = useActionState(async (previous: ActionState, form: FormData) => {
    const result = await changePassword(previous, form);
    // Cet appareil a une nouvelle session : ses notifications y sont rattachées de nouveau.
    if (result.ok) void syncPush(me).catch(() => {});
    return result;
  }, START);
  if (state.ok) return <Notice tone="success">{state.message}</Notice>;
  if (!open) {
    return (
      <Button variant="line" onClick={() => setOpen(true)}>
        Changer mon mot de passe
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Field label="Mot de passe actuel" name="password" type="password" autoComplete="current-password" required error={state.fields?.password} />
      <Field
        label="Nouveau mot de passe"
        name="new_password"
        type="password"
        autoComplete="new-password"
        required
        minLength={LIMITS.password}
        hint={`Au moins ${LIMITS.password} caractères.`}
        error={state.fields?.new_password}
      />
      {state.message && <Notice>{state.message}</Notice>}
      <Captcha siteKey={captcha} attempt={state} onReady={setReady} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton disabled={!ready}>Changer le mot de passe</SubmitButton>
        <Button
          variant="quiet"
          onClick={() => {
            setOpen(false);
            setReady(!captcha);
          }}
        >
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function DeleteAccountForm({ captcha }: { captcha: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(deleteAccount, START);
  const [ready, setReady] = useState(!captcha);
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
      <Captcha siteKey={captcha} attempt={state} onReady={setReady} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="danger" disabled={!ready}>
          Supprimer définitivement
        </SubmitButton>
        <Button
          variant="quiet"
          onClick={() => {
            setOpen(false);
            setReady(!captcha);
          }}
        >
          Annuler
        </Button>
      </div>
    </form>
  );
}
