# Πρότυπα email σύνδεσης (Supabase Auth)

Μπαίνουν στο Supabase → Authentication → Emails → Templates. Σε κάθε πρότυπο: Subject + αντιγραφή του HTML.

| Πρότυπο Supabase | Αρχείο | Θέμα (Subject) |
|---|---|---|
| Confirm signup | confirm_signup.html | Καλώς ήρθατε στην εφαρμογή του γυμναστηρίου σας |
| Reset Password | reset_password.html | Ορισμός νέου κωδικού |
| Magic Link | magic_link.html | Σύνδεση στην εφαρμογή |
| Invite user | invite.html | Πρόσκληση στην εφαρμογή του γυμναστηρίου σας |

Ο αποστολέας (όνομα και διεύθυνση, π.χ. «Omnisoft Gym <noreply@omnisoft.gr>») αλλάζει μόνο με δικό μας SMTP:
Authentication → Emails → SMTP Settings → Sender name / Sender email.
