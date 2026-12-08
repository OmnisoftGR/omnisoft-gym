-- 37: Ρυθμίσεις → Κρατήσεις: αν οι αθλητές βλέπουν πόσες θέσεις μένουν σε κάθε τμήμα
alter table public.gyms add column if not exists show_free_spots boolean not null default true;
comment on column public.gyms.show_free_spots is 'Αν οι αθλητές βλέπουν πόσες θέσεις μένουν σε κάθε τμήμα (Ρυθμίσεις → Κρατήσεις)';
