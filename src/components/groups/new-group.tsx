"use client";

import { useState, useTransition } from "react";
import { createGroup } from "@/actions/groups";
import { PeoplePicker } from "@/components/groups/people-picker";
import { Button } from "@/components/ui/button";
import { Field, Notice } from "@/components/ui/field";
import type { ActionState, Person } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

export function NewGroup({ people }: { people: Person[] }) {
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [state, setState] = useState<ActionState>({ ok: true });
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await createGroup({ name, people: chosen });
          // Rien n'est renvoyé quand le groupe est créé : la page change.
          if (result) setState(result);
        });
      }}
    >
      <Field label="Nom du groupe" name="name" required maxLength={LIMITS.name} placeholder="Famille, Quartier, Équipe…" value={name} onChange={(e) => setName(e.target.value)} error={state.fields?.name} />
      <PeoplePicker people={people} chosen={chosen} onChange={setChosen} />
      {state.message && <Notice>{state.message}</Notice>}
      <Button type="submit" pending={pending}>
        Créer le groupe
      </Button>
    </form>
  );
}
