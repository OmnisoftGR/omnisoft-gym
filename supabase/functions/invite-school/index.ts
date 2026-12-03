// Omnisoft Gym — Edge Function «invite-school»: στέλνει email πρόσκλησης σε φίλο-σχολή (Ρυθμίσεις → Οι φίλοι μου).
// Κλήση από την εφαρμογή (με το JWT του ιδιοκτήτη): { referral_id }.
// Χρησιμοποιεί το «Invite user» του Supabase Auth (άρα το SMTP της εφαρμογής). Ο σύνδεσμος ανοίγει την εφαρμογή
// με ?ref=<κωδικό σύστασης>: ο φίλος ορίζει κωδικό, διαλέγει πακέτο και δηλώνει τη σχολή του.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const APP = "https://omnisoftgr.github.io/omnisoft-gym/";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    if (ue || !ud?.user) return json({ error: "unauthorized" }, 401);
    const body = await req.json().catch(() => ({}));
    if (!body.referral_id) return json({ error: "bad request" }, 400);

    const { data: r } = await admin.from("gym_referrals").select("id, email, referrer_gym, referred_gym, invited_at").eq("id", body.referral_id).single();
    if (!r) return json({ error: "not found" }, 404);
    const { data: own } = await admin.from("gym_members").select("id, full_name").eq("gym_id", r.referrer_gym)
      .eq("user_id", ud.user.id).eq("is_owner", true).eq("status", "active").limit(1);
    if (!own?.length) return json({ error: "forbidden" }, 403);
    if (r.referred_gym) return json({ status: "joined" });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return json({ status: "no_email" });
    if (r.invited_at && Date.now() - new Date(r.invited_at).getTime() < 3600e3) return json({ status: "too_soon" });

    const { data: g } = await admin.from("gyms").select("name, ref_code, status").eq("id", r.referrer_gym).single();
    if (!g || g.status !== "active") return json({ error: "forbidden" }, 403);

    const { error } = await admin.auth.admin.inviteUserByEmail(r.email, {
      redirectTo: APP + "?ref=" + g.ref_code,
      data: { ref_school: g.name, ref_code: g.ref_code, ref_owner: own[0].full_name || "" },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return json({ status: "exists", ref_code: g.ref_code });
      return json({ error: error.message }, 500);
    }
    await admin.from("gym_referrals").update({ invited_at: new Date().toISOString() }).eq("id", r.id);
    return json({ status: "sent" });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
