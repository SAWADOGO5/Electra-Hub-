"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { addToGroup, leaveGroup, muteGroup, removeFromGroup, setGroupAdmin, setGroupLink, setGroupPhoto, updateGroup } from "@/actions/groups";
import { PeoplePicker } from "@/components/groups/people-picker";
import { ShareInvite } from "@/components/profile/share-invite";
import { Button, SubmitButton } from "@/components/ui/button";
import { Field, Notice, TextArea } from "@/components/ui/field";
import { Toggle } from "@/components/ui/toggle";
import type { ActionState, GroupDetails, Person } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { LIMITS } from "@/lib/validation";

const START: ActionState = { ok: true };
const LOST: ActionState = { ok: false, message: "Connexion interrompue. Réessayez." };

/** Lance une action et garde sa réponse à afficher. */
function useAction() {
  const [state, setState] = useState(START);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionState>) =>
    start(async () => {
      const result = await action();
      if (result) setState(result);
    });
  return { state, pending, run };
}

const Result = ({ state }: { state: ActionState }) => (state.message ? <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice> : null);

export function GroupSettings({ me, group }: { me: string; group: GroupDetails }) {
  const [state, action] = useActionState(updateGroup.bind(null, group.id), START);
  const photo = useAction();
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-5">
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        aria-label="Photo du groupe"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          photo.run(async () => {
            try {
              const { path } = await uploadImage("profile-images", me, file, 400);
              return await setGroupPhoto(group.id, path);
            } catch (cause) {
              console.error("Envoi impossible", cause);
              return { ok: false, message: "La photo n'a pas pu être envoyée. Essayez-en une autre." };
            }
          });
        }}
      />
      <Button variant="line" pending={photo.pending} onClick={() => picker.current?.click()}>
        Changer la photo du groupe
      </Button>
      <Result state={photo.state} />
      <form action={action} className="space-y-5">
        <Field label="Nom du groupe" name="name" required maxLength={LIMITS.name} defaultValue={group.name} error={state.fields?.name} />
        <TextArea label="Description" name="description" rows={3} maxLength={LIMITS.bio} defaultValue={group.description} error={state.fields?.description} />
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" name="admins_only" defaultChecked={group.admins_only} className="mt-0.5 size-5 shrink-0 accent-[var(--color-gold)]" />
          <span>
            Seuls les administrateurs peuvent écrire
            <span className="block text-sm text-muted">Utile pour un groupe d&apos;annonces.</span>
          </span>
        </label>
        <Result state={state} />
        <SubmitButton>Enregistrer</SubmitButton>
      </form>
    </div>
  );
}

export function GroupMute({ id, muted }: { id: string; muted: boolean }) {
  const { state, pending, run } = useAction();
  return (
    <>
      <Toggle
        label="Sourdine"
        hint="Les nouveaux messages de ce groupe ne font plus sonner votre téléphone."
        checked={muted}
        disabled={pending}
        onChange={(on) => run(() => muteGroup(id, on).catch(() => LOST))}
      />
      <Result state={state} />
    </>
  );
}

export function GroupLink({ id, url }: { id: string; url: string | null }) {
  const { state, pending, run } = useAction();
  const set = (on: boolean) => run(() => setGroupLink(id, on).catch(() => LOST));
  return (
    <div className="space-y-4">
      <p className="text-muted">
        {url
          ? "Toute personne de 18 ans ou plus qui reçoit ce lien peut entrer dans le groupe. Envoyez-le seulement à des gens de confiance."
          : "Créez un lien pour faire entrer des personnes qui ne vous suivent pas encore."}
      </p>
      {url ? (
        <>
          <ShareInvite key={url} url={url} label="Lien du groupe" text="Rejoins notre groupe sur VELORA :" />
          <div className="flex flex-wrap gap-2">
            <Button variant="line" pending={pending} onClick={() => window.confirm("L'ancien lien ne marchera plus. Continuer ?") && set(true)}>
              Changer le lien
            </Button>
            <Button variant="danger" pending={pending} onClick={() => set(false)}>
              Désactiver le lien
            </Button>
          </div>
        </>
      ) : (
        <Button pending={pending} onClick={() => set(true)}>
          Créer un lien
        </Button>
      )}
      <Result state={state} />
    </div>
  );
}

export function GroupAdd({ id, people }: { id: string; people: Person[] }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const { state, pending, run } = useAction();
  return (
    <div className="space-y-4">
      <PeoplePicker people={people} chosen={chosen} onChange={setChosen} />
      <Result state={state} />
      {people.length > 0 && (
        <Button
          pending={pending}
          disabled={!chosen.length}
          onClick={() =>
            run(async () => {
              const result = await addToGroup(id, chosen).catch(() => LOST);
              if (result.ok) setChosen([]);
              return result;
            })
          }
        >
          Ajouter au groupe
        </Button>
      )}
    </div>
  );
}

export function MemberControls({ id, person, admin }: { id: string; person: Person; admin: boolean }) {
  const { state, pending, run } = useAction();
  return (
    <div className="flex w-full flex-wrap gap-2 pl-14">
      <Button variant="line" pending={pending} onClick={() => run(() => setGroupAdmin(id, person.id, !admin).catch(() => LOST))}>
        {admin ? "Retirer le rôle" : "Nommer administrateur"}
      </Button>
      <Button
        variant="danger"
        pending={pending}
        onClick={() => window.confirm(`Retirer ${person.display_name} du groupe ?`) && run(() => removeFromGroup(id, person.id).catch(() => LOST))}
      >
        Retirer
      </Button>
      <Result state={state} />
    </div>
  );
}

export function LeaveGroup({ id }: { id: string }) {
  const { state, pending, run } = useAction();
  return (
    <div className="space-y-3">
      <Button variant="danger" pending={pending} onClick={() => window.confirm("Quitter ce groupe ? Vous ne verrez plus ses messages.") && run(() => leaveGroup(id))}>
        Quitter le groupe
      </Button>
      <Result state={state} />
    </div>
  );
}
