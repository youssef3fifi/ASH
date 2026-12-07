import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, displayName] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

if (
  !email ||
  email.length > 254 ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
  !displayName?.trim() ||
  displayName.trim().length > 120
) {
  console.error(
    'Usage: node --env-file=.env.local scripts/bootstrap-admin.mjs email "Display name"',
  );
  process.exit(1);
}
if (
  url !== "https://otjiidenyfwehxpeaycr.supabase.co" ||
  !key ||
  !/^sb_secret_[\w-]+$/.test(key)
) {
  console.error(
    "Set the development project URL and its server-only SUPABASE_SECRET_KEY in .env.local.",
  );
  process.exit(1);
}
if (!process.stdout.isTTY) {
  console.error(
    "Run bootstrap in a private terminal to receive the initial password.",
  );
  process.exit(1);
}

const password = randomBytes(24).toString("base64url");
const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: {
    ash_employee: { role: "admin", display_name: displayName.trim() },
  },
});

if (error) {
  console.error(
    `Administrator creation failed (${error.code ?? "unknown"}). Check the email, project and whether an administrator already exists.`,
  );
  process.exit(1);
}
console.log(
  `Administrator created for ${email}. Initial password: ${password}`,
);
