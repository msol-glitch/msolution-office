-- 2026-12-19 대표 요청: 위험제보·순회 지적을 공장 그림에 위험 표시로 (현황판 홈 '공장' 칸, 트윈)
-- 더하기만 함: safety.hazards 에 pos 칸 추가(비어 있음), 읽기 전용 함수 하나 추가. 기존 기록은 바꾸지 않음.
-- pos = 안전통합 제보 화면에서 누른 자리. "x,y" (공장 배치도 936×487 틀 기준 0~1 비율). 안전통합·수신 창구가 바뀌기 전까지는 늘 비어 있음.

alter table safety.hazards add column if not exists pos text;

-- 아직 끝나지 않은 위험 건만:
--  위험제보: 조치 줄([H-..])이 있으면 그 조치가 '완료'가 아닐 때, 조치 줄이 없으면 '종결'·'반려' 기록이 없을 때 (최근 60일)
--  순회점검·3정5행 등: 조치 목록에서 '완료'가 아닌 것
create or replace function public.office_home_hazards()
returns jsonb language plpgsql stable security definer
set search_path = '' set "TimeZone" = 'Asia/Seoul'
as $$
begin
  perform office.guard();
  return coalesce((
    select jsonb_agg(x order by x->>'at' desc) from (
      select jsonb_build_object('k','hz','no',h.no,'at',h.reported_at,'team',h.team,'place',h.place,'pos',h.pos,
               'text',left(coalesce(nullif(h.translated,''),h.body),120),
               'st',case when a.akey is not null then '개선 중' else '검토 중' end,
               'due',substring(a.note from '기한 (\d{4}-\d{2}-\d{2})')) x
        from safety.hazards h
        left join lateral (select a.akey,a.status,a.note from safety.actions a
                            where a.kind='위험제보' and a.label like '['||h.no||']%' order by a.found_at desc limit 1) a on true
       where (a.akey is not null and a.status is distinct from '완료')
          or (a.akey is null and h.reported_at > now() - interval '60 days'
              and not exists (select 1 from safety.hazard_logs l where l.no=h.no and l.op in ('종결','반려')))
      union all
      select jsonb_build_object('k','pt','no',a.akey,'at',a.found_at,'team',a.team,'place',null,'pos',null,
               'text',left(coalesce(nullif(a.note,''),a.label),120),'st',coalesce(a.status,'미조치'),'kind',a.kind,
               'due',substring(a.note from '기한 (\d{4}-\d{2}-\d{2})'))
        from safety.actions a
       where a.kind is distinct from '위험제보' and a.status is distinct from '완료'
    ) s), '[]'::jsonb);
end $$;

revoke all on function public.office_home_hazards() from public, anon;
grant execute on function public.office_home_hazards() to authenticated;
