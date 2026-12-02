import type { ReactNode } from "react";

export function WorkspaceShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <header className="border-b border-primary/15 bg-card">
        <div className="mx-auto flex max-w-5xl items-center px-5 py-5 sm:px-8">
          <bdi className="text-xl font-bold tracking-wide text-primary">
            ASH
          </bdi>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
        <h1 className="mb-6 text-2xl font-bold sm:text-3xl">{title}</h1>
        {children}
      </main>
    </>
  );
}
