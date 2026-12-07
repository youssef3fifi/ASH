import {
  ClipboardList,
  PackageSearch,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { BrandMark } from "@/components/brand-mark";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage, type StatusTone } from "@/components/ui/status-message";

export const submitClass = buttonClass("primary");

const highlights = [
  { icon: PackageSearch, text: "مخزون قطع الغيار في مكان واحد" },
  { icon: Wrench, text: "متابعة طلبات الصيانة في الورشة وعند العميل" },
  { icon: ClipboardList, text: "ورديات وفواتير الكاشير بوضوح" },
  { icon: ShieldCheck, text: "كل موظف بصلاحياته بس" },
];

export function AuthForm({
  action,
  title,
  description,
  icon: Icon,
  submit,
  message,
  children,
  footer,
}: {
  action: (form: FormData) => Promise<void>;
  title: string;
  description?: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  submit: string;
  message?: { text: string; tone: StatusTone };
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="brand-gradient relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <BrandMark inverted />
        <div className="max-w-md">
          <p className="text-3xl leading-snug font-extrabold">
            شغل المحل والورشة كله في نظام واحد
          </p>
          <ul className="mt-8 grid gap-4">
            {highlights.map(({ icon: ItemIcon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="inline-flex size-10 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20"
                >
                  <ItemIcon className="size-5" />
                </span>
                <span className="text-white/90">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/60">للموظفين فقط</p>
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -start-24 size-72 rounded-full bg-accent/25 blur-3xl"
        />
      </aside>
      <main className="dot-pattern flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="rise-in w-full max-w-md">
          <BrandMark className="mb-8 lg:hidden" />
          <form
            action={action}
            className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-xl shadow-primary/5 sm:p-8"
          >
            <div className="flex items-start gap-4">
              <span
                aria-hidden
                className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary"
              >
                <Icon className="size-6" />
              </span>
              <div>
                <h1 className="text-2xl font-extrabold">{title}</h1>
                {description && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {description}
                  </p>
                )}
              </div>
            </div>
            {message && (
              <StatusMessage tone={message.tone}>{message.text}</StatusMessage>
            )}
            {children}
            <SubmitButton className="min-h-12 w-full">{submit}</SubmitButton>
            {footer && (
              <div className="border-t border-border pt-4 text-center text-sm">
                {footer}
              </div>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}

/**
 * Pair with an Input that has `pr-10` when an icon is given (the app is RTL, inputs may be LTR).
 * Pass `id` (and the same id on the control) when the field holds more than one control.
 */
export function Field({
  id,
  label,
  icon: Icon,
  hint,
  children,
}: {
  id?: string;
  label: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  hint?: string;
  children: ReactNode;
}) {
  const control = (
    <span className="relative block">
      {Icon && (
        <Icon
          aria-hidden
          className="pointer-events-none absolute top-6 right-3 z-10 size-5 -translate-y-1/2 text-muted-foreground"
        />
      )}
      {children}
    </span>
  );
  return (
    <div className="grid gap-1.5">
      {id ? (
        <>
          <label htmlFor={id} className="text-sm font-bold">
            {label}
          </label>
          {control}
        </>
      ) : (
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">{label}</span>
          {control}
        </label>
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
