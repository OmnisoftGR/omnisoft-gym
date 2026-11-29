// Omnisoft Gym — Edge Function «push»: στέλνει Web Push ειδοποιήσεις μετά από νέο μήνυμα.
// Κλήση από την εφαρμογή (με το JWT του χρήστη): { message_id } για μηνύματα γυμναστηρίου ή { support_message_id } για υποστήριξη.
// Ελέγχει ότι ο καλών είναι ο αποστολέας, βρίσκει τους παραλήπτες και τις συσκευές τους και στέλνει.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const APP = "https://omnisoftgr.github.io/omnisoft-gym/";
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    if (ue || !ud?.user) return json({ error: "unauthorized" }, 401);
    const caller = ud.user.id;
    const body = await req.json().catch(() => ({}));

    let userIds: string[] = [];
    let payload: Record<string, unknown> = {};

    if (body.message_id) {
      const { data: m } = await admin.from("gym_messages").select("id, gym_id, thread_id, sender_user, sender_name, title, body, from_staff, gyms(name)").eq("id", body.message_id).single();
      if (!m || m.sender_user !== caller) return json({ error: "forbidden" }, 403);
      const { data: rec } = await admin.from("msg_inbox").select("gym_members!inner(user_id)").eq("message_id", m.id);
      userIds = (rec || []).map((r: any) => r.gym_members?.user_id).filter(Boolean);
      const gym = (m as any).gyms?.name || "Γυμναστήριο";
      payload = m.thread_id
        ? { title: m.from_staff ? gym : (m.sender_name || "Νέο μήνυμα"), body: cut(m.body, 180), url: APP + "#/messages/thread-" + m.thread_id, tag: "t-" + m.thread_id }
        : { title: m.title ? `${gym}: ${m.title}` : gym, body: cut(m.body, 180), url: APP + "#/messages/ann", tag: "a-" + m.id };
    } else if (body.support_message_id) {
      const { data: sm } = await admin.from("support_messages").select("id, sender, from_admin, body, thread_id, support_threads(id, gym_id, subject)").eq("id", body.support_message_id).single();
      if (!sm || sm.sender !== caller) return json({ error: "forbidden" }, 403);
      const t = (sm as any).support_threads;
      if (sm.from_admin) {
        const { data: own } = await admin.from("gym_members").select("user_id").eq("gym_id", t.gym_id).eq("is_owner", true).eq("status", "active");
        userIds = (own || []).map((o: any) => o.user_id).filter(Boolean);
        payload = { title: "Υποστήριξη: " + t.subject, body: cut(sm.body, 180), url: APP + "#/messages/ticket-" + t.id, tag: "s-" + t.id };
      } else {
        const { data: adm } = await admin.from("platform_admins").select("user_id");
        userIds = (adm || []).map((a: any) => a.user_id).filter(Boolean);
        payload = { title: "Νέο αίτημα υποστήριξης: " + t.subject, body: cut(sm.body, 180), url: APP + "#/admin/support", tag: "s-" + t.id };
      }
    } else return json({ error: "bad request" }, 400);

    userIds = [...new Set(userIds)].filter((u) => u !== caller);
    if (!userIds.length) return json({ sent: 0 });

    const { data: cfg } = await admin.rpc("get_push_config");
    if (!cfg?.vapid_public || !cfg?.vapid_private) return json({ error: "push not configured" }, 500);
    webpush.setVapidDetails(cfg.vapid_subject || "mailto:info@omnisoft.gr", cfg.vapid_public, cfg.vapid_private);

    const { data: subs } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").in("user_id", userIds);
    let sent = 0;
    const dead: string[] = [];
    await Promise.all((subs || []).map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 86400 });
        sent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.endpoint);
      }
    }));
    if (dead.length) await admin.from("push_subscriptions").delete().in("endpoint", dead);
    return json({ sent, devices: (subs || []).length });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
