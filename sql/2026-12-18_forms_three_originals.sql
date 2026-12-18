-- 실제 주소 반영할 때 같이 실행 (대표님 승인 후). 서식 파일은 forms/ 폴더에 있음.
update office.forms set url='forms/공문_표준양식.xlsx' where id=2 and url is null;      -- 공문 표준양식
update office.forms set url='forms/대차수리요청서.xlsx' where id=1 and url is null;     -- 대차 수리 의뢰서
insert into office.forms(name,sort,url) values ('모트라스 제출 LINE 중단 개선 대책서',8,'forms/모트라스_LINE중단_개선대책서.xlsx');
