-- =====================================================================
-- 다모아 08: 사진 올리기 (학생 사진 보관함)
-- Supabase → SQL Editor 에 통째로 붙여 넣고 Run 하세요. 여러 번 실행해도 괜찮아요.
-- 비공개 보관함이에요. 파일 자리: 수업 id / 학생 id / 파일.jpg
--  · 학생: 열려 있는 수업에서 자기 자리에만 올리고, 자기 것만 보고 지워요
--  · 선생님: 자기 수업의 사진만 보고 지워요
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists damoa_photos_student_insert on storage.objects;
create policy damoa_photos_student_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.session_participants sp
        join public.sessions s on s.id = sp.session_id
       where sp.auth_uid = auth.uid()
         and s.status = 'open'
         and sp.session_id::text = (storage.foldername(objects.name))[1]
         and sp.student_id::text = (storage.foldername(objects.name))[2])
  );

drop policy if exists damoa_photos_student_read on storage.objects;
create policy damoa_photos_student_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.session_participants sp
       where sp.auth_uid = auth.uid()
         and sp.session_id::text = (storage.foldername(objects.name))[1]
         and sp.student_id::text = (storage.foldername(objects.name))[2])
  );

drop policy if exists damoa_photos_student_delete on storage.objects;
create policy damoa_photos_student_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.session_participants sp
        join public.sessions s on s.id = sp.session_id
       where sp.auth_uid = auth.uid()
         and s.status = 'open'
         and sp.session_id::text = (storage.foldername(objects.name))[1]
         and sp.student_id::text = (storage.foldername(objects.name))[2])
  );

drop policy if exists damoa_photos_teacher_read on storage.objects;
create policy damoa_photos_teacher_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.sessions s
       where s.teacher_id = auth.uid()
         and s.id::text = (storage.foldername(objects.name))[1])
  );

drop policy if exists damoa_photos_teacher_delete on storage.objects;
create policy damoa_photos_teacher_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.sessions s
       where s.teacher_id = auth.uid()
         and s.id::text = (storage.foldername(objects.name))[1])
  );
