drop policy student_records_read_self_or_department_staff on public.student_records;
create policy student_records_read_self_or_department_staff on public.student_records
  for select to authenticated using (
    private.is_super_admin()
    or (user_id = (select auth.uid()) and private.is_active_user())
    or private.has_department_role(department_id, array['chairman']::public.app_role[])
  );

drop policy teacher_profiles_read_department on public.teacher_profiles;
create policy teacher_profiles_read_department on public.teacher_profiles
  for select to authenticated using (private.is_super_admin() or private.has_department_role(department_id));

drop policy tags_read_department on public.tags;
create policy tags_read_department on public.tags
  for select to authenticated using (private.is_super_admin() or private.has_department_role(department_id));

drop policy student_tags_read_self_or_department on public.student_tags;
create policy student_tags_read_self_or_department on public.student_tags
  for select to authenticated using (
    private.is_super_admin() or student_user_id = (select auth.uid()) or exists (
      select 1 from public.student_records sr where sr.user_id = student_user_id
        and private.has_department_role(sr.department_id)
    )
  );

drop policy teacher_tags_read_department on public.teacher_tags;
create policy teacher_tags_read_department on public.teacher_tags
  for select to authenticated using (private.is_super_admin() or exists (
    select 1 from public.teacher_profiles tp where tp.user_id = teacher_user_id
      and private.has_department_role(tp.department_id)
  ));

drop policy upload_files_read_owner_or_department_staff on public.upload_files;
create policy upload_files_read_owner_or_department_staff on public.upload_files
  for select to authenticated using (
    private.is_super_admin()
    or (owner_id = (select auth.uid()) and private.is_active_user())
    or (department_id is not null and private.has_department_role(department_id, array['chairman']::public.app_role[]))
  );

drop policy thesis_private_read_clean_file on storage.objects;
create policy thesis_private_read_clean_file on storage.objects
  for select to authenticated using (
    bucket_id = 'thesis-private' and exists (
      select 1 from public.upload_files f
      where f.object_path = name and f.scan_status = 'clean'
        and (private.is_super_admin()
          or f.owner_id = (select auth.uid())
          or (f.purpose = 'profile_photo' and f.department_id is not null
            and private.has_department_role(f.department_id, array['teacher', 'chairman']::public.app_role[])))
    )
  );
