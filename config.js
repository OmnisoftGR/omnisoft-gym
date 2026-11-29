// Ρυθμίσεις σύνδεσης με το Supabase.
// Το publishable (anon) key είναι δημόσιο από τη φύση του· η ασφάλεια των δεδομένων γίνεται με RLS.
// ΠΟΤΕ μην βάλετε εδώ το secret / service_role key.
window.APP_CONFIG = {
  url: "https://zxmjedbxvgunxkftkxjw.supabase.co",
  key: "sb_publishable_LgOle_uCRcakydCL9kgY7Q_mqQxzEMR",
  // Δημόσιο κλειδί Web Push (VAPID) — το ιδιωτικό μένει μόνο στη βάση
  vapidPublicKey: "BNfzRG4aLLOM6lxzZKHnbg0fyfeFDgbii5O41mLRGXwXAoKbmp1A99DPp0xdICs63mYkdMQm38Vc2TxS3J97ZBs"
};
