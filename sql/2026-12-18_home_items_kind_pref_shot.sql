-- 2026-12-18 적용 (office_home_items_kind_add_pref_shot)
-- 원인: 내 화면 꾸미기·배경 저장(kind 'pref')과 현장 사진(kind 'shot')이 허용 목록에 없어 home_items_kind_check 오류.
-- 조치: 허용값 추가만. 기존 값·자료는 그대로.
-- 원래: CHECK (kind = ANY (ARRAY['todo','note','mx','event','photo']))
alter table office.home_items drop constraint home_items_kind_check;
alter table office.home_items add constraint home_items_kind_check
  check (kind = any (array['todo','note','mx','event','photo','pref','shot']));
-- 되돌리기(새로 생긴 pref·shot 행이 없을 때만): 위 원래 목록으로 다시 만들면 됨.
