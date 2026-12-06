"use server";

import { redirect } from "next/navigation";
import { employeeSession, requireEmployee } from "@/lib/employee-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signIn(form: FormData) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
    redirect("/login?status=unavailable");
  const email = form.get("email");
  const password = form.get("password");
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim()) ||
    typeof password !== "string" ||
    !password ||
    password.length > 256
  )
    redirect("/login?status=invalid");

  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) redirect("/login?status=invalid");

  const { employee } = await employeeSession(true);
  if (!employee) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?status=invalid");
  }
  redirect("/workspace");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) redirect("/login?status=signout");
  redirect("/login");
}

export async function requestRecovery(form: FormData) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
    redirect("/recover?status=unavailable");
  const email = form.get("email");
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim())
  ) {
    redirect("/recover?status=invalid");
  }
  const appUrl = process.env.ASH_APP_URL;
  if (!appUrl || !URL.canParse(appUrl)) redirect("/recover?status=unavailable");
  const callback = new URL("/auth/recovery", appUrl);
  if (
    callback.protocol !== "https:" &&
    !(
      callback.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(callback.hostname)
    )
  ) {
    redirect("/recover?status=unavailable");
  }

  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: callback.href,
  });
  if (error?.status === 429) redirect("/recover?status=rate-limited");
  if (error) redirect("/recover?status=unavailable");
  redirect("/recover?status=sent");
}

export async function updatePassword(form: FormData) {
  const { supabase } = await requireEmployee(true);
  const password = form.get("password");
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  ) {
    redirect("/update-password?status=invalid");
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/update-password?status=invalid");
  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) redirect("/login?status=signout");
  redirect("/login?status=updated");
}
