# M-INSIGHT 분석센터 시범(품질) — 서버 변경 기록

- 실행: 2026-12-18 18:40 KST, 대표 승인("기존 톤·품질 먼저") 후 실행 완료
- 추가만 함: 새 표 `office.insight_runs` 1개, 새 함수 5개(`office.insight_names`, `office.insight_mask`, `public.office_insight_meta`, `public.office_insight_extract`, `public.office_insight_run_save`)
- 기존 표·함수·데이터: 바꾼 것 없음
- 저장하는 것: 내보낸 조건·건수·데이터 지문, 대표가 붙여 넣은 AI 결과, 칸반 연결 표시. 원본 데이터는 다시 저장하지 않음
- 권한: 대표(admin) 계정만. 생산 계정·비로그인은 거절(시험 확인)
- 시험(되돌린 트랜잭션 안에서): 최근 30일 66건, 전체 72건, 변동점 7건 = DB 직접 집계와 같음 / 이름 사전 단어가 뽑은 글에 남은 것 0
- 되돌리기: SQL 파일 맨 아래 drop 문 6줄

## 보완 1 — 협력사 이름 가리기 (2026-12-18 19시대)
- 대표 지시: "분석센터도 협력사이름을 아O프라텍 이런식으로 가자"
- 파일: `2026-12-18_insight_supplier_mask.sql` (Supabase 이력 이름 `office_insight_supplier_mask`)
- 바뀐 것: 새로 만든 M-INSIGHT 함수만. `office.insight_suppliers()` 추가, `office.insight_mask(...,sups)` 4인자 추가, `office_insight_extract` 가 협력사 사전을 씀. 기존 표·데이터·다른 함수 손대지 않음.
- 사전 37개: 기록의 협력사 칸, 자재 기준정보 협력사, 현장 글에서 본 다른 표기(신한이앤지·GIA·아성·송학 등). 서연·모트라스 등 고객사는 빼서 '고객사'로 가려짐.
- 두 글자·영문 이름(대하·삼원·아성·GIA 등)은 앞뒤가 끊긴 곳에서만 가림 → '대하여' 같은 낱말은 안 건드림. 반대로 사전에 없는 새 협력사나 오타는 못 가림.
- 시험(대표 계정, 되돌린 거래): 1/1~12/18 72건·반복 3·측정 22, 30일 66건, 변동점 7건 그대로. 원래 협력사 이름 남은 것 0. 가려진 예: 아O프라텍, 아O, 장O에스알, 원O전자, 신O이앤지, GOA.
- 되돌리기: 원래 파일의 `office_insight_extract` 를 다시 실행(3인자 insight_mask 는 그대로 남겨 둠).
