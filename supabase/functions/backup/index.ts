// Omnisoft Gym — Edge Function «backup»: νυχτερινό αντίγραφο ασφαλείας της βάσης.
// Κλήση μόνο από το pg_cron (κεφαλίδα x-cron-key). Παίρνει όλους τους πίνακες (backup_dump), τους συμπιέζει (gzip)
// και τους ανεβάζει στο ιδιωτικό bucket «backups» ως YYYY-MM-DD.json.gz. Κρατά τα 30 πιο πρόσφατα.
import { createClient } from "npm:@supabase/supabase-js@2";

const KEEP = 30;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: key } = await admin.rpc("get_cron_key");
    if (!key || req.headers.get("x-cron-key") !== key) return json({ error: "forbidden" }, 403);

    const { data, error } = await admin.rpc("backup_dump");
    if (error) return json({ error: error.message }, 500);
    const raw = new TextEncoder().encode(JSON.stringify(data));
    const gz = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" });   // YYYY-MM-DD
    const path = `${day}.json.gz`;
    const up = await admin.storage.from("backups").upload(path, gz, { contentType: "application/gzip", upsert: true });
    if (up.error) return json({ error: up.error.message }, 500);

    // Παλιά αντίγραφα: κρατάμε τα KEEP πιο πρόσφατα
    const { data: list } = await admin.storage.from("backups").list("", { limit: 1000, sortBy: { column: "name", order: "desc" } });
    const old = (list || []).map((f: any) => f.name).filter((n: string) => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n)).slice(KEEP);
    if (old.length) await admin.storage.from("backups").remove(old);

    const tables = Object.keys((data as any)?.tables || {}).length;
    console.log("backup", JSON.stringify({ path, bytes: gz.length, raw: raw.length, tables, removed: old.length }));
    return json({ path, bytes: gz.length, tables, removed: old.length });
  } catch (e) {
    console.log("backup 500", String(e));
    return json({ error: String(e) }, 500);
  }
});
