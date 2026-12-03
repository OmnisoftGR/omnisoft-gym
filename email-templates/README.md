# Πρότυπα email σύνδεσης (Supabase Auth)

Μπαίνουν στο Supabase → Authentication → Emails → Templates. Σε κάθε πρότυπο: Subject + αντιγραφή του HTML.

| Πρότυπο Supabase | Αρχείο | Θέμα (Subject) |
|---|---|---|
| Confirm signup | confirm_signup.html | Καλώς ήρθατε στην εφαρμογή του γυμναστηρίου σας |
| Reset Password | reset_password.html | Ορισμός νέου κωδικού |
| Magic Link | magic_link.html | Σύνδεση στην εφαρμογή |
| Invite user | invite.html | `{{ if .Data.ref_school }}Πρόσκληση από {{ .Data.ref_school }}{{ else }}Πρόσκληση στην εφαρμογή του γυμναστηρίου σας{{ end }}` |

Ο αποστολέας (όνομα και διεύθυνση, π.χ. «Omnisoft Gym <noreply@omnisoft.gr>») αλλάζει μόνο με δικό μας SMTP:
Authentication → Emails → SMTP Settings → Sender name / Sender email.

Το «Invite user» το χρησιμοποιεί και η πρόσκληση σχολής από σχολή (Ρυθμίσεις → Οι φίλοι μου, Edge Function `invite-school`): τότε έχει τα πεδία `ref_school`, `ref_owner`.
