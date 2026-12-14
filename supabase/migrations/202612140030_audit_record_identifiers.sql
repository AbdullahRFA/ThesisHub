-- Audit records also identify compound rows such as (session_id, user_id).
alter table public.audit_logs alter column record_id type text using record_id::text;
