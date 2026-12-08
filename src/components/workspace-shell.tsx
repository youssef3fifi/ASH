import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { BrandMark } from "@/components/brand-mark";
import { buttonClass } from "@/components/ui/button";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/**
 * The title area of a page: one plain title, an optional back link and the
 * page's main action. Signed-in pages get the menu bar from the workspace
 * layout; pages outside it (not found, previews) pass `standalone` to get a
 * plain brand header instead.
 */
export function WorkspaceShell({
  title,
  description,
  icon: TitleIcon,
  back,
  actions,
  standalone = false,
  children,
}: {
  title: string;
  description?: ReactNode;
  icon?: Icon;
  back?: { href: string; label: string };
  actions?: ReactNode;
  standalone?: boolean;
  children: ReactNode;
}) {
  const content = (
    <>
      {back && (
        <Link
          href={back.href}
          className={buttonClass(
            "ghost",
            "mb-3 -ms-3 min-h-9 text-sm print:hidden",
          )}
        >
          <ArrowRight aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex min-w-0 items-center gap-3">
          {TitleIcon && (
            <span
              aria-hidden
              className="hidden size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary sm:inline-flex"
            >
              <TitleIcon className="size-6" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
            {description && (
              <div className="mt-1 text-muted-foreground">{description}</div>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="rise-in">{children}</div>
    </>
  );

  if (!standalone) return content;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border bg-card print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-8">
          <Link href="/" aria-label="الرئيسية">
            <BrandMark />
          </Link>
        </div>
      </header>
      <main className="dot-pattern flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {content}
        </div>
      </main>
    </div>
  );
}
