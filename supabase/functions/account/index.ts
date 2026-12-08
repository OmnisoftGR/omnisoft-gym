// Omnisoft Gym — Edge Function «account»: λογαριασμοί χρηστών.
//  { action: "invite_member", member_ids: [...] }  (προσωπικό σχολής) → email πρόσκλησης στα μέλη χωρίς λογαριασμό
//  { action: "phone_login", phone, password }       (χωρίς σύνδεση)    → σύνδεση με κινητό αντί για email
//  { action: "gym_approved", gym_id }               (διαχειριστής)     → email «Η σχολή σου ενεργοποιήθηκε» στον ιδιοκτήτη
// Όλα τα email φεύγουν από το Supabase Auth (SMTP της εφαρμογής, πρότυπα στο email-templates/).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const APP = "https://omnisoftgr.github.io/omnisoft-gym/";
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Κλητική μικρού ονόματος για τα email: «Νίκος Παπάς» → «Νίκο»
// (σε -ος με τόνο στην προπροτελευταία → -ε: «Αλέξανδρος» → «Αλέξανδρε»· αλλιώς φεύγει μόνο το ς)
const voc = (name: string) => {
  const n = String(name || "").trim().split(/\s+/)[0] || "";
  const m = n.match(/^(.*[άέήίόύώΆΈΉΊΌΎΏ])([^άέήίόύώΆΈΉΊΌΎΏ]*)ο[ςσ]$/);
  if (m && /[αεηιουω]/.test(m[2])) return m[1] + m[2] + "ε";
  return n.replace(/(?<=\p{L}{2})[ςσΣsS]$/u, "");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const anon = () => createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));

    // ---------- Σύνδεση με κινητό ----------
    if (body.action === "phone_login") {
      const phone = String(body.phone || ""), password = String(body.password || "");
      if (phone.replace(/\D/g, "").length < 10 || !password) return json({ error: "bad_request" }, 400);
      const { data: rows } = await admin.rpc("phone_login_emails", { p_phone: phone });
      const emails = (rows || []).map((r: any) => r.email).filter(Boolean);
      if (!emails.length) return json({ error: "not_found" }, 404);
      if (emails.length > 1) return json({ error: "multiple" }, 409);
      const { data, error } = await anon().auth.signInWithPassword({ email: emails[0], password });
      if (error || !data.session) return json({ error: /confirm/i.test(error?.message || "") ? "not_confirmed" : "invalid" }, 401);
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    }

    // Οι υπόλοιπες ενέργειες θέλουν συνδεδεμένο χρήστη
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    if (ue || !ud?.user) return json({ error: "unauthorized" }, 401);
    const caller = ud.user.id;

    // ---------- Πρόσκληση μελών ----------
    if (body.action === "invite_member") {
      const ids: string[] = (body.member_ids || []).slice(0, 200);
      if (!ids.length) return json({ error: "bad_request" }, 400);
      const { data: ms } = await admin.from("gym_members").select("id, gym_id, email, full_name, user_id, invited_at, status").in("id", ids);
      const gymIds = [...new Set((ms || []).map((m: any) => m.gym_id))];
      if (gymIds.length !== 1) return json({ error: "bad_request" }, 400);
      const gid = gymIds[0];
      const { data: staff } = await admin.from("gym_members").select("id").eq("gym_id", gid).eq("user_id", caller).eq("status", "active")
        .or("is_owner.eq.true,is_coach.eq.true").limit(1);
      if (!staff?.length) return json({ error: "forbidden" }, 403);
      const { data: g } = await admin.from("gyms").select("name, status").eq("id", gid).single();
      if (!g || g.status !== "active") return json({ error: "forbidden" }, 403);

      const res: Record<string, string> = {};
      for (const m of ms || []) {
        if (m.status !== "active") { res[m.id] = "inactive"; continue; }
        if (!m.email || !EMAIL.test(m.email)) { res[m.id] = "no_email"; continue; }
        if (m.invited_at && Date.now() - new Date(m.invited_at).getTime() < 3600e3) { res[m.id] = "too_soon"; continue; }
        if (m.user_id) {
          const { data: u } = await admin.auth.admin.getUserById(m.user_id);
          if (u?.user?.last_sign_in_at) { res[m.id] = "active"; continue; }
        }
        let status = "sent";
        const { error } = await admin.auth.admin.inviteUserByEmail(m.email, {
          redirectTo: APP, data: { invited_member: true, gym_name: g.name, member_name: voc(m.full_name) },
        });
        if (error) {
          // Υπάρχει ήδη λογαριασμός χωρίς είσοδο: ξαναστέλνουμε σύνδεσμο ορισμού κωδικού
          if (/already|registered|exists/i.test(error.message)) {
            const r2 = await anon().auth.resetPasswordForEmail(m.email, { redirectTo: APP });
            status = r2.error ? "error" : "resent";
          } else status = "error";
        }
        if (status !== "error") await admin.from("gym_members").update({ invited_at: new Date().toISOString() }).eq("id", m.id);
        res[m.id] = status;
      }
      return json({ results: res });
    }

    // ---------- Έγκριση σχολής: email στον ιδιοκτήτη ----------
    if (body.action === "gym_approved") {
      const { data: adm } = await admin.from("platform_admins").select("user_id").eq("user_id", caller).limit(1);
      if (!adm?.length) return json({ error: "forbidden" }, 403);
      const { data: g } = await admin.from("gyms").select("id, name, status").eq("id", body.gym_id).single();
      if (!g || g.status !== "active") return json({ error: "not_active" }, 400);
      const { data: owners } = await admin.from("gym_members").select("user_id").eq("gym_id", g.id).eq("is_owner", true).eq("status", "active").not("user_id", "is", null);
      let sent = 0;
      for (const o of owners || []) {
        const { data: u } = await admin.auth.admin.getUserById(o.user_id);
        if (!u?.user?.email) continue;
        const md = u.user.user_metadata || {};
        // Το πρότυπο «Magic Link» δείχνει μήνυμα έγκρισης όσο υπάρχει το approved_gym
        await admin.auth.admin.updateUserById(o.user_id, { user_metadata: { ...md, approved_gym: g.name } });
        const { error } = await anon().auth.signInWithOtp({ email: u.user.email, options: { shouldCreateUser: false, emailRedirectTo: APP } });
        await admin.auth.admin.updateUserById(o.user_id, { user_metadata: { ...md, approved_gym: null } });
        if (!error) sent++;
      }
      return json({ sent });
    }
    return json({ error: "bad_request" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
