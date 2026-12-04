# Πρότυπα email σύνδεσης (Supabase Auth)

Μπαίνουν στο Supabase → Authentication → Emails → Templates. Σε κάθε πρότυπο: Subject + αντιγραφή του HTML.

| Πρότυπο Supabase | Αρχείο | Θέμα (Subject) |
|---|---|---|
| Confirm signup | confirm_signup.html | Καλώς ήρθατε στην εφαρμογή του γυμναστηρίου σας |
| Reset Password | reset_password.html | Ορισμός νέου κωδικού |
| Magic Link | magic_link.html | `{{ if .Data.approved_gym }}Η σχολή σας ενεργοποιήθηκε!{{ else if .Data.notify_gym }}Νέο μήνυμα από {{ .Data.notify_from }}{{ else }}Σύνδεση στην εφαρμογή{{ end }}` |
| Invite user | invite.html | `{{ if .Data.ref_school }}Πρόσκληση από {{ .Data.ref_school }}{{ else if .Data.gym_name }}Πρόσκληση από {{ .Data.gym_name }}{{ else }}Πρόσκληση στην εφαρμογή του γυμναστηρίου σας{{ end }}` |

Ο αποστολέας (όνομα και διεύθυνση) αλλάζει μόνο με δικό μας SMTP:
Authentication → Emails → SMTP Settings → Sender name / Sender email.

Ποιος στέλνει τι:
- **Invite user**
  - πρόσκληση σχολής από σχολή (Ρυθμίσεις → Οι φίλοι μου, Edge Function `invite-school`): πεδία `ref_school`, `ref_owner`
  - πρόσκληση μέλους από τη σχολή (Μέλη → καρτέλα μέλους / «Χωρίς λογαριασμό», Edge Function `account`): πεδία `gym_name`, `member_name`
- **Magic Link**: email «Η σχολή σας ενεργοποιήθηκε» όταν ο διαχειριστής εγκρίνει νέα σχολή (Edge Function `account`, πεδίο `approved_gym`, μόνο τη στιγμή της αποστολής)
- **Magic Link**: και email «Νέο μήνυμα από …» σε όποιον δεν έχει συσκευή με ειδοποιήσεις (Edge Function `push`, πεδία `notify_gym`, `notify_from`, `notify_body`, το πολύ 1 ανά συνομιλία ανά 2 ώρες)
- **Reset Password**: «Ξέχασα τον κωδικό» και επανάληψη πρόσκλησης σε μέλος που δεν μπήκε ποτέ
