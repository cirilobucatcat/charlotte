import { cn } from "@/lib/cn";

/** A still, quiet pill standing in for a line of text. Give it its size; it is decorative. */
export function PlaceholderBar({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("block max-w-full rounded-full bg-line", className)} />;
}

/** A page that is still loading: bars where its eyebrow, headline and lead will be. */
export function PageLoading() {
  return (
    <div role="status" className="flex flex-col gap-5">
      <span className="sr-only">Loading</span>
      <PlaceholderBar className="h-3 w-56" />
      <PlaceholderBar className="h-12 w-[420px] md:h-[72px]" />
      <PlaceholderBar className="h-5 w-[520px]" />
    </div>
  );
}
