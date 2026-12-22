"use client";

import { useState, useTransition } from "react";
import { joinGroup } from "@/actions/groups";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";

export function JoinGroup({ code }: { code: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <Button
        pending={pending}
        onClick={() =>
          start(async () => {
            const result = await joinGroup(code);
            if (result && !result.ok) setError(result.message ?? "");
          })
        }
      >
        Rejoindre le groupe
      </Button>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
