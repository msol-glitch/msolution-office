-- M-INSIGHT 시범 보완 — 2026-12-18 대표 지시 "협력사 이름을 아O프라텍 이런 식으로"
-- 바꾸는 것: 12/18 새로 만든 M-INSIGHT 함수만(기존 표·함수·데이터 손대지 않음)
--  1) office.insight_suppliers() 새로: 기존 기록의 협력사 칸 + 자재 기준정보 협력사 + 글에서 확인된 다른 표기
--  2) office.insight_mask 에 협력사 가리기 추가(두 번째 글자 → O). 두 글자 이름·영문 이름은 낱말 경계에서만
--  3) public.office_insight_extract 가 협력사 사전을 넘기고 mask_supplier:true 를 돌려줌

create or replace function office.insight_suppliers()
returns text[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(n order by length(n) desc, n), '{}') from (
    select distinct btrim(x) n from (
      select source_data->>'supplier' x from qms.material_master
      union all select supplier from qms.supplier_notices
      union all select supplier from qms.shopfloor_events
      union all select supplier from qms.incoming_inspections
      union all select supplier from qms.line_defects
      union all select supplier from qms.incoming_ppm_official
      union all select supplier from public.qms_materials
      union all select supplier from public.qms_material_lots
      union all select supplier_name from public.quality_cases
      -- 글에 다른 표기로 나온 것(대표 확인 협력사 포함)
      union all select unnest(array['신한이앤지','GIA','아성','송학산업','송학','에스엠'])
    ) s where x is not null and length(btrim(x)) >= 2 and btrim(x) !~ '^서연'
      and btrim(x) not in ('모트라스','현대모비스','모비스','현대자동차','기아자동차','기아','KMC','HMC')
  ) t
$$;

-- 기존 3인자 insight_mask 는 그대로 둠(되돌리기용)
create or replace function office.insight_mask(t text, names text[], cust boolean, sups text[])
returns text language plpgsql immutable set search_path to '' as $$
declare i int; c text; m text;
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
  foreach c in array coalesce(sups,'{}') loop
    m := substr(c,1,1) || 'O' || substr(c,3);
    if length(c) <= 2 or c ~ '^[A-Za-z0-9]+$' then
      -- 짧은 이름은 다른 낱말 속 글자를 잘못 가리지 않도록 앞뒤가 끊긴 곳에서만(뒤에 조사는 허용)
      t := regexp_replace(t, '(^|[^가-힣A-Za-z0-9])' || regexp_replace(c,'([^가-힣A-Za-z0-9])','\\\1','g')
             || '(?=$|[^가-힣A-Za-z0-9]|은|는|이|가|을|를|에|의|도|와|과|로|측|쪽)', '\1' || m, 'g');
    else
      t := replace(t, c, m);
    end if;
  end loop;
  t := regexp_replace(t, '[가-힣]{2,4}(\s?)(대표이사|대표|이사|부장|차장|과장|대리|주임|사원|반장|조장|책임|선임|수석|팀장|사장|상무|전무|님)', '○○\1\2', 'g');
  t := regexp_replace(t, '01[0-9]-?[0-9]{3,4}-?[0-9]{4}', '(전화번호)', 'g');
  return t;
end $$;
revoke all on function office.insight_suppliers() from public, anon, authenticated;
revoke all on function office.insight_mask(text, text[], boolean, text[]) from public, anon, authenticated;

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
  v_sups text[] := office.insight_suppliers();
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
      'text', office.insight_mask(e.raw_text, v_names, v_cust, v_sups),
      'desc', office.insight_mask(e.normalized_description, v_names, v_cust, v_sups),
      'opinion', office.insight_mask(e.our_opinion, v_names, v_cust, v_sups),
      'tags', to_jsonb(e.tags),
      'case_no', e.case_id,
      'photos', (select count(*) from qms.shopfloor_event_photos ph where ph.event_id = e.id),
      'notes', (select coalesce(jsonb_agg(office.insight_mask(n.note, v_names, v_cust, v_sups) order by n.created_at),'[]')
                from qms.history_notes n where n.event_id = e.id and n.hidden_at is null and n.replaced_by is null)
    ) order by e.occurred_at), '[]'),
    (select coalesce(jsonb_agg(jsonb_build_object('case_no',c.id,'title',office.insight_mask(c.title, v_names, v_cust, v_sups),'line',c.line_name,'vehicle',c.vehicle,'status',c.status,
        'first',to_char(c.first_at,'YYYY-MM-DD'),'last',to_char(c.last_at,'YYYY-MM-DD'),'recur',c.recur_count) order by c.id),'[]')
       from qms.shopfloor_cases c where c.id in (select case_id from ev where case_id is not null)),
    (select coalesce(jsonb_agg(jsonb_build_object('no',v.event_id,'item',v.item,'unit',v.unit,'low',v.lower_limit,'high',v.upper_limit,'nominal',v.nominal,'value',v.value,'judge',v.judge) order by v.event_id, v.id),'[]')
       from qms.safety_check_values v where v.event_id in (select id from ev))
  into v_ev, v_cases, v_chk
  from ev e;

  return jsonb_build_object('mode', v_mode, 'from', v_from, 'to', v_to, 'line', v_line, 'vehicle', v_veh,
    'mask_customer', v_cust, 'mask_supplier', true, 'events', v_ev, 'cases', v_cases, 'checks', v_chk,
    'counts', jsonb_build_object('events', jsonb_array_length(v_ev), 'cases', jsonb_array_length(v_cases), 'checks', jsonb_array_length(v_chk)),
    'excluded', jsonb_build_array('작성자 계정','사진 파일 위치','AI 초안 원문','시험(TEST) 기록'));
end $$;
revoke all on function public.office_insight_extract(jsonb) from public, anon;
grant execute on function public.office_insight_extract(jsonb) to authenticated;

-- 되돌리기: 2026-12-18_insight_quality_pilot.sql 의 insight_mask(3인자)·office_insight_extract 를 다시 실행하고
-- drop function office.insight_mask(text, text[], boolean, text[]); drop function office.insight_suppliers();
