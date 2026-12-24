"use client";

import { useState, useTransition } from "react";
import { relate } from "@/actions/social";
import { Button } from "@/components/ui/button";

type Props = {
  action: Parameters<typeof relate>[0];
  personId: string;
  label: string;
  variant?: "gold" | "line" | "soft" | "quiet" | "danger";
  confirm?: string;
};

export function RelationButton({ action, personId, label, variant = "line", confirm }: Props) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        variant={variant}
        pending={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const result = await relate(action, personId).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
            setError(result.ok ? "" : (result.message ?? ""));
          });
        }}
      >
        {label}
      </Button>
      {error && (
        <span role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
