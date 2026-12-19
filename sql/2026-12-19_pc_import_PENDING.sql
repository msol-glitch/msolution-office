-- 2026-12-19 현황판 PC 일괄 등록 → 이력데이터센터 (대표 승인 후에만 실행. 아직 실행 안 함)
-- 하는 일: 함수 2개만 새로 더함. 표·칸·기존 기록·핸드폰 화면은 바꾸지 않음.
--  1) qms_pc_import   : 현황판 사용자(office.members = 대표·이성희)만, 기록 한 건 만들기
--                       source_type 'import'(이미 허용된 값), 본문 앞에 "[PC저장]", 발생 일시·차종·라인·유형을 칸으로,
--                       사진 지문(SHA-256)과 파일 이름은 source_ref 에 보관(겹침 확인용)
--     사진·메모는 기존 qms_history_attach 를 그대로 씀 (핸드폰과 같은 길)
--     link_to(기존 기록 번호)를 주면 그 기록과 같은 사건으로 묶고 '반복 발생'으로 셈 (사건 반복 횟수 +1, 최근 발생일 갱신)
--     link_to 가 없으면 이력센터의 기존 자동 묶기 규칙(같은 라인·차종, 180일 안, 겹치는 낱말 2개 이상 → 재발)이 그대로 적용됨
--  2) qms_pc_dupcheck : 읽기만. 올리기 전에 건마다 ①같은 사진(지문)이 이미 PC로 올라갔는지
--                       ②같은 라인·차종에서 ±30분 안에 기록이 있는지 ③비슷한 기록(이력센터가 재발 묶기에 쓰는 낱말 기준, 겹치는 낱말 2개 이상, ±180일)

create or replace function public.qms_pc_import(p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare r text:=public.qms__role(); v_id bigint; t text:=btrim(coalesce(p->>'text',''));
  v_at timestamptz; cat text:=nullif(btrim(coalesce(p->>'event_category','')),''); fm text:=nullif(btrim(coalesce(p->>'four_m','')),'');
  veh text:=nullif(btrim(coalesce(p->>'vehicle','')),''); ln text:=nullif(btrim(coalesce(p->>'line_name','')),'');
  hs jsonb:=coalesce(p->'hashes','[]'::jsonb); fs jsonb:=coalesce(p->'files','[]'::jsonb);
  lk bigint:=nullif(p->>'link_to','')::bigint; tgt qms.shopfloor_events; cid bigint;
begin
  if r is null or r not in ('admin','quality','production') then raise exception 'Unauthorized'; end if;
  if not exists(select 1 from office.members m where m.user_id=auth.uid()) then raise exception 'PC 등록은 현황판 사용자만 할 수 있습니다'; end if;
  if char_length(t)<2 or char_length(t)>4900 then raise exception '내용을 확인하세요'; end if;
  v_at := coalesce(nullif(p->>'occurred_at','')::timestamptz, now());
  if v_at > now()+interval '10 minutes' or v_at < now()-interval '3 years' then raise exception '발생 일시가 올바르지 않습니다'; end if;
  if cat is not null and cat not in ('불량','경험·노하우','변동점(4M)','기타','변동점·T/O','설비이상','자재이상','미분류') then raise exception '유형이 올바르지 않습니다'; end if;
  if fm is not null and fm not in ('사람','설비','자재','방법') then raise exception '4M은 사람·설비·자재·방법 중 하나'; end if;
  if char_length(coalesce(veh,''))>100 or char_length(coalesce(ln,''))>50 then raise exception '차종·라인 이름이 너무 깁니다'; end if;
  if jsonb_typeof(hs)<>'array' or jsonb_array_length(hs)>30 or jsonb_typeof(fs)<>'array' or jsonb_array_length(fs)>30 then raise exception '사진 정보가 올바르지 않습니다'; end if;
  if lk is not null then  -- 기존 기록과 같은 사건으로 묶기 (자동 묶기 트리거와 같은 모양으로 남김)
    select * into tgt from qms.shopfloor_events where id=lk and status<>'void' and record_kind='NORMAL';
    if tgt.id is null then raise exception '붙일 기록을 찾을 수 없습니다'; end if;
    cid := tgt.case_id;
    if cid is null then
      insert into qms.shopfloor_cases(title,line_name,vehicle,first_at,last_at)
        values(left(coalesce(tgt.normalized_title,tgt.raw_text),80),tgt.line_name,tgt.vehicle,tgt.occurred_at,tgt.occurred_at) returning id into cid;
      update qms.shopfloor_events set case_id=cid, case_link=jsonb_build_object('role','최초') where id=tgt.id;
    end if;
    veh := coalesce(veh,tgt.vehicle); ln := coalesce(ln,tgt.line_name);
  end if;
  insert into qms.shopfloor_events(raw_text,occurred_at,vehicle,line_name,event_category,four_m,created_by,source_type,status,source_ref,case_id,case_link,tags)
  values('[PC저장] '||t, v_at, veh, ln, cat, fm, auth.uid(), 'import', 'draft',
         jsonb_build_object('via','현황판 PC','hashes',hs,'files',fs), cid,
         case when cid is not null then jsonb_build_object('role','재발','auto',false,'with',lk,'by','PC') end,
         case when cid is not null then array['재발'] end)
  returning id into v_id;
  if cid is not null then
    update qms.shopfloor_cases set first_at=least(first_at,v_at), last_at=greatest(last_at,v_at), recur_count=recur_count+1, status='진행중', closed_at=null where id=cid;
  end if;
  insert into qms.audit_log(entity,entity_id,action,after_data,actor)
    values('shopfloor_events',v_id::text,'PC_IMPORT',jsonb_build_object('occurred_at',v_at,'vehicle',veh,'line_name',ln,'photos',jsonb_array_length(hs),'link_to',lk,'case_id',cid),auth.uid());
  return jsonb_build_object('id',v_id,'case_id',(select case_id from qms.shopfloor_events where id=v_id),
    'recur',(select c.recur_count from qms.shopfloor_cases c join qms.shopfloor_events e on e.case_id=c.id where e.id=v_id));
end $$;

create or replace function public.qms_pc_dupcheck(p jsonb) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare r text:=public.qms__role(); it jsonb; res jsonb:='[]'; k text[]; hs text[]; v_at timestamptz; ln text; veh text;
  j_same jsonb; j_near jsonb; j_sim jsonb;
begin
  if r is null or r not in ('admin','quality','production') then raise exception 'Unauthorized'; end if;
  if not exists(select 1 from office.members m where m.user_id=auth.uid()) then raise exception 'PC 등록은 현황판 사용자만 할 수 있습니다'; end if;
  if jsonb_array_length(coalesce(p->'items','[]'::jsonb))>100 then raise exception '한 번에 100건까지'; end if;
  for it in select * from jsonb_array_elements(coalesce(p->'items','[]'::jsonb)) loop
    hs := array(select jsonb_array_elements_text(coalesce(it->'hashes','[]'::jsonb)));
    v_at := coalesce(nullif(it->>'at','')::timestamptz, now());
    ln := nullif(btrim(coalesce(it->>'line','')),''); veh := nullif(btrim(coalesce(it->>'vehicle','')),'');
    -- ① 같은 사진이 이미 PC로 올라감
    select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'at',e.occurred_at,'title',left(coalesce(e.normalized_title,e.raw_text),80))),'[]'::jsonb) into j_same
      from qms.shopfloor_events e
     where e.status<>'void' and e.source_type='import' and e.source_ref ? 'hashes' and coalesce(array_length(hs,1),0)>0
       and exists(select 1 from jsonb_array_elements_text(e.source_ref->'hashes') h where h = any(hs));
    -- ② 같은 라인·차종, ±30분 안 기록
    select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'at',e.occurred_at,'line',e.line_name,'title',left(coalesce(e.normalized_title,e.raw_text),80))),'[]'::jsonb) into j_near
      from (select * from qms.shopfloor_events e where e.status<>'void' and e.record_kind='NORMAL'
              and (ln is not null and e.line_name=ln or veh is not null and e.vehicle=veh)
              and e.occurred_at between v_at-interval '30 minutes' and v_at+interval '30 minutes'
            order by abs(extract(epoch from e.occurred_at-v_at)) limit 3) e;
    -- ③ 비슷한 기록 (재발 묶기와 같은 낱말 기준)
    k := qms.sf_keys(coalesce(it->>'text',''));
    select coalesce(jsonb_agg(x),'[]'::jsonb) into j_sim from (
      select jsonb_build_object('id',e.id,'at',e.occurred_at,'line',e.line_name,'vehicle',e.vehicle,'case_id',e.case_id,
             'recur',(select c.recur_count from qms.shopfloor_cases c where c.id=e.case_id),
             'title',left(coalesce(e.normalized_title,e.raw_text),80),'words',to_jsonb(w.shared)) x
        from qms.shopfloor_events e
        cross join lateral (select array_agg(kk) shared from unnest(qms.sf_keys(coalesce(e.raw_text,'')||' '||coalesce(e.normalized_title,'')||' '||coalesce(e.symptom,''))) kk where kk = any(k)) w
       where e.status<>'void' and e.record_kind='NORMAL' and coalesce(array_length(w.shared,1),0)>=2
         and (ln is null and veh is null or e.line_name=ln or e.vehicle=veh)
         and e.occurred_at between v_at-interval '180 days' and v_at+interval '180 days'
       order by array_length(w.shared,1) desc, e.occurred_at desc limit 3) s;
    res := res || jsonb_build_array(jsonb_build_object('key',it->>'key','same_photo',j_same,'same_time',j_near,'similar',j_sim));
  end loop;
  return jsonb_build_object('items',res,'lines',(select coalesce(jsonb_agg(distinct line_name),'[]'::jsonb) from qms.shopfloor_events where line_name is not null and record_kind='NORMAL'));
end $$;

revoke all on function public.qms_pc_import(jsonb) from public, anon;
revoke all on function public.qms_pc_dupcheck(jsonb) from public, anon;
grant execute on function public.qms_pc_import(jsonb) to authenticated;
grant execute on function public.qms_pc_dupcheck(jsonb) to authenticated;
