update public.groups set current_stage='proposal' where current_stage is null;

create or replace function private.enforce_group_task_weight_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_total numeric;
begin
  perform 1 from public.groups where id=new.group_id for update;
  select coalesce(sum(weight),0) into v_total from public.tasks
    where group_id=new.group_id and status<>'cancelled' and id is distinct from new.id;
  if new.status <> 'cancelled' then v_total := v_total + new.weight; end if;
  if v_total > 100 then raise exception using errcode='23514', message='Active task weights cannot exceed 100%'; end if;
  return new;
end;
$$;
create trigger tasks_weight_limit before insert or update of group_id,weight,status on public.tasks
for each row execute function private.enforce_group_task_weight_limit();
