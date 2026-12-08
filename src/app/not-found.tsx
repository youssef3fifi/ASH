import { Home, SearchX } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function NotFound() {
  return (
    <WorkspaceShell title="الصفحة مش موجودة" icon={SearchX} standalone>
      <div className="flex max-w-md flex-col items-start gap-4">
        <p className="text-muted-foreground">
          اتأكد من رابط الصفحة وحاول تاني.
        </p>
        <Link href="/" className={buttonClass("secondary")}>
          <Home aria-hidden />
          الصفحة الرئيسية
        </Link>
      </div>
    </WorkspaceShell>
  );
}
