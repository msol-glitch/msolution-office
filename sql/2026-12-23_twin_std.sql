-- 2026-12-23 대표 승인: 공장 트윈 손동작 화면이 읽는 작업 동작 자료. 읽기 전용 함수 추가만. 자료는 office.center_state 의 vid_* 에 있음
create or replace function public.office_twin_std()
returns jsonb language plpgsql stable security definer
set search_path = '' set "TimeZone" = 'Asia/Seoul'
as $fn$
begin
  perform office.guard();
  return (select coalesce(jsonb_object_agg(s.key, s.data), '{}'::jsonb) from office.center_state s where s.key like 'vid\_%');
end $fn$;
revoke all on function public.office_twin_std() from public, anon;
grant execute on function public.office_twin_std() to authenticated;
