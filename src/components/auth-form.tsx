import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";

export const submitClass =
  "rounded-md bg-primary px-4 py-2 font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function AuthForm({
  action,
  title,
  submit,
  message,
  children,
  footer,
}: {
  action: (form: FormData) => Promise<void>;
  title: string;
  submit: string;
  message?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <WorkspaceShell title={title}>
      <form
        action={action}
        className="flex max-w-md flex-col gap-4 rounded-lg border border-input bg-card p-5"
      >
        {message && <p role="status">{message}</p>}
        {children}
        <button className={submitClass}>{submit}</button>
        {footer}
      </form>
    </WorkspaceShell>
  );
}
