-- Imported official rosters may arrive before a student creates an account.
alter table public.student_tags drop constraint student_tags_student_user_id_fkey;
alter table public.student_records add column record_id uuid;
update public.student_records set record_id = gen_random_uuid();
alter table public.student_records alter column record_id set default gen_random_uuid();
alter table public.student_records alter column record_id set not null;
alter table public.student_records add column email text;
update public.student_records sr set email = p.email
from public.profiles p where p.user_id = sr.user_id;
alter table public.student_records alter column email set not null;
alter table public.student_records add constraint student_records_email_key unique (email);
alter table public.student_records drop constraint student_records_pkey;
alter table public.student_records alter column user_id drop not null;
alter table public.student_records add constraint student_records_pkey primary key (record_id);
alter table public.student_records add constraint student_records_user_id_key unique (user_id);
alter table public.student_tags add constraint student_tags_student_user_id_fkey
  foreign key (student_user_id) references public.student_records(user_id) on delete cascade;

create or replace function private.link_imported_student_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.email is distinct from old.email then
    update public.student_records
    set email = lower(new.email), updated_at = now()
    where user_id = new.user_id;
    update public.student_records
    set user_id = new.user_id, updated_at = now()
    where email = lower(new.email) and user_id is null;
  end if;
  return new;
end;
$$;

create trigger profiles_link_imported_student_record
  after insert or update of email on public.profiles
  for each row execute function private.link_imported_student_record();

revoke execute on function private.link_imported_student_record() from public, anon, authenticated, service_role;
