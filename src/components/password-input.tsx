"use client";

import { Eye, EyeOff, Sparkles } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

function generatePassword(length = 16) {
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join(
    "",
  );
}

/** Use inside a Field that has an `id`; the field's icon sits on the right, the toggle on the left. */
export function PasswordInput({
  allowGenerate = false,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { allowGenerate?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Input
        ref={input}
        {...props}
        type={visible ? "text" : "password"}
        className={cn("pl-12", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        aria-pressed={visible}
        className="absolute top-0 left-0 flex h-12 w-12 items-center justify-center rounded-l-lg text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
      >
        {visible ? (
          <EyeOff aria-hidden className="size-5" />
        ) : (
          <Eye aria-hidden className="size-5" />
        )}
      </button>
      {allowGenerate && (
        <button
          type="button"
          onClick={() => {
            if (!input.current) return;
            input.current.value = generatePassword();
            setVisible(true);
            input.current.focus();
          }}
          className="mt-2 inline-flex w-fit items-center gap-1.5 text-sm font-bold text-info hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Sparkles aria-hidden className="size-4" />
          توليد كلمة مرور قوية
        </button>
      )}
    </>
  );
}
