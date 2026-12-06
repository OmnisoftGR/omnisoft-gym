-- 35 · Κλειδί για το Google Apps Script που κατεβάζει κάθε πρωί το τελευταίο αντίγραφο στο Google Drive
-- Η τιμή φαίνεται μόνο από το SQL editor του Supabase: select value from private.app_secrets where name = 'backup_key';
insert into private.app_secrets (name, value)
select 'backup_key', encode(extensions.gen_random_bytes(24), 'hex')
where not exists (select 1 from private.app_secrets where name = 'backup_key');
create or replace function public.get_backup_key()
returns text language sql stable security definer set search_path = private as $$
  select value from private.app_secrets where name = 'backup_key'
$$;
revoke execute on function public.get_backup_key() from public, anon, authenticated;
grant execute on function public.get_backup_key() to service_role;
