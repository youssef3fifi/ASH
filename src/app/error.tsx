"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
      <span
        aria-hidden
        className="flex size-14 items-center justify-center rounded-2xl bg-destructive-soft text-destructive"
      >
        <TriangleAlert className="size-7" />
      </span>
      <h1 className="text-2xl font-extrabold">حصلت مشكلة</h1>
      <p className="text-muted-foreground">
        مقدرناش نفتح الصفحة دلوقتي. حاول تاني، ولو المشكلة فضلت تواصل مع المدير.
      </p>
      <div className="flex gap-2">
        <button className={buttonClass("primary")} onClick={reset}>
          <RotateCcw aria-hidden />
          حاول تاني
        </button>
        <Link className={buttonClass("secondary")} href="/workspace">
          مساحة العمل
        </Link>
      </div>
    </main>
  );
}
