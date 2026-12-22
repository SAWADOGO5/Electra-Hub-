import { PostSkeleton } from "@/components/ui/states";

export default function Loading() {
  return (
    <div className="space-y-4 pt-14" role="status" aria-label="Chargement du fil">
      <PostSkeleton />
      <PostSkeleton />
      <PostSkeleton />
    </div>
  );
}
