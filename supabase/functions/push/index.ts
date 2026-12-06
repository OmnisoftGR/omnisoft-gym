// Omnisoft Gym — Edge Function «push»: στέλνει Web Push ειδοποιήσεις μετά από νέο μήνυμα.
// Κλήση από την εφαρμογή (με το JWT του χρήστη): { message_id } για μηνύματα γυμναστηρίου ή { support_message_id } για υποστήριξη.
// Ελέγχει ότι ο καλών είναι ο αποστολέας, βρίσκει τους παραλήπτες και τις συσκευές τους και στέλνει.
// Όσοι δεν έχουν συσκευή με ειδοποιήσεις παίρνουν email: συνομιλίες αμέσως, ανακοινώσεις σταδιακά από ουρά (pg_cron, { cron: "emails" }).
// Κλήση από το pg_cron (κεφαλίδα x-cron-key): { cron: "expiring" } → υπενθύμιση λήξης συνδρομής · { cron: "classes" } → υπενθύμιση 1 ώρα πριν από την κράτηση.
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
const DAYS = ["Κυριακή", "Δευτέρα", "Τρίτη", "Τετάρτη", "Πέμπτη", "Παρασκευή", "Σάββατο"];
const fmt = (iso: string) => { const [, m, d] = iso.split("-"); return `${DAYS[new Date(iso + "T12:00:00Z").getUTCDay()]} ${d}/${m}`; };

async function sendTo(admin: any, items: { userIds: string[]; payload: Record<string, unknown> }[]) {
  const { data: cfg } = await admin.rpc("get_push_config");
  if (!cfg?.vapid_public || !cfg?.vapid_private) throw new Error("push not configured");
  webpush.setVapidDetails(cfg.vapid_subject || "mailto:info@omnisoft.gr", cfg.vapid_public, cfg.vapid_private);
  let sent = 0, devices = 0;
  const dead: string[] = [];
  for (const it of items) {
    if (!it.userIds.length) continue;
    const { data: subs } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").in("user_id", it.userIds);
    devices += (subs || []).length;
    await Promise.all((subs || []).map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(it.payload), { TTL: 86400 });
        sent++;
      } catch (e: any) {
        console.log("push send failed", e?.statusCode, String(e?.body || e).slice(0, 200));
        if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.endpoint);
      }
    }));
  }
  if (dead.length) await admin.from("push_subscriptions").delete().in("endpoint", dead);
  return { sent, devices };
}

// Email μέσω Supabase Auth: το πρότυπο «Magic Link» δείχνει το μήνυμα όσο υπάρχουν τα notify_* στα στοιχεία του χρήστη.
// Το κουμπί του email συνδέει τον χρήστη και ανοίγει τα μηνύματα (?open=messages).
const anonClient = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
async function notifyEmail(admin: any, anon: any, uid: string, gym: string, from: string, body: string): Promise<string | null> {
  const { data: u } = await admin.auth.admin.getUserById(uid);
  if (!u?.user?.email) return "no_email";
  const md = u.user.user_metadata || {};
  await admin.auth.admin.updateUserById(uid, { user_metadata: { ...md, notify_gym: gym, notify_from: from, notify_body: body } });
  const { error } = await anon.auth.signInWithOtp({ email: u.user.email, options: { shouldCreateUser: false, emailRedirectTo: APP + "?open=messages" } });
  await admin.auth.admin.updateUserById(uid, { user_metadata: { ...md, notify_gym: null, notify_from: null, notify_body: null } });
  return error ? error.message : null;
}
// Όσοι από τους παραλήπτες δεν έχουν καμία συσκευή με ειδοποιήσεις
async function withoutPush(admin: any, userIds: string[]) {
  const { data: subs } = await admin.from("push_subscriptions").select("user_id").in("user_id", userIds);
  const has = new Set((subs || []).map((s: any) => s.user_id));
  return userIds.filter((u) => !has.has(u));
}
// Συνομιλία: email αμέσως, το πολύ 1 ανά συνομιλία ανά 2 ώρες
async function emailFallback(admin: any, userIds: string[], c: { thread: string; gym: string; from: string; body: string }) {
  const targets = await withoutPush(admin, userIds);
  if (!targets.length) return 0;
  const { data: logs } = await admin.from("msg_email_log").select("user_id, sent_at").eq("thread_id", c.thread).in("user_id", targets);
  const recent = new Set((logs || []).filter((l: any) => Date.now() - new Date(l.sent_at).getTime() < 2 * 3600e3).map((l: any) => l.user_id));
  const anon = anonClient();
  let n = 0;
  for (const uid of targets) {
    if (recent.has(uid)) continue;
    const err = await notifyEmail(admin, anon, uid, c.gym, c.from, c.body);
    if (err) { console.log("email fallback failed", err); continue; }
    await admin.from("msg_email_log").upsert({ user_id: uid, thread_id: c.thread, sent_at: new Date().toISOString() });
    n++;
  }
  return n;
}
// Ανακοίνωση: στην ουρά, φεύγουν σταδιακά από το pg_cron
async function queueAnnouncement(admin: any, userIds: string[], gym: string, body: string) {
  const targets = await withoutPush(admin, userIds);
  if (targets.length) await admin.from("email_queue").insert(targets.map((u) => ({ user_id: u, gym_name: gym, from_name: gym + " · Ανακοίνωση", body })));
  return targets.length;
}
async function sendQueue(admin: any) {
  const { data: batch } = await admin.rpc("get_email_batch");
  const { data: rows } = await admin.from("email_queue").select("*").is("sent_at", null).lt("attempts", 3).order("created_at").limit(batch || 4);
  const anon = anonClient();
  let sent = 0;
  for (const r of rows || []) {
    const err = await notifyEmail(admin, anon, r.user_id, r.gym_name, r.from_name, r.body);
    if (err && err !== "no_email") await admin.from("email_queue").update({ attempts: r.attempts + 1, last_error: err.slice(0, 300) }).eq("id", r.id);
    else { await admin.from("email_queue").update({ sent_at: new Date().toISOString(), last_error: err }).eq("id", r.id); if (!err) sent++; }
  }
  return { queued_sent: sent, batch: (rows || []).length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    // Υπενθύμιση λήξης συνδρομής (pg_cron, κάθε πρωί)
    const cronKey = req.headers.get("x-cron-key");
    if (cronKey) {
      const { data: key } = await admin.rpc("get_cron_key");
      if (!key || cronKey !== key) return json({ error: "forbidden" }, 403);
      const body = await req.json().catch(() => ({}));
      if (body.cron === "emails") return json(await sendQueue(admin));
      if (body.cron === "classes") {   // υπενθύμιση 1 ώρα πριν από την κράτηση (κάθε 15′)
        const { data: rows, error } = await admin.rpc("class_reminders_due");
        if (error) return json({ error: error.message }, 500);
        const hm = (t: string) => new Date(t).toLocaleTimeString("el-GR", { timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hour12: false });
        const items = (rows || []).map((r: any) => ({ userIds: [r.user_id],
          payload: { title: r.gym_name, body: `Σε 1 ώρα: ${r.class_name} στις ${hm(r.starts_at)}. Τα λέμε! 💪`, url: APP + "#/book", tag: "cls-" + r.starts_at } }));
        return json({ reminders: items.length, ...(await sendTo(admin, items)) });
      }
      if (body.cron !== "expiring") return json({ error: "bad request" }, 400);
      const { data: rows, error } = await admin.rpc("expiring_reminders");
      if (error) return json({ error: error.message }, 500);
      const items = (rows || []).map((r: any) => ({
        userIds: [r.user_id],
        payload: {
          title: r.gym_name,
          body: r.kind === "v1"
            ? `Σου μένει 1 επίσκεψη στο πακέτο «${r.plan_name}». Ανανέωσέ το στη σχολή.`
            : `Η συνδρομή σου «${r.plan_name}» λήγει ${r.end_date ? fmt(r.end_date) : "σύντομα"}. Ανανέωσέ τη στη σχολή.`,
          url: APP + "#/card", tag: "sub-" + r.kind,
        },
      }));
      return json({ reminders: items.length, ...(await sendTo(admin, items)) });
    }

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    if (ue || !ud?.user) { console.log("push 401", ue?.message); return json({ error: "unauthorized" }, 401); }
    const caller = ud.user.id;
    const body = await req.json().catch(() => ({}));

    let userIds: string[] = [];
    let payload: Record<string, unknown> = {};
    let emailCtx: { thread: string; gym: string; from: string; body: string } | null = null;
    let annCtx: { gym: string; body: string } | null = null;

    if (body.message_id) {
      const { data: m, error: me } = await admin.from("gym_messages").select("id, gym_id, thread_id, sender_user, sender_member, sender_name, title, body, from_staff").eq("id", body.message_id).maybeSingle();
      if (!m) { console.log("push 403: message not found", body.message_id, me?.message); return json({ error: "forbidden" }, 403); }
      // Αποστολέας: ο χρήστης του μηνύματος ή ο χρήστης του μέλους που το έστειλε
      let ok = m.sender_user === caller;
      if (!ok && m.sender_member) {
        const { data: sm } = await admin.from("gym_members").select("user_id").eq("id", m.sender_member).maybeSingle();
        ok = sm?.user_id === caller;
      }
      if (!ok) { console.log("push 403: caller is not sender", m.id); return json({ error: "forbidden" }, 403); }
      const { data: inbox } = await admin.from("msg_inbox").select("member_id").eq("message_id", m.id);
      const mids = (inbox || []).map((r: any) => r.member_id);
      const { data: mem } = mids.length ? await admin.from("gym_members").select("user_id").in("id", mids) : { data: [] };
      userIds = (mem || []).map((r: any) => r.user_id).filter(Boolean);
      const { data: gg } = await admin.from("gyms").select("name").eq("id", m.gym_id).maybeSingle();
      const gym = gg?.name || "Γυμναστήριο";
      if (m.thread_id) emailCtx = { thread: m.thread_id, gym, from: m.from_staff ? gym : (m.sender_name || ""), body: cut(m.body, 300) };
      else annCtx = { gym, body: cut((m.title ? m.title + "\n" : "") + m.body, 400) };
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
    if (!userIds.length) return json({ sent: 0, reason: "no_recipient_users" });
    const r = await sendTo(admin, [{ userIds, payload }]);
    // Όσοι δεν έχουν καμία συσκευή με ειδοποιήσεις: email (μόνο προσωπικές συνομιλίες)
    let emails = 0;
    let queued = 0;
    if (emailCtx) emails = await emailFallback(admin, userIds, emailCtx);
    if (annCtx) queued = await queueAnnouncement(admin, userIds, annCtx.gym, annCtx.body);
    console.log("push", JSON.stringify({ recipients: userIds.length, ...r, emails, queued }));
    return json({ ...r, emails, queued });
  } catch (e) {
    console.log("push 500", String(e));
    return json({ error: String(e) }, 500);
  }
});
