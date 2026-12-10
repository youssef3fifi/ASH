"use client";

import {
  BarChart3,
  Banknote,
  Bell,
  ClipboardList,
  Contact,
  House,
  KeyRound,
  LogOut,
  Menu,
  ReceiptText,
  ScanBarcode,
  ShieldCheck,
  ShoppingCart,
  UsersRound,
  Warehouse,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType, type SVGProps } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { signOut } from "@/modules/auth/actions";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

/** Which sections the signed-in employee may open. Decided on the server. */
export type NavAccess = {
  pos: boolean;
  sales: boolean;
  maintenance: boolean;
  tasks: boolean;
  customers: boolean;
  purchasing: boolean;
  funds: boolean;
  employees: boolean;
  reports: boolean;
};

function sections(access: NavAccess): NavItem[] {
  return [
    { href: "/workspace", label: "الرئيسية", icon: House },
    ...(access.pos
      ? [{ href: "/workspace/pos", label: "البيع", icon: ScanBarcode }]
      : []),
    ...(access.tasks
      ? [{ href: "/workspace/tasks", label: "مهامي", icon: ClipboardList }]
      : []),
    ...(access.sales
      ? [{ href: "/workspace/sales", label: "الفواتير", icon: ReceiptText }]
      : []),
    ...(access.maintenance
      ? [{ href: "/workspace/maintenance", label: "الصيانة", icon: Wrench }]
      : []),
    ...(access.customers
      ? [{ href: "/workspace/customers", label: "العملاء", icon: Contact }]
      : []),
    { href: "/workspace/inventory", label: "المخزون", icon: Warehouse },
    ...(access.purchasing
      ? [
          {
            href: "/workspace/purchasing",
            label: "المشتريات",
            icon: ShoppingCart,
          },
        ]
      : []),
    ...(access.funds
      ? [{ href: "/workspace/funds", label: "الخزنة", icon: Banknote }]
      : []),
    ...(access.reports
      ? [{ href: "/workspace/reports", label: "التقارير", icon: BarChart3 }]
      : []),
    ...(access.employees
      ? [{ href: "/workspace/employees", label: "الموظفين", icon: UsersRound }]
      : []),
  ];
}

const unreadFormat = new Intl.NumberFormat("ar-EG");

/** The bell with the unread count, on every signed-in page. */
function NotificationBell({ unread }: { unread: number }) {
  const label =
    unread > 0 ? `التنبيهات، ${unreadFormat.format(unread)} جديد` : "التنبيهات";
  return (
    <Link
      href="/workspace/notifications"
      aria-label={label}
      title={label}
      className="relative inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary-soft hover:text-primary"
    >
      <Bell aria-hidden className="size-6" />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -end-0.5 min-w-5 rounded-full bg-destructive px-1 text-center text-xs leading-5 font-bold text-white"
        >
          {unread > 99 ? "+٩٩" : unreadFormat.format(unread)}
        </span>
      )}
    </Link>
  );
}

function accountLinks(access: NavAccess): NavItem[] {
  return [
    { href: "/update-password", label: "تغيير كلمة المرور", icon: KeyRound },
    ...(access.employees
      ? [
          {
            href: "/workspace/recovery-codes",
            label: "أكواد الاسترجاع",
            icon: ShieldCheck,
          },
        ]
      : []),
  ];
}

/** The longest section path that starts the current path wins. */
function activeHref(items: NavItem[], pathname: string) {
  return items
    .filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/**
 * The menu bar on every signed-in page: the logo (home), the sections the
 * employee may use, and their account. On a phone the sections move into a
 * side drawer.
 */
export function AppNav({
  name,
  role,
  access,
  unread,
}: {
  name: string;
  role: string;
  access: NavAccess;
  /** Unread notifications for the bell. */
  unread: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = sections(access);
  const account = accountLinks(access);
  const active = activeHref(items, pathname);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex items-center gap-2 md:gap-6">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="فتح القائمة"
              aria-expanded={open}
              className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary-soft hover:text-primary md:hidden"
            >
              <Menu aria-hidden className="size-6" />
            </button>
            <Link
              href="/workspace"
              aria-label="الرئيسية"
              className="rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
            >
              <BrandMark />
            </Link>
            <nav
              aria-label="الأقسام"
              className="hidden items-center gap-1 md:flex"
            >
              {items.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={href === active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-2 rounded-lg px-3 font-bold transition-colors",
                    href === active
                      ? "bg-primary-soft text-primary"
                      : "text-muted-foreground hover:bg-surface hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4" />
                  {label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell unread={unread} />
            <details className="group relative hidden md:block">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-2 hover:bg-surface [&::-webkit-details-marker]:hidden">
                <Avatar name={name} className="size-9 text-sm" />
                <span className="text-start leading-tight">
                  <span className="block text-sm font-bold">{name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {role}
                  </span>
                </span>
              </summary>
              <div className="absolute end-0 top-full z-40 mt-2 grid w-56 gap-1 rounded-xl border border-border bg-card p-2 shadow-lg">
                {account.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-bold hover:bg-surface"
                  >
                    <Icon aria-hidden className="size-4 text-primary" />
                    {label}
                  </Link>
                ))}
                <form action={signOut}>
                  <button className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-sm font-bold text-destructive hover:bg-destructive-soft">
                    <LogOut aria-hidden className="size-4" />
                    تسجيل الخروج
                  </button>
                </form>
              </div>
            </details>
            <Avatar name={name} className="size-9 text-sm md:hidden" />
          </div>
        </div>
      </header>

      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-40 bg-black/40 transition-opacity md:hidden print:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        role="dialog"
        aria-modal={open}
        aria-label="القائمة"
        inert={!open}
        className={cn(
          "fixed inset-y-0 start-0 z-50 flex w-72 max-w-[85vw] flex-col bg-card shadow-2xl transition-transform md:hidden print:hidden",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <BrandMark />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="إغلاق القائمة"
            className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface"
          >
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <div className="flex items-center gap-3 border-b border-border p-4">
          <Avatar name={name} className="size-10" />
          <div>
            <p className="font-bold">{name}</p>
            <p className="text-sm text-muted-foreground">{role}</p>
          </div>
        </div>
        <nav aria-label="الأقسام" className="grid gap-1 p-3">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              aria-current={href === active ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-bold",
                href === active
                  ? "bg-primary-soft text-primary"
                  : "hover:bg-surface",
              )}
            >
              <Icon aria-hidden className="size-5" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-1 border-t border-border p-3">
          {account.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 font-bold text-muted-foreground hover:bg-surface"
            >
              <Icon aria-hidden className="size-5" />
              {label}
            </Link>
          ))}
          <form action={signOut}>
            <button className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-bold text-destructive hover:bg-destructive-soft">
              <LogOut aria-hidden className="size-5" />
              تسجيل الخروج
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
