# M-INSIGHT 분석센터 시범(품질) — 서버 변경 기록

- 실행: 2026-12-18 18:40 KST, 대표 승인("기존 톤·품질 먼저") 후 실행 완료
- 추가만 함: 새 표 `office.insight_runs` 1개, 새 함수 5개(`office.insight_names`, `office.insight_mask`, `public.office_insight_meta`, `public.office_insight_extract`, `public.office_insight_run_save`)
- 기존 표·함수·데이터: 바꾼 것 없음
- 저장하는 것: 내보낸 조건·건수·데이터 지문, 대표가 붙여 넣은 AI 결과, 칸반 연결 표시. 원본 데이터는 다시 저장하지 않음
- 권한: 대표(admin) 계정만. 생산 계정·비로그인은 거절(시험 확인)
- 시험(되돌린 트랜잭션 안에서): 최근 30일 66건, 전체 72건, 변동점 7건 = DB 직접 집계와 같음 / 이름 사전 단어가 뽑은 글에 남은 것 0
- 되돌리기: SQL 파일 맨 아래 drop 문 6줄
