import { LoaderCircle } from "lucide-react";

/**
 * The light loading screen that Next.js shows (through `loading.tsx`) while a
 * signed-in page loads, on first open and when moving between pages. The menu
 * bar stays in place. It fades in after a short pause, so a page that loads
 * quickly never flashes it, and it goes away as soon as the page is ready.
 */
export function PageLoading() {
  return (
    <div
      role="status"
      className="page-loading flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted-foreground"
    >
      <LoaderCircle
        aria-hidden
        className="size-8 text-primary motion-safe:animate-spin"
      />
      <span className="text-sm">جاري التحميل…</span>
    </div>
  );
}
