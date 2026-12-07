import { ArrowRight, LogOut } from "lucide-react";
import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { signOut } from "@/modules/auth/actions";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export function WorkspaceShell({
  title,
  description,
  icon: TitleIcon,
  user,
  back,
  actions,
  children,
}: {
  title: string;
  description?: ReactNode;
  icon?: Icon;
  user?: { name: string; role: string };
  back?: { href: string; label: string };
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="brand-gradient text-white shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <BrandMark inverted />
          {user && (
            <div className="flex items-center gap-3">
              <div className="hidden text-end sm:block">
                <p className="text-sm font-bold">{user.name}</p>
                <p className="text-xs text-white/75">{user.role}</p>
              </div>
              <Avatar name={user.name} className="size-9 text-sm" />
              <form action={signOut}>
                <button
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-sm font-bold ring-1 ring-white/20 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  title="تسجيل الخروج"
                >
                  <LogOut aria-hidden className="size-4" />
                  <span className="hidden sm:inline">تسجيل الخروج</span>
                  <span className="sr-only sm:hidden">تسجيل الخروج</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </header>
      <main className="dot-pattern flex-1">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
          {back && (
            <Link
              href={back.href}
              className={buttonClass("ghost", "mb-4 -ms-3 min-h-9 text-sm")}
            >
              <ArrowRight aria-hidden />
              {back.label}
            </Link>
          )}
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {TitleIcon && (
                <span
                  aria-hidden
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary"
                >
                  <TitleIcon className="size-6" />
                </span>
              )}
              <div>
                <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
                {description && (
                  <p className="mt-1 text-muted-foreground">{description}</p>
                )}
              </div>
            </div>
            {actions}
          </div>
          <div className="rise-in">{children}</div>
        </div>
      </main>
    </div>
  );
}
