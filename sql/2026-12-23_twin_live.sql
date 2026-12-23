-- 2026-12-23 대표 승인: 공장 트윈(center.html)의 안전·품질 칸이 읽는 자료. 읽기 전용 함수 하나 추가만, 기존 표·기록 변경 없음
create or replace function public.office_twin_live()
returns jsonb language plpgsql stable security definer
set search_path = '' set "TimeZone" = 'Asia/Seoul'
as $fn$
begin
  perform office.guard();
  return (select t.j::jsonb from (
with d as (select (now() at time zone 'Asia/Seoul')::date t),
ln as (select code,coalesce(dc_line,tbm_line) n,team,head_plan h from safety.line_map),
tb as (select t.*,(coalesce(t.start_at,t.rec_at) at time zone 'Asia/Seoul') k from safety.tbm t),
pt as (select p.*,(p.checked_at at time zone 'Asia/Seoul') k from safety.patrol p)
select json_build_object('at',now(),'wd',(select to_char(max(k),'YYYY-MM-DD') from tb where status in('완료','진행중')),
'wt',(select json_agg(x) from (select line_code c,status s,attend a,extract(epoch from coalesce(start_at,rec_at))::bigint b,extract(epoch from end_at)::bigint e from tb where k::date=(select max(k::date) from tb where status in('완료','진행중')) order by coalesce(start_at,rec_at)) x),
'wp',(select json_agg(x) from (select team t,kind k,extract(epoch from checked_at)::bigint b from pt where k::date=(select max(k::date) from tb where status in('완료','진행중')) order by checked_at) x),'day',(select t from d),
'sync',(select max(at) from safety.sync_log),
'lines',(select json_agg(json_build_object('c',l.code,'n',l.n,'t',l.team,'h',l.h,
 'td',(select json_build_object('k',to_char(b.k,'HH24:MI'),'m',b.minutes,'a',b.attend,'s',b.status) from tb b,d where b.line_code=l.code and b.k::date=d.t order by b.k desc limit 1),
 'last',(select to_char(max(b.k),'YYYY-MM-DD HH24:MI') from tb b where b.line_code=l.code),
 'n7',(select count(distinct b.k::date) from tb b,d where b.line_code=l.code and b.k::date>d.t-7 and b.status='완료')) order by l.team,l.code) from ln l),
'pat',(select json_agg(x) from (select team t,kind k,count(*) filter (where p.k::date=d.t) td,count(*) filter (where p.k::date>d.t-7) n7,count(*) n,sum(bad_cnt) bad,to_char(max(p.k),'YYYY-MM-DD HH24:MI') last from pt p,d group by team,kind order by team,kind) x),
'hz',(select json_agg(x) from (select h.no,to_char(h.reported_at at time zone 'Asia/Seoul','YYYY-MM-DD HH24:MI') k,h.team t,h.place p,left(h.body,160) b,h.photo_count ph,(select a.status from safety.actions a where a.kind='위험제보' and a.team=h.team and a.found_at=h.reported_at limit 1) st from safety.hazards h order by h.reported_at desc limit 40) x),
'act',(select json_agg(x) from (select to_char(a.found_at at time zone 'Asia/Seoul','YYYY-MM-DD') k,a.team t,a.kind d,left(a.label,80) l,left(a.note,120) n,left(a.action,120) a,a.status s from safety.actions a where a.kind<>'위험제보' order by a.found_at desc limit 40) x),
'rb',(select json_agg(x) from (select no,sec s,left(hazard,120) h,left(measure,110) m,left(reduce,130) r,cur_score c,after_score f,done_date d from safety.risk_base order by cur_score desc,no) x),
'rbn',(select json_agg(x) from (select sec s,count(*) n,max(cur_score) mx from safety.risk_base group by sec order by max(cur_score) desc,sec) x),
'rk',(select json_agg(x) from (select no,to_char(reg_at at time zone 'Asia/Seoul','YYYY-MM-DD') k,team t,left(hazard,110) h,cur_risk c,after_risk f,confirm s from safety.risk order by reg_at desc limit 40) x),
'ev',(select json_agg(x) from (select src_id i,to_char(at_ at time zone 'Asia/Seoul','YYYY-MM-DD HH24:MI') k,team t,line l,domain d,kind y,sub m,left(title,220) b,left(detail,160) e,status s,photo_n p from twin.ledger where not test and src='qms.shopfloor_events' and at_>now()-interval '180 days' order by at_ desc limit 250) x)) j
  ) t);
end $fn$;
revoke all on function public.office_twin_live() from public, anon;
grant execute on function public.office_twin_live() to authenticated;
