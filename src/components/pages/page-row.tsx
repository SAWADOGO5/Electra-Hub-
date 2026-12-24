import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/profile/avatar";
import { formatCount } from "@/lib/locale";
import { PAGE_CATEGORIES, pagePerson } from "@/lib/pages";
import type { MemberPage } from "@/lib/types";

export function PageRow({ page, children }: { page: MemberPage; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Link href={`/pages/${page.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar person={pagePerson(page)} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{page.name}</span>
          <span className="block truncate text-sm text-muted">
            {PAGE_CATEGORIES[page.category]} · {formatCount(page.followers_count)} abonné{page.followers_count > 1 && "s"}
          </span>
        </span>
      </Link>
      {children}
    </li>
  );
}
