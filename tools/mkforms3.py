from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from openpyxl.worksheet.page import PageMargins
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from msol_logo import add_logo
F='맑은 고딕';G='EDEDED'
thin=Side(style='thin',color='000000');B=Border(left=thin,right=thin,top=thin,bottom=thin);N=Border()
OUT='/home/claude/msolution-office/forms/'
class S:
    def __init__(s,title,widths):
        s.wb=Workbook();s.ws=s.wb.active;s.ws.title=title;s.h={}
        for i,w in enumerate(widths):s.ws.column_dimensions[chr(65+i)].width=w
    def box(s,r1,c1,r2,c2,v=None,size=10,bold=False,fill=None,al='center',va='center',border=B):
        ws=s.ws
        if (r1,c1)!=(r2,c2):ws.merge_cells(start_row=r1,start_column=c1,end_row=r2,end_column=c2)
        c=ws.cell(r1,c1);c.value=v;c.font=Font(name=F,size=size,bold=bold)
        c.alignment=Alignment(horizontal=al,vertical=va,wrap_text=True,indent=1 if al=='left' else 0)
        for r in range(r1,r2+1):
            for k in range(c1,c2+1):
                ws.cell(r,k).border=border
                if fill:ws.cell(r,k).fill=PatternFill('solid',fgColor=fill)
    def line(s,r,c1,c2,v,size=10,bold=False,al='left',h=20):
        s.box(r,c1,r,c2,v,size,bold,al=al,border=N);s.h[r]=h
    def save(s,name,last,cols,land=False):
        ws=s.ws
        for k,v in s.h.items():ws.row_dimensions[k].height=v
        ws.print_area=f'A1:{cols}{last}';ws.page_setup.paperSize=ws.PAPERSIZE_A4
        ws.page_setup.orientation='landscape' if land else 'portrait'
        ws.page_setup.fitToWidth=1;ws.page_setup.fitToHeight=1;ws.sheet_properties.pageSetUpPr.fitToPage=True
        ws.print_options.horizontalCentered=True;ws.page_margins=PageMargins(left=.5,right=.5,top=.6,bottom=.5)
        ws.sheet_view.showGridLines=False;s.wb.save(OUT+name);print('saved',name,last)

# 1) (옛) 공문 표준양식 — 아래 저장 안 함, tools/mkform_gongmun.py 참고
s=S('공문',[13,15,15,15,15,15]);r=1
r+=1
for lab in ['문서번호','시행일자','수신','참조','제목']:
    s.box(r,1,r,1,lab,10,True,G);s.box(r,2,r,6,None,al='left');s.h[r]=24;r+=1
r+=1
s.line(r,1,6,'1. 귀사의 일익번창을 진심으로 기원합니다.',h=22);r+=1
s.line(r,1,6,'2. ',h=60);s.ws.cell(r,1).alignment=Alignment(horizontal='left',vertical='top',wrap_text=True);r+=1
s.line(r,1,6,'- 아 래 -',bold=True,al='center',h=26);r+=1
for t,h in [('1. ',22),('가. ',40),('나. ',40),('2. ',22),('가. ',40),('나. ',40),('3. ',22),('가. ',40)]:
    s.line(r,1,6,t,h=h);s.ws.cell(r,1).alignment=Alignment(horizontal='left',vertical='top',wrap_text=True,indent=0 if t[0].isdigit() else 2);r+=1
r+=1
s.line(r,1,6,'주식회사 엠솔루션 대표이사 이 민 희',14,True,'center',34)
# 12/19부터 공문 표준양식은 tools/mkform_gongmun.py 가 만듦 (아성프라텍 공문 모양). 여기서는 저장 안 함

# 2) 대차(납입용 PLT) 수리 요청서 — 유지보수요청서 틀만
s=S('대차수리요청서',[14,16,16,14,16,16]);r=1
s.h[r]=34;add_logo(s.ws,0,0,h=40,dy=3);r+=1  # 회사 로고 고정(12/19 대표 지정)
s.line(r,1,6,'납입용 PLT 유지보수 요청',18,True,'center',32);r+=1
s.line(r,1,6,'PALLET MAINTENANCE REQUEST',10,False,'center',18);r+=2
s.line(r,1,6,'귀사의 무궁한 발전을 기원합니다.',h=22);r+=1
for a,b,c,d in [('요청일자',None,'수신업체',None),('요청업체','(주)엠솔루션','담당자/연락처',None),('차종/품번',None,'대차수량',None)]:
    s.box(r,1,r,1,a,10,True,G);s.box(r,2,r,3,b,al='left');s.box(r,4,r,4,c,10,True,G);s.box(r,5,r,6,d,al='left');s.h[r]=26;r+=1
r+=1
s.box(r,1,r,1,'불량 유형',10,True,G);s.box(r,2,r,6,'□ 캐스터   □ 프레임/용접   □ 내부품   □ 오염/이물   □ 식별표/외관   □ 기타',al='left');s.h[r]=26;r+=1
s.box(r,1,r,1,'위험도',10,True,G);s.box(r,2,r,6,'□ A 긴급(안전/구조)    □ B 청정도    □ C 식별/외관',al='left');s.h[r]=26;r+=2
for t in ['1. ','2. ','3. ','4. ']:
    s.line(r,1,6,t,h=34);s.ws.cell(r,1).alignment=Alignment(horizontal='left',vertical='top',wrap_text=True);r+=1
s.line(r,1,6,'※ 주요 현상 : ',h=22);r+=2
s.line(r,1,6,'■ 유지보수 대상 현황',bold=True,h=22);r+=1
for lab in ['대차번호','불량유형','조치요청','관리구분']:
    s.box(r,1,r,1,lab,10,True,G);s.box(r,2,r,6,None,al='left');s.h[r]=26;r+=1
r+=1
s.line(r,1,6,'■ 현장 사진',bold=True,h=22);r+=1
s.box(r,1,r+7,6,None);[s.h.__setitem__(r+k,24) for k in range(8)];r+=9
s.line(r,1,6,'※ 참고자료 : ',h=22);r+=2
s.line(r,1,6,'요청자 : __________________  (서명)',al='right',h=26)
s.save('대차수리요청서.xlsx',r,'F')

# 3) 모트라스 제출용 협력사 LINE 중단 개선 대책서 — 예시 값 비움, 칸·항목 이름은 그대로
s=S('대책서',[11,15,38,42,13,11]);r=1
s.box(r,1,r,3,'협력사명: ',10,True,al='left',border=N);s.box(r,4,r,6,'글로벌경영,위기관리경영,미래준비경영',9,al='right',border=N);s.h[r]=20;r+=1
s.box(r,3,r+1,3,None,border=N)
s.box(r,4,r+1,4,None,border=N)
# 결재 칸 (오른쪽 위)
s.box(r,5,r+1,5,'결재',10,True,G);s.box(r,6,r,6,'작 성',9,True,G);s.h[r]=18;r+=1
s.box(r,6,r,6,None);s.h[r]=34;r+=1
s.box(r,5,r,5,'검 토',9,True,G);s.box(r,6,r,6,'승 인',9,True,G);s.h[r]=18;r+=1
s.box(r,5,r,5,None);s.box(r,6,r,6,None);s.h[r]=34
s.box(r-1,1,r,4,'협력사 LINE 중단 개선 대책서',20,True,border=N);r+=2
top=r
s.box(r,1,r,2,'발생 내용',11,True,G);s.box(r,3,r,3,'발생 원인',11,True,G);s.box(r,4,r,4,'개선 대책',11,True,G);s.box(r,5,r,5,'일 정',11,True,G);s.box(r,6,r,6,'비 고',11,True,G);s.h[r]=26;r+=1
first=r
for lab in ['발생 일시','발생 장소','발생 시간','분당 비용','클레임금액','차    종','품    명','품    번']:
    s.box(r,1,r,1,lab,10,True,G);s.box(r,2,r,2,None);s.h[r]=24;r+=1
s.box(r,1,r+2,1,'발생 내용',10,True,G)
for k,t in enumerate(['결품  □','불량  □','기타  □']):s.box(r+k,2,r+k,2,t);s.h[r+k]=22
r+=3
s.box(r,1,r,2,'  상기 내용에 의거 당사 귀책 사유로 인하여 모트라스㈜에 손실을 발생시킨 사실을 시인하며, 이에 따른 변제 처리를 수용합니다. 또한 차후에 동일한 사례가 발생되지 않도록 최선을 다할 것을 약속드리며 이에 서약합니다.',9,al='left',va='top');s.h[r]=110;r+=1
s.box(r,1,r,2,' 부 서 명 : \n 담 당 자 : \n 확 인 일 : ',10,al='left',va='top');s.h[r]=62
last=r
cause='1. 차종 : \n\n2. 품명 : \n\n3. 품번 : \n\n4. 현상 : \n\n\n5. 발생 수량 : \n\n6. 근본 원인 : \n\n\n\n7. 유출 원인 : \n'
fix='▶ 임시 대책\n\n\n\n\n▶ 근본 대책\n\n\n\n\n▶ 유출 대책\n\n\n\n'
s.box(first,3,last,3,cause,10,al='left',va='top');s.box(first,4,last,4,fix,10,al='left',va='top')
s.box(first,5,last,5,None,10,va='top');s.box(first,6,last,6,None,10,va='top')
s.save('모트라스_LINE중단_개선대책서.xlsx',last,'F',land=True)
