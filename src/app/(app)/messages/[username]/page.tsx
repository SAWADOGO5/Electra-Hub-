import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Thread } from "@/components/messages/thread";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { getConversationWith, getMessages } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { Person } from "@/lib/types";
import { MESSAGES_PAGE } from "@/lib/validation";

type Props = { params: Promise<{ username: string }> };

export const metadata = { title: "Conversation" };

export default async function ConversationPage({ params }: Props) {
  const username = decodeURIComponent((await params).username).toLowerCase();
  const me = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id,username,display_name,avatar_path,is_verified").eq("username", username).maybeSingle();
  if (error) throw new Error("Conversation indisponible");
  if (!data || data.id === me.id) notFound();
  const person = data as Person;
  const state = await getConversationWith(person.id);
  const messages = state.id ? await getMessages(state.id) : [];
  return (
    // La hauteur remplit l'écran : la zone d'écriture reste en bas, même avec peu de messages.
    <div className="flex min-h-[calc(100dvh-10rem)] flex-col lg:min-h-[calc(100dvh-5rem)]">
      <div className="sticky top-0 z-10 -mx-3 flex items-center gap-1 border-b border-[#2f2a23] bg-night px-3 py-2 sm:-mx-4 sm:px-4">
        <Link href="/messages" aria-label="Retour aux messages" className="grid size-11 shrink-0 place-items-center rounded-full text-gold">
          <ArrowLeft className="size-6" aria-hidden />
        </Link>
        <Link href={`/u/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3 text-ivory">
          <Avatar person={person} />
          <h1 className="min-w-0">
            <PersonName person={person} />
            <span className="block truncate text-sm text-[#a89f8f]">@{person.username}</span>
          </h1>
        </Link>
      </div>
      <Thread key={person.id} me={me.id} chat={{ kind: "person", person, state }} first={messages} hasOlder={messages.length === MESSAGES_PAGE} />
    </div>
  );
}
