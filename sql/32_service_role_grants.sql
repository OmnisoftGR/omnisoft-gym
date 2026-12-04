-- 32 · Δικαιώματα service_role στους πίνακες του public (04/12).
-- Χωρίς αυτά οι Edge Functions (push, account) έπαιρναν «permission denied» → δεν έφευγαν ειδοποιήσεις/email ανακοινώσεων.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
