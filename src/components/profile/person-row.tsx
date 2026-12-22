import Link from "next/link";
import type { ReactNode } from "react";
import type { Person } from "@/lib/types";
import { Avatar, PersonName } from "./avatar";

export function PersonRow({ person, children }: { person: Person; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Link href={`/u/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar person={person} />
        <span className="min-w-0">
          <PersonName person={person} />
          <span className="block truncate text-sm text-muted">@{person.username}</span>
        </span>
      </Link>
      {children}
    </li>
  );
}
