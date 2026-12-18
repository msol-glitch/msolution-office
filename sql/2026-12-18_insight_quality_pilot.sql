-- M-INSIGHT AI 시범(품질 현장 기록) — 2026-12-18
-- 추가만 함: 새 표 1개(office.insight_runs), 새 함수 5개. 기존 표·함수·데이터는 건드리지 않음.
-- 되돌리기: 맨 아래 주석의 drop 문.

create table if not exists office.insight_runs(
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  mode text not null,
  cond jsonb not null default '{}'::jsonb,
  rows_n integer,
  bytes_n integer,
  data_hash text,
  ai_name text,
  result_text text,
  result_at timestamptz,
  board_src text,
  hidden_at timestamptz
);
alter table office.insight_runs enable row level security;
revoke all on office.insight_runs from public, anon, authenticated;
comment on table office.insight_runs is 'M-INSIGHT AI: 내보낸 조건·건수와 붙여 넣은 AI 결과만 저장(원본 데이터는 저장하지 않음). 대표 전용.';

-- 가릴 사람 이름 사전: 기존 기록에 이름으로 적힌 값들(긴 이름부터)
create or replace function office.insight_names()
returns text[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(n order by length(n) desc, n), '{}') from (
    select distinct split_part(btrim(x),' ',1) n from (
      select display_name x from office.members
      union all select leader from safety.tbm
      union all select inspector from safety.patrol
      union all select inspector from safety.actions
      union all select action_by from safety.actions
      union all select directive_person from qms.shopfloor_events
    ) s where x is not null
      and split_part(btrim(x),' ',1) ~ '^[가-힣]{2,4}$'
      and split_part(btrim(x),' ',1) not in ('대표','대표이사','이사','부장','차장','과장','대리','주임','사원','반장','조장','책임','선임','팀장','관리자','담당자','작업자','현장','품질','생산','안전')
  ) t
$$;

-- 글자 가리기: 사전 이름 → 작업자A.., 고객사 이름 → 고객사, '이름 + 직함' 꼴 → ○○ 직함
create or replace function office.insight_mask(t text, names text[], cust boolean)
returns text language plpgsql immutable set search_path to '' as $$
declare i int; c text;
begin
  if t is null or t = '' then return t; end if;
  for i in 1 .. coalesce(array_length(names,1),0) loop
    t := replace(t, names[i], '작업자' || chr(64 + ((i-1) % 26) + 1) || case when i > 26 then ((i-1)/26)::text else '' end);
  end loop;
  if cust then
    foreach c in array array['서연오토비전','서연이화','서연','모트라스','현대모비스','모비스','현대자동차','기아자동차','기아','KMC','HMC'] loop
      t := replace(t, c, '고객사');
    end loop;
  end if;
  t := regexp_replace(t, '[가-힣]{2,4}(\s?)(대표이사|대표|이사|부장|차장|과장|대리|주임|사원|반장|조장|책임|선임|수석|팀장|사장|상무|전무|님)', '○○\1\2', 'g');
  t := regexp_replace(t, '01[0-9]-?[0-9]{3,4}-?[0-9]{4}', '(전화번호)', 'g');
  return t;
end $$;

-- 화면 첫 불러오기: 권한 확인 + 데이터 연동 현황(실시간 건수) + 지난 분석 이력
create or replace function public.office_insight_meta()
returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Asia/Seoul' as $$
begin
  perform office.guard();
  if not office.is_admin() then raise exception 'Unauthorized' using errcode='42501'; end if;
  return jsonb_build_object(
    'now', now(),
    'sources', jsonb_build_array(
      (select jsonb_build_object('key','sf','name','품질 현장 기록','n',count(*),'from',min(occurred_at)::date,'to',max(occurred_at)::date) from qms.shopfloor_events where record_kind='NORMAL'),
      (select jsonb_build_object('key','case','name','반복 이슈','n',count(*)) from qms.shopfloor_cases),
      (select jsonb_build_object('key','chk','name','안전부품 측정값','n',count(*),'from',min(created_at)::date,'to',max(created_at)::date) from qms.safety_check_values),
      (select jsonb_build_object('key','note','name','현장 기록 메모','n',count(*)) from qms.history_notes where hidden_at is null),
      (select jsonb_build_object('key','tbm','name','TBM','n',count(*),'from',min(start_at)::date,'to',max(start_at)::date) from safety.tbm),
      (select jsonb_build_object('key','patrol','name','순찰·5S','n',count(*),'from',min(checked_at)::date,'to',max(checked_at)::date) from safety.patrol)
    ),
    'lines', (select coalesce(jsonb_agg(distinct line_name),'[]') from qms.shopfloor_events where record_kind='NORMAL' and line_name is not null),
    'vehicles', (select coalesce(jsonb_agg(distinct vehicle),'[]') from qms.shopfloor_events where record_kind='NORMAL' and vehicle is not null),
    'cats', (select coalesce(jsonb_agg(distinct event_category),'[]') from qms.shopfloor_events where record_kind='NORMAL' and event_category is not null),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'at',r.created_at,'mode',r.mode,'cond',r.cond,'rows',r.rows_n,'bytes',r.bytes_n,'hash',r.data_hash,'ai',r.ai_name,'result',r.result_text,'result_at',r.result_at,'board',r.board_src) order by r.id desc),'[]')
             from (select * from office.insight_runs where hidden_at is null order by id desc limit 50) r)
  );
end $$;

-- 데이터 뽑기(읽기만): 품질 현장 기록 + 메모 + 반복 이슈 + 안전부품 측정값, 가림 처리 후 돌려줌
create or replace function public.office_insight_extract(p jsonb)
returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Asia/Seoul' as $$
declare
  v_from date := coalesce(nullif(p->>'from','')::date, (now() - interval '29 days')::date);
  v_to   date := coalesce(nullif(p->>'to','')::date, now()::date);
  v_line text := nullif(p->>'line','');
  v_veh  text := nullif(p->>'vehicle','');
  v_mode text := coalesce(p->>'mode','quality');
  v_cust boolean := coalesce((p->>'mask_customer')::boolean, true);
  v_names text[] := office.insight_names();
  v_ev jsonb; v_cases jsonb; v_chk jsonb;
begin
  perform office.guard();
  if not office.is_admin() then raise exception 'Unauthorized' using errcode='42501'; end if;
  if v_mode not in ('quality','change','free') then raise exception 'MODE_NOT_LINKED' using errcode='22023'; end if;
  if v_to < v_from or v_to - v_from > 366 then raise exception 'BAD_RANGE' using errcode='22023'; end if;

  with ev as (
    select e.* from qms.shopfloor_events e
    where e.record_kind='NORMAL'
      and e.occurred_at >= v_from and e.occurred_at < v_to + 1
      and (v_line is null or e.line_name = v_line)
      and (v_veh is null or e.vehicle = v_veh)
      and (v_mode <> 'change' or e.four_m is not null or e.event_category like '변동점%')
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'no', e.id,
      'at', to_char(e.occurred_at,'YYYY-MM-DD HH24:MI'),
      'kind', e.event_category,
      'line', e.line_name,
      'vehicle', e.vehicle,
      'four_m', e.four_m,
      'directive', e.directive_by,
      'text', office.insight_mask(e.raw_text, v_names, v_cust),
      'desc', office.insight_mask(e.normalized_description, v_names, v_cust),
      'opinion', office.insight_mask(e.our_opinion, v_names, v_cust),
      'tags', to_jsonb(e.tags),
      'case_no', e.case_id,
      'photos', (select count(*) from qms.shopfloor_event_photos ph where ph.event_id = e.id),
      'notes', (select coalesce(jsonb_agg(office.insight_mask(n.note, v_names, v_cust) order by n.created_at),'[]')
                from qms.history_notes n where n.event_id = e.id and n.hidden_at is null and n.replaced_by is null)
    ) order by e.occurred_at), '[]'),
    (select coalesce(jsonb_agg(jsonb_build_object('case_no',c.id,'title',office.insight_mask(c.title, v_names, v_cust),'line',c.line_name,'vehicle',c.vehicle,'status',c.status,
        'first',to_char(c.first_at,'YYYY-MM-DD'),'last',to_char(c.last_at,'YYYY-MM-DD'),'recur',c.recur_count) order by c.id),'[]')
       from qms.shopfloor_cases c where c.id in (select case_id from ev where case_id is not null)),
    (select coalesce(jsonb_agg(jsonb_build_object('no',v.event_id,'item',v.item,'unit',v.unit,'low',v.lower_limit,'high',v.upper_limit,'nominal',v.nominal,'value',v.value,'judge',v.judge) order by v.event_id, v.id),'[]')
       from qms.safety_check_values v where v.event_id in (select id from ev))
  into v_ev, v_cases, v_chk
  from ev e;

  return jsonb_build_object('mode', v_mode, 'from', v_from, 'to', v_to, 'line', v_line, 'vehicle', v_veh,
    'mask_customer', v_cust, 'events', v_ev, 'cases', v_cases, 'checks', v_chk,
    'counts', jsonb_build_object('events', jsonb_array_length(v_ev), 'cases', jsonb_array_length(v_cases), 'checks', jsonb_array_length(v_chk)),
    'excluded', jsonb_build_array('작성자 계정','사진 파일 위치','AI 초안 원문','시험(TEST) 기록'));
end $$;

-- 분석 이력 저장: 내보낼 때 한 줄 만들고, AI 결과를 붙여 넣거나 칸반에 올리면 같은 줄을 고침
create or replace function public.office_insight_run_save(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path to '' set "TimeZone" to 'Asia/Seoul' as $$
declare v_id bigint := nullif(p->>'id','')::bigint;
begin
  perform office.guard();
  if not office.is_admin() then raise exception 'Unauthorized' using errcode='42501'; end if;
  if v_id is null then
    insert into office.insight_runs(mode, cond, rows_n, bytes_n, data_hash)
    values (left(coalesce(p->>'mode','quality'),20), coalesce(p->'cond','{}'::jsonb), nullif(p->>'rows','')::int, nullif(p->>'bytes','')::int, left(p->>'hash',80))
    returning id into v_id;
  else
    update office.insight_runs set
      ai_name = case when p ? 'ai' then left(p->>'ai',20) else ai_name end,
      result_text = case when p ? 'result' then left(p->>'result',200000) else result_text end,
      result_at = case when p ? 'result' then now() else result_at end,
      board_src = case when p ? 'board' then left(p->>'board',80) else board_src end,
      hidden_at = case when coalesce((p->>'hide')::boolean,false) then now() else hidden_at end
    where id = v_id;
    if not found then raise exception 'NOT_FOUND' using errcode='P0002'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

revoke all on function office.insight_names() from public, anon, authenticated;
revoke all on function office.insight_mask(text, text[], boolean) from public, anon, authenticated;
revoke all on function public.office_insight_meta() from public, anon;
revoke all on function public.office_insight_extract(jsonb) from public, anon;
revoke all on function public.office_insight_run_save(jsonb) from public, anon;
grant execute on function public.office_insight_meta() to authenticated;
grant execute on function public.office_insight_extract(jsonb) to authenticated;
grant execute on function public.office_insight_run_save(jsonb) to authenticated;

-- 되돌리기:
-- drop function public.office_insight_run_save(jsonb); drop function public.office_insight_extract(jsonb); drop function public.office_insight_meta();
-- drop function office.insight_mask(text, text[], boolean); drop function office.insight_names(); drop table office.insight_runs;
