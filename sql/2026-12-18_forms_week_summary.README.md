# 2026-12-18 추가 서버 변경 (모두 '추가'만, 기존 자료·기능 그대로)

Supabase 마이그레이션 기록(supabase_migrations)에 전체 문장이 남아 있음:
- office_share_mention_comment_part — 같은 폴더의 2026-12-18_share_mention_comment_part.sql
- office_share_mention_body_trim — 할 일 제목에서 @이름 빼기 (office.share_mention만 교체)
- office_forms_and_week_summary — 표 office.forms / office.form_files, 함수 office_forms_list / office_form_save / office_form_file_add / office_week_summary(대표만)

기본 양식 자리 6개(원본 파일 없음, 대표가 빈 양식을 올리면 1판부터 기록): 공문 표준양식, 대차 수리 의뢰서, 부적합 통보서, 금형 수리(수정) 의뢰서, 클레임 이의제기·정산 문서, PPT 대책서. 누르면 "오늘날짜_양식이름.확장자"로 받아져 엑셀·PPT에서 열림.
되돌리기: 바꾸기 전 원본 함수 3개(office_share_list, office_share_save, office_home_status)는 office.fn_backup 표에 저장.
