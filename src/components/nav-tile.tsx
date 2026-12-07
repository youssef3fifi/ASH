import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ComponentType, SVGProps } from "react";

export function NavTile({
  href,
  title,
  text,
  icon: Icon,
  tone = "bg-primary-soft text-primary",
}: {
  href: string;
  title: string;
  text?: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex h-full items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span
        aria-hidden
        className={`inline-flex size-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}
      >
        <Icon className="size-6" />
      </span>
      <span className="flex-1">
        <span className="block font-bold">{title}</span>
        {text && (
          <span className="mt-1 block text-sm text-muted-foreground">
            {text}
          </span>
        )}
      </span>
      <ChevronLeft
        aria-hidden
        className="mt-1 size-5 text-muted-foreground transition group-hover:-translate-x-1 group-hover:text-primary"
      />
    </Link>
  );
}
