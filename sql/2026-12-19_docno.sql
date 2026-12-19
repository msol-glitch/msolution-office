-- 2026-12-19 문서번호 발번 대장 (현황판 유틸) — 12/19 대표님 승인("둘 다") 후 Supabase에 적용함 (마이그레이션 office_docno_register).
-- '추가'만 합니다: 새 표 office.docno 1개, 새 함수 office_docno_list / office_docno_issue / office_docno_save.
-- 기존 표·함수·자료는 바꾸지 않습니다. (기존 오피스 앱의 문서대장 office.reg_docs 는 0건·다른 규칙(MS-GM-YYMM)이라 손대지 않음)
--
-- 번호 규칙 (12/19 대표님 승인)
--   공문·기록  : MS-부서-연도-일련번호   예) MS-QC-2026-003   (해마다 001부터, 부서별)
--   표준류     : MS-부서-번호 Rev.n      예) MS-QC-05 Rev.2   (연도 없음, 고칠 때마다 Rev만 올림)
--   원청·외부  : 원청 번호를 그대로 대장에만 기록 (우리 번호를 따로 달지 않음)
--   부서 기호  : QC 품질, SF 안전, PC 생산관리, MT 자재, AD 총무·경영
-- 한 번 나간 번호는 지우지 않고 '취소'로만 표시합니다(번호 재사용 없음, 이력 보존).

create table if not exists office.docno (
  id          bigserial primary key,
  kind        text not null check (kind in ('letter','std','ext')),  -- 공문·기록 / 표준류 / 원청·외부
  dept        text check (dept in ('QC','SF','PC','MT','AD')),
  yr          int,                 -- 공문·기록만
  seq         int,                 -- 공문: 연도·부서별 일련번호, 표준: 부서별 표준 번호
  rev         int not null default 0,
  base_no     text,                -- 표준: MS-QC-05 (개정 묶음 기준)
  docno       text not null,       -- 화면에 보이는 번호
  title       text not null,
  recipient   text,                -- 수신처 (공문)
  note        text,
  origin      text not null default 'issued' check (origin in ('issued','existing')),  -- 현황판에서 발번 / 이미 쓰던 번호 등록
  status      text not null default 'active' check (status in ('active','void')),
  void_reason text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists docno_uniq on office.docno (docno) where kind <> 'ext';
create index if not exists docno_kind_dept on office.docno (kind, dept, yr, seq);
alter table office.docno enable row level security;   -- 정책 없음: 함수로만 읽고 씀
revoke all on office.docno from public, anon, authenticated;

-- 목록 + 부서별 다음 번호 미리보기
create or replace function public.office_docno_list(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path to '' set "TimeZone" to 'Asia/Seoul' as $$
declare v_q text := btrim(coalesce(p->>'q','')); v_y int := extract(year from now())::int;
begin
  perform office.guard();
  return jsonb_build_object(
    'year', v_y,
    'me', auth.uid(), 'admin', office.is_admin(),
    'next', (select jsonb_object_agg(d, jsonb_build_object(
               'letter', format('MS-%s-%s-%s', d, v_y, lpad(((select coalesce(max(seq),0) from office.docno where kind='letter' and dept=d and yr=v_y)+1)::text,3,'0')),
               'std',    format('MS-%s-%s', d, lpad(((select coalesce(max(seq),0) from office.docno where kind='std' and dept=d)+1)::text,2,'0'))))
             from unnest(array['QC','SF','PC','MT','AD']) d),
    'bases', (select coalesce(jsonb_agg(jsonb_build_object('base',b.base_no,'rev',b.rev,'title',b.title) order by b.base_no),'[]')
              from (select distinct on (base_no) base_no, rev, title from office.docno
                    where kind='std' and status='active' order by base_no, rev desc) b),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
               'id',x.id,'kind',x.kind,'dept',x.dept,'docno',x.docno,'rev',x.rev,'base',x.base_no,'title',x.title,'recipient',x.recipient,'note',x.note,
               'origin',x.origin,'status',x.status,'void_reason',x.void_reason,'by',office.uname(x.created_by),'mine',x.created_by=auth.uid(),'at',x.created_at) order by x.created_at desc, x.id desc),'[]')
              from (select * from office.docno
                    where (v_q = '' or docno ilike '%'||v_q||'%' or title ilike '%'||v_q||'%' or coalesce(recipient,'') ilike '%'||v_q||'%')
                      and (coalesce(p->>'kind','') = '' or kind = p->>'kind')
                      and (coalesce(p->>'dept','') = '' or dept = p->>'dept')
                    order by created_at desc, id desc limit 500) x));
end $$;

-- 발번 / 기존 번호 등록 / 원청 문서 기록
--  p = {mode:'letter'|'std'|'rev'|'ext'|'existing', dept, title, recipient, note, base (rev), docno (ext/existing)}
create or replace function public.office_docno_issue(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' set "TimeZone" to 'Asia/Seoul' as $$
declare
  v_mode text := coalesce(p->>'mode',''); v_dept text := upper(btrim(coalesce(p->>'dept','')));
  v_title text := left(btrim(coalesce(p->>'title','')),200); v_rcv text := nullif(left(btrim(coalesce(p->>'recipient','')),120),'');
  v_note text := nullif(left(btrim(coalesce(p->>'note','')),500),''); v_y int := extract(year from now())::int;
  v_seq int; v_rev int := 0; v_base text; v_no text; v_kind text; v_yr int; v_id bigint; m text[];
begin
  perform office.guard();
  if length(v_title) < 2 then raise exception '제목을 두 글자 이상 적어 주세요'; end if;
  if v_mode in ('letter','std') and v_dept not in ('QC','SF','PC','MT','AD') then raise exception '부서를 골라 주세요'; end if;
  perform pg_advisory_xact_lock(hashtext('office.docno'));   -- 두 사람이 동시에 눌러도 같은 번호가 나가지 않게
  if v_mode = 'letter' then
    v_kind := 'letter'; v_yr := v_y;
    select coalesce(max(seq),0)+1 into v_seq from office.docno where kind='letter' and dept=v_dept and yr=v_y;
    v_no := format('MS-%s-%s-%s', v_dept, v_y, lpad(v_seq::text,3,'0'));
  elsif v_mode = 'std' then
    v_kind := 'std';
    select coalesce(max(seq),0)+1 into v_seq from office.docno where kind='std' and dept=v_dept;
    v_base := format('MS-%s-%s', v_dept, lpad(v_seq::text,2,'0')); v_no := v_base||' Rev.0';
  elsif v_mode = 'rev' then
    v_kind := 'std'; v_base := btrim(coalesce(p->>'base',''));
    select dept, seq into v_dept, v_seq from office.docno where kind='std' and base_no=v_base order by rev desc limit 1;
    if v_seq is null then raise exception '개정할 표준 번호를 대장에서 찾지 못했습니다'; end if;
    select coalesce(max(rev),0)+1 into v_rev from office.docno where kind='std' and base_no=v_base;
    v_no := v_base||' Rev.'||v_rev;
  elsif v_mode = 'ext' then
    v_kind := 'ext'; v_no := left(btrim(coalesce(p->>'docno','')),80);
    if v_no = '' then raise exception '원청 문서번호를 적어 주세요 (없으면 "번호 없음")'; end if;
    v_dept := nullif(v_dept,''); if v_dept is not null and v_dept not in ('QC','SF','PC','MT','AD') then v_dept := null; end if;
  elsif v_mode = 'existing' then
    -- 이미 쓰던 우리 번호를 대장에 올려 다음 번호가 이어지게 함
    v_no := upper(regexp_replace(btrim(coalesce(p->>'docno','')),'\s+',' ','g'));
    m := regexp_match(v_no, '^MS-(QC|SF|PC|MT|AD)-(20\d\d)-(\d{1,4})$');
    if m is not null then
      v_kind := 'letter'; v_dept := m[1]; v_yr := m[2]::int; v_seq := m[3]::int;
      v_no := format('MS-%s-%s-%s', v_dept, v_yr, lpad(v_seq::text,3,'0'));
    else
      m := regexp_match(v_no, '^MS-(QC|SF|PC|MT|AD)-(\d{1,3})(?: ?REV\.? ?(\d{1,3}))?$');
      if m is null then raise exception '우리 번호 모양이 아닙니다 (예: MS-QC-2026-002, MS-SF-04, MS-QC-05 Rev.2)'; end if;
      v_kind := 'std'; v_dept := m[1]; v_seq := m[2]::int; v_rev := coalesce(m[3]::int,0);
      v_base := format('MS-%s-%s', v_dept, lpad(v_seq::text,2,'0'));
      v_no := case when m[3] is null then v_base else v_base||' Rev.'||v_rev end;
    end if;
    if exists(select 1 from office.docno where docno=v_no and kind<>'ext') then raise exception '이미 대장에 있는 번호입니다: %', v_no; end if;
  else raise exception '종류를 골라 주세요'; end if;

  insert into office.docno(kind,dept,yr,seq,rev,base_no,docno,title,recipient,note,origin)
  values (v_kind,v_dept,v_yr,v_seq,v_rev,v_base,v_no,v_title,v_rcv,v_note,case when v_mode='existing' then 'existing' else 'issued' end)
  returning id into v_id;
  perform office.log('docno', v_id, 'ISSUE', jsonb_build_object('docno',v_no,'mode',v_mode,'title',v_title));
  return jsonb_build_object('id',v_id,'docno',v_no,'kind',v_kind);
end $$;

-- 제목·수신·메모 고치기, 취소(번호는 남김) — 발번한 사람 또는 대표만
create or replace function public.office_docno_save(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' set "TimeZone" to 'Asia/Seoul' as $$
declare v_id bigint := nullif(p->>'id','')::bigint; r office.docno;
begin
  perform office.guard();
  select * into r from office.docno where id = v_id;
  if r.id is null then raise exception '대장에서 찾지 못했습니다'; end if;
  if r.created_by is distinct from auth.uid() and not office.is_admin() then raise exception 'Unauthorized' using errcode='42501'; end if;
  if coalesce((p->>'void')::boolean,false) then
    if length(btrim(coalesce(p->>'reason',''))) < 2 then raise exception '취소 사유를 적어 주세요'; end if;
    update office.docno set status='void', void_reason=left(btrim(p->>'reason'),200), updated_at=now() where id=v_id;
    perform office.log('docno', v_id, 'VOID', p);
  else
    update office.docno set title=coalesce(nullif(left(btrim(coalesce(p->>'title','')),200),''),title),
      recipient=case when p ? 'recipient' then nullif(left(btrim(p->>'recipient'),120),'') else recipient end,
      note=case when p ? 'note' then nullif(left(btrim(p->>'note'),500),'') else note end, updated_at=now() where id=v_id;
    perform office.log('docno', v_id, 'SAVE', p);
  end if;
  return jsonb_build_object('id',v_id);
end $$;

revoke all on function public.office_docno_list(jsonb), public.office_docno_issue(jsonb), public.office_docno_save(jsonb) from public, anon;
grant execute on function public.office_docno_list(jsonb), public.office_docno_issue(jsonb), public.office_docno_save(jsonb) to authenticated;

-- 이미 쓰던 번호 (대표님 대화 기록에 나온 것). 제목은 대장 화면에서 고칠 수 있음.
insert into office.docno(kind,dept,seq,rev,base_no,docno,title,origin,created_by)
select 'std','SF',4,0,'MS-SF-04','MS-SF-04','안전 규정 (기존 번호)','existing',null
where not exists(select 1 from office.docno where docno='MS-SF-04');
insert into office.docno(kind,dept,yr,seq,docno,title,origin,created_by)
select 'letter','QC',2026,1,'MS-QC-2026-001','품질 공문 (기존 번호, 제목 확인 필요)','existing',null
where not exists(select 1 from office.docno where docno='MS-QC-2026-001');
insert into office.docno(kind,dept,yr,seq,docno,title,recipient,origin,created_by)
select 'letter','QC',2026,2,'MS-QC-2026-002','품질 클레임 공문 (기존 번호)','아성프라텍','existing',null
where not exists(select 1 from office.docno where docno='MS-QC-2026-002');
