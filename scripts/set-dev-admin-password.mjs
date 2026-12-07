import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function setPassword() {
  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error(
      "Usage: node --env-file=.env.local scripts/set-dev-admin-password.mjs admin@example.com",
    );
  }
  if (
    url !== "https://otjiidenyfwehxpeaycr.supabase.co" ||
    !secretKey?.startsWith("sb_secret_") ||
    !publishableKey?.startsWith("sb_publishable_")
  ) {
    throw new Error(
      "Set the development Supabase URL and its keys in .env.local.",
    );
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      "Run this command directly in a private interactive terminal.",
    );
  }

  const options = { auth: { autoRefreshToken: false, persistSession: false } };
  const admin = createClient(url, secretKey, options);
  let administrator;
  let page = 1;
  while (page !== null && !administrator) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error)
      throw new Error(
        `Administrator lookup failed (${error.code ?? error.status}).`,
      );
    administrator = data.users.find(
      (user) => user.email?.toLowerCase() === email,
    );
    page = data.nextPage;
  }
  if (administrator?.app_metadata.ash_employee?.role !== "admin") {
    throw new Error(
      "The email does not match a provisioned ASH development administrator.",
    );
  }

  const silentOutput = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const input = createInterface({
    input: process.stdin,
    output: silentOutput,
    terminal: true,
    historySize: 0,
  });
  const cancellation = new AbortController();
  input.once("SIGINT", () => cancellation.abort());
  async function prompt(label) {
    process.stdout.write(label);
    try {
      return await input.question("", { signal: cancellation.signal });
    } finally {
      process.stdout.write("\n");
    }
  }

  let password;
  try {
    password = await prompt(
      "New development administrator password (hidden): ",
    );
    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Use at least 12 characters and at most 72 UTF-8 bytes.");
    }
    if (password !== (await prompt("Confirm password (hidden): "))) {
      throw new Error("Passwords did not match. The password was not changed.");
    }
  } finally {
    input.close();
  }

  const { error } = await admin.auth.admin.updateUserById(administrator.id, {
    password,
  });
  if (error)
    throw new Error(
      `Supabase declined the password update (${error.code ?? error.status}).`,
    );

  const client = createClient(url, publishableKey, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) {
    throw new Error(
      `Password saved, but sign-in verification failed (${signIn.error.code ?? signIn.error.status}).`,
    );
  }
  try {
    const employee = await client
      .from("employees")
      .select("role, active")
      .eq("id", administrator.id)
      .single();
    if (
      employee.error ||
      employee.data?.role !== "admin" ||
      !employee.data.active
    ) {
      throw new Error(
        "Password saved, but ASH could not verify an active administrator profile.",
      );
    }
  } finally {
    await client.auth.signOut({ scope: "local" });
  }
  console.log("Development administrator password saved and sign-in verified.");
}

try {
  await setPassword();
} catch (error) {
  console.error(error.name === "AbortError" ? "Cancelled." : error.message);
  process.exitCode = 1;
}
