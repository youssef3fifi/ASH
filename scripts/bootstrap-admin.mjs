import { createHash, randomBytes, randomInt } from "node:crypto";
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
    'Usage: node --env-file=.env.local scripts/bootstrap-admin.mjs email "Display name"\n' +
      "For production, point --env-file at a private file holding the production URL and secret key.",
  );
  process.exit(1);
}
const projects = [
  "https://otjiidenyfwehxpeaycr.supabase.co", // development
  "https://tmcnjamaijrlolmokirq.supabase.co", // production
];
if (!projects.includes(url) || !key || !/^sb_secret_[\w-]+$/.test(key)) {
  console.error(
    "Set an ASH project URL and its server-only SUPABASE_SECRET_KEY in the env file.",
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
const { data, error } = await supabase.auth.admin.createUser({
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

// Same format and hashing as src/lib/recovery-codes.ts.
const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const codes = Array.from({ length: 8 }, () =>
  Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)])
    .join("")
    .match(/.{4}/g)
    .join("-"),
);
const { error: codesError } = await supabase.rpc("issue_admin_recovery_codes", {
  admin_id: data.user.id,
  code_hashes: codes.map((code) =>
    createHash("sha256").update(code.replaceAll("-", "")).digest("hex"),
  ),
});
if (codesError) {
  console.error(
    "Recovery codes were not issued. Sign in and issue them from the workspace.",
  );
  process.exit(1);
}
console.log(
  "One-time recovery codes. Store them offline; they are not shown again:",
);
for (const code of codes) console.log(`  ${code}`);
