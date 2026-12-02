export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (
    !url ||
    !publishableKey ||
    !/^sb_publishable_[\w-]+$/.test(publishableKey)
  ) {
    throw new Error("Configure a Supabase URL and publishable key.");
  }

  const endpoint = new URL(url);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    endpoint.hostname,
  );
  if (endpoint.username || endpoint.password) {
    throw new Error("Remove credentials from the public Supabase URL.");
  }
  if (
    endpoint.protocol !== "https:" &&
    !(loopback && endpoint.protocol === "http:")
  ) {
    throw new Error("Use HTTPS or a local Supabase URL.");
  }

  return { url, publishableKey };
}
