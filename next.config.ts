import type { NextConfig } from "next";
import { getSupabaseConfig } from "./src/lib/supabase/config";

if (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
) {
  getSupabaseConfig();
}

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  // Opening stock spreadsheets are uploaded through a server action.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
};

export default nextConfig;
