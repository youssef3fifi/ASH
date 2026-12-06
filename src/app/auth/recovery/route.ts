import { isAuthPKCECodeVerifierMissingError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const flowId = request.nextUrl.searchParams.get("sb_flow_id");
  const response = (path: string) =>
    NextResponse.redirect(new URL(path, request.nextUrl), {
      headers: { "Cache-Control": "no-store" },
    });
  if (!code || code.length > 256) return response("/recover?status=expired");

  const supabase = await createSupabaseServerClient({ writableCookies: true });
  const { error } = await supabase.auth.exchangeCodeForSession(
    code,
    flowId === null ? undefined : { flowId },
  );
  if (isAuthPKCECodeVerifierMissingError(error)) {
    return response("/recover?status=browser");
  }
  return response(error ? "/recover?status=expired" : "/update-password");
}
