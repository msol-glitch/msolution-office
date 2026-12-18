-- 현황판 공유함: 이름 찍기(@) → 그 사람 할 일, 자료별 댓글, 파트방 권한
-- 추가만 함: 새 표·새 열·새 함수. 기존 데이터는 건드리지 않음.
-- 기존 함수 3개(office_share_list, office_share_save, office_home_status)는 같은 이름으로 다시 정의하되,
-- 바꾸기 전 원본을 office.fn_backup 표에 그대로 남김 (되돌리기: execute 그 def).
-- 기존 화면은 part 를 보내지 않으므로(null = 공용방) 지금 동작은 그대로. 이름 찍기는 새 화면이 mention:true 를 보낼 때만.

create table if not exists office.fn_backup(
  id bigint generated always as identity primary key,
  fn text not null, def text not null, saved_at timestamptz not null default now(), note text);
alter table office.fn_backup enable row level security;
revoke all on office.fn_backup from anon, authenticated;
insert into office.fn_backup(fn, def, note)
select p.oid::regprocedure::text, pg_get_functiondef(p.oid), '2026-12-18 share_mention 적용 전 원본'
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('office_share_list','office_share_save','office_home_status');

alter table office.members add column if not exists part text;
alter table office.members add column if not exists see_all boolean not null default false;
alter table office.share_items add column if not exists part text;

create table if not exists office.share_comments(
  id bigint generated always as identity primary key,
  share_id bigint not null references office.share_items(id),
  body text not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz);
create index if not exists share_comments_share_idx on office.share_comments(share_id);
alter table office.share_comments enable row level security;
revoke all on office.share_comments from anon, authenticated;

create table if not exists office.share_mentions(
  id bigint generated always as identity primary key,
  share_id bigint not null references office.share_items(id),
  comment_id bigint references office.share_comments(id),
  user_id uuid not null,
  todo_id bigint references office.home_items(id),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now());
create index if not exists share_mentions_share_idx on office.share_mentions(share_id);
create index if not exists share_mentions_user_idx on office.share_mentions(user_id);
alter table office.share_mentions enable row level security;
revoke all on office.share_mentions from anon, authenticated;

-- 파트 목록 (대표님 말씀 기준 5개)
create or replace function office.parts() returns text[] language sql immutable set search_path='' as
$$ select array['생관총괄','생산계획','자재수불','메인매출','업체관리'] $$;

-- 전체 보기: 대표(admin) 또는 대표가 '전체 보기'를 켜 준 사람
create or replace function office.see_all(p uuid) returns boolean language sql stable security definer set search_path='' as
$$ select coalesce((select u.role='admin' from public.qms_users u where u.user_id=p and u.active), false)
       or coalesce((select m.see_all from office.members m where m.user_id=p), false) $$;

-- 공유함 한 건을 지금 로그인한 사람이 볼 수 있나: 공용방(part 없음)·올린 사람·전체 보기·같은 파트·이름 찍힌 사람
create or replace function office.share_ok(p_id bigint, p_part text, p_owner uuid) returns boolean language sql stable security definer set search_path='' as
$$ select p_part is null or p_owner = auth.uid() or office.see_all(auth.uid())
       or p_part = (select m.part from office.members m where m.user_id = auth.uid())
       or exists(select 1 from office.share_mentions x where x.share_id = p_id and x.user_id = auth.uid()) $$;

-- 글·댓글 속 @이름 → 그 사람 '할 일'로 넣기 (본인 제외, 같은 글·댓글에서 한 번만)
create or replace function office.share_mention(p_share bigint, p_comment bigint, p_text text) returns jsonb
language plpgsql security definer set search_path='' set "TimeZone" to 'Asia/Seoul' as $$
declare r record; v_out jsonb := '[]'; v_todo bigint; v_body text;
begin
  v_body := left(btrim(regexp_replace(split_part(btrim(coalesce(p_text,'')), E'\n', 1), '@', '', 'g')), 200);
  if v_body = '' then v_body := '공유함 자료 확인'; end if;
  for r in
    select m.user_id, m.display_name from office.members m
    join public.qms_users u on u.user_id = m.user_id and u.active and u.role in ('admin','production')
    where coalesce(btrim(m.display_name),'') <> '' and position('@' || m.display_name in coalesce(p_text,'')) > 0
      and m.user_id <> auth.uid()
  loop
    if exists(select 1 from office.share_mentions x where x.share_id = p_share and x.user_id = r.user_id
              and coalesce(x.comment_id,0) = coalesce(p_comment,0)) then continue; end if;
    insert into office.home_items(kind, body, meta, created_by)
    values ('todo', v_body, jsonb_build_object('from','share:'||p_share, 'by', office.uname(auth.uid()), 'mention', true), r.user_id)
    returning id into v_todo;
    insert into office.share_mentions(share_id, comment_id, user_id, todo_id) values (p_share, p_comment, r.user_id, v_todo);
    v_out := v_out || jsonb_build_array(r.display_name);
  end loop;
  return v_out;
end $$;

create or replace function public.office_share_save(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare r office.share_items; f jsonb; v_part text := nullif(p->>'part',''); v_m jsonb := '[]';
begin
  perform office.guard();
  if coalesce(btrim(p->>'body'),'') = '' and jsonb_array_length(coalesce(p->'files','[]')) = 0 then raise exception 'EMPTY'; end if;
  if coalesce(p->>'cat','') not in ('','stock') then raise exception 'BAD_CAT'; end if;
  if v_part is not null and not (v_part = any(office.parts())) then raise exception 'BAD_PART'; end if;
  for f in select * from jsonb_array_elements(coalesce(p->'files','[]')) loop
    if (f->>'path') !~ ('^s/' || auth.uid()::text || '/') then raise exception 'BAD_PATH'; end if;
  end loop;
  insert into office.share_items(body, line, files, cat, part)
  values (left(btrim(coalesce(p->>'body','')),4000), nullif(p->>'line',''), coalesce(p->'files','[]'), nullif(p->>'cat',''), v_part)
  returning * into r;
  if coalesce((p->>'mention')::boolean, false) then v_m := office.share_mention(r.id, null, r.body); end if;
  return jsonb_build_object('id', r.id, 'mentions', v_m);
end $function$;

create or replace function public.office_share_list(p_limit integer default 60) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
begin
  perform office.guard();
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(x order by x.at desc),'[]') from (
       select s.id, s.body, s.line, s.files, s.cat, s.part, s.created_at at, office.uname(s.created_by) by, s.created_by = auth.uid() mine,
         (select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'by',office.uname(c.created_by),'mine',c.created_by = auth.uid(),'at',c.created_at) order by c.created_at),'[]')
            from office.share_comments c where c.share_id = s.id and c.deleted_at is null) comments,
         (select coalesce(jsonb_agg(jsonb_build_object('name',office.uname(mn.user_id),'done',coalesce(h.done,false),'gone',h.deleted_at is not null,'at',mn.created_at) order by mn.created_at),'[]')
            from office.share_mentions mn left join office.home_items h on h.id = mn.todo_id where mn.share_id = s.id) mentions
       from office.share_items s
       where s.deleted_at is null and office.share_ok(s.id, s.part, s.created_by)
       order by s.created_at desc limit least(greatest(p_limit,1),200)) x),
    'used', (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects),
    'me', jsonb_build_object('part', (select m.part from office.members m where m.user_id = auth.uid()), 'all', office.see_all(auth.uid()), 'admin', office.is_admin()),
    'parts', to_jsonb(office.parts()),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'part',m.part) order by m.display_name),'[]')
               from office.members m join public.qms_users u on u.user_id = m.user_id and u.active and u.role in ('admin','production')
               where coalesce(btrim(m.display_name),'') <> ''));
end $function$;

-- 현황판 첫 화면의 공유함 머리글도 같은 보기 규칙 (원본 함수에서 그 줄만 바꿈)
do $$ declare d text;
begin
  select pg_get_functiondef('public.office_home_status()'::regprocedure) into d;
  if position('from office.share_items where deleted_at is null order by created_at desc limit 30' in d) = 0 then
    raise exception 'office_home_status 원본이 예상과 다름 - 중단';
  end if;
  d := replace(d, 'from office.share_items where deleted_at is null order by created_at desc limit 30',
                  'from office.share_items where deleted_at is null and office.share_ok(id, part, created_by) order by created_at desc limit 30');
  execute d;
end $$;

create or replace function public.office_share_comment_save(p jsonb) returns jsonb
language plpgsql security definer set search_path='' set "TimeZone" to 'Asia/Seoul' as $function$
declare s office.share_items; v_body text := left(btrim(coalesce(p->>'body','')),1000); v_id bigint; v_m jsonb;
begin
  perform office.guard();
  if v_body = '' then raise exception 'EMPTY'; end if;
  select * into s from office.share_items where id = (p->>'share_id')::bigint and deleted_at is null;
  if s.id is null or not office.share_ok(s.id, s.part, s.created_by) then raise exception 'NOT_FOUND'; end if;
  insert into office.share_comments(share_id, body) values (s.id, v_body) returning id into v_id;
  v_m := office.share_mention(s.id, v_id, v_body);
  return jsonb_build_object('id', v_id, 'mentions', v_m);
end $function$;

create or replace function public.office_share_comment_delete(p_id bigint, p_restore boolean default false) returns void
language plpgsql security definer set search_path='' as $function$
begin
  perform office.guard();
  update office.share_comments set deleted_at = case when p_restore then null else now() end
  where id = p_id and (created_by = auth.uid() or office.is_admin());
  if not found then raise exception 'NOT_FOUND'; end if;
end $function$;

-- 대표만: 사람별 이름·파트·전체 보기 정하기
create or replace function public.office_part_members() returns jsonb
language plpgsql stable security definer set search_path='' as $function$
begin
  perform office.guard();
  if not office.is_admin() then raise exception 'Unauthorized' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',u.user_id,'name',m.display_name,'login',split_part(a.email,'@',1),
            'part',m.part,'all',office.see_all(u.user_id),'admin',u.role='admin') order by u.role, m.display_name nulls last),'[]')
          from public.qms_users u left join office.members m on m.user_id = u.user_id left join auth.users a on a.id = u.user_id
          where u.active and u.role in ('admin','production'));
end $function$;

create or replace function public.office_part_member_save(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $function$
declare v_uid uuid := (p->>'user_id')::uuid; v_part text := nullif(p->>'part',''); v_name text := nullif(btrim(coalesce(p->>'name','')),'');
begin
  perform office.guard();
  if not office.is_admin() then raise exception 'Unauthorized' using errcode='42501'; end if;
  if not exists(select 1 from public.qms_users u where u.user_id = v_uid and u.active and u.role in ('admin','production')) then raise exception 'NOT_FOUND'; end if;
  if v_part is not null and not (v_part = any(office.parts())) then raise exception 'BAD_PART'; end if;
  insert into office.members(user_id, display_name, part, see_all)
  values (v_uid, coalesce(v_name, office.uname(v_uid)), v_part, coalesce((p->>'all')::boolean,false))
  on conflict (user_id) do update set
    display_name = coalesce(v_name, office.members.display_name),
    part = v_part, see_all = coalesce((p->>'all')::boolean, office.members.see_all), updated_at = now();
  perform office.log('member', null, 'PART', p);
  return jsonb_build_object('ok', true);
end $function$;

revoke all on function office.parts(), office.see_all(uuid), office.share_ok(bigint,text,uuid), office.share_mention(bigint,bigint,text) from public, anon;
revoke all on function public.office_share_comment_save(jsonb), public.office_share_comment_delete(bigint,boolean),
  public.office_part_members(), public.office_part_member_save(jsonb) from public, anon;
grant execute on function public.office_share_comment_save(jsonb), public.office_share_comment_delete(bigint,boolean),
  public.office_part_members(), public.office_part_member_save(jsonb) to authenticated;
