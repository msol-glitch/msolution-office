# 공문 표준양식 2판 (12/19 대표 지정: 아성프라텍 클레임 공문 MS-QC-2026-002 모양 그대로, 내용은 비우고 자리마다 회색 안내만)
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from openpyxl.worksheet.page import PageMargins
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from msol_logo import add_logo
OUT=sys.argv[1] if len(sys.argv)>1 else '/home/claude/msolution-office/forms/공문_표준양식.xlsx'
FN='맑은 고딕';NAVY='1B2A5C';HINT='9A9A9A';GRAY='E7E6E6'
thin=Side(style='thin',color='000000');hair=Side(style='thin',color='BFBFBF');thick=Side(style='medium',color='000000')
wb=Workbook();ws=wb.active;ws.title='공문'
W=[17,21,12,13,22,15];C=len(W)
for i,w in enumerate(W):ws.column_dimensions[chr(65+i)].width=w
r=1;H={}
def put(row,c1,c2,v,size=10,bold=False,al='left',va='center',color='000000',indent=0,h=None,wrap=True):
    if c1!=c2:ws.merge_cells(start_row=row,start_column=c1,end_row=row,end_column=c2)
    c=ws.cell(row,c1);c.value=v
    if not isinstance(v,CellRichText):c.font=Font(name=FN,size=size,bold=bold,color=color)
    c.alignment=Alignment(horizontal=al,vertical=va,wrap_text=wrap,indent=indent)
    if h:H[row]=h
    return c
def rich(parts,size=10):
    out=CellRichText()
    for t,b,col in parts:out.append(TextBlock(InlineFont(rFont=FN,sz=size,b=b,color=col),t))
    return out
def border_row(row,bottom=hair,top=None):
    for k in range(1,C+1):
        cell=ws.cell(row,k);cell.border=Border(bottom=bottom,top=top or cell.border.top)
# 1) 머리: 회사 로고
H[r]=40;add_logo(ws,0,0,h=46,dy=3)  # 회사 로고 고정(12/19 대표 지정)
ws.column_dimensions['H'].width=34;put(r,8,8,'← 인쇄 안 되는 칸: 회색 글씨는 안내이니 지우고 쓰세요.',8,color=HINT)
for k in range(1,C+1):ws.cell(r,k).border=Border(bottom=thick)
r+=2
# 2) 문서번호~제목
heads=[('문서번호','예: MS-QC-2026-000'),('시행일자','예: 2026. 12. 19.'),('수신','예: ㈜거래처 ○○공장장'),('참조','예: ㈜거래처 품질 담당자'),('제목','예: ○○월분 품질 클레임 검토 결과 및 재발 방지 협조 요청')]
for i,(k,v) in enumerate(heads):
    put(r,1,1,k,10,True,h=22);put(r,2,C,v,10,k=='제목',color=HINT)
    border_row(r,bottom=thin if k=='제목' else hair)
    r+=1
r+=1
# 3) 인사·본문
put(r,1,C,'1. 귀사의 일익번창을 진심으로 기원합니다.',h=22);r+=1
put(r,1,C,'2. (본문) 무엇을 검토·요청하는지 두세 줄로 적습니다. 칸 너비 안에서 저절로 줄이 바뀝니다.',color=HINT,va='top',h=36);r+=1
put(r,1,C,'- 아 래 -',10,al='center',h=24);r+=1
# 4) 1. 소제목 + 표
put(r,1,C,'1. (소제목) 예: 대상 클레임',10,True,h=24);ws.cell(r,1).font=Font(name=FN,size=10,bold=True);r+=1
cols=['발생 사업장','대상 기간','구분','대상 차종','청구 내역','청구 금액']
for j,t in enumerate(cols,1):
    c=put(r,j,j,t,10,True,al='center');c.fill=PatternFill('solid',fgColor=GRAY);c.border=Border(left=thin,right=thin,top=thin,bottom=thin)
H[r]=24;r+=1
for _ in range(2):
    for j in range(1,C+1):
        c=put(r,j,j,None,10,al='center' if j<C else 'right');c.border=Border(left=thin,right=thin,top=thin,bottom=thin)
        if j==C:c.number_format='#,##0"원"'
    H[r]=22;r+=1
first=r-2
for j in range(1,C+1):ws.cell(r,j).border=Border(left=thin,right=thin,top=thin,bottom=thin)
put(r,5,5,'합계',10,True,al='center');c=put(r,6,6,f'=IF(SUM(F{first}:F{r-1})=0,"",SUM(F{first}:F{r-1}))',10,True,al='right');c.number_format='#,##0"원"'
for j in range(1,C+1):ws.cell(r,j).border=Border(left=thin,right=thin,top=thin,bottom=thin)
H[r]=22;r+=1
put(r,1,C,'※ (주석) 예: 청구 금액은 당사가 발송한 ○○월분 클레임 통보 기준입니다.',9,color=HINT,h=20);r+=2
# 5) 2. 소제목 + 가./나. (핵심 문구 굵게 예시)
put(r,1,C,'2. (소제목) 예: 경과 요약',10,True,h=24);r+=1
put(r,1,C,'가. (내용) 한 문단씩 적습니다. 들여쓰기된 채로 줄이 바뀝니다.',color=HINT,va='top',indent=1,h=36);r+=1
c=put(r,1,C,None,va='top',indent=1,h=36);c.value=rich([('나. (내용) 꼭 짚을 말은 ',False,HINT),('이렇게 굵게',True,'000000'),(' 표시합니다 (글자 고르고 Ctrl+B).',False,HINT)]);r+=2
# 6) 3. 소제목 + 가. 작은 제목 + 문단
put(r,1,C,'3. (소제목) 예: 당사 의견',10,True,h=24);r+=1
put(r,1,C,'가. (작은 제목) 예: 수입검사 및 비가동 시간 산정',10,True,indent=1,h=22);r+=1
put(r,1,C,'(내용) 작은 제목 아래 문단입니다. 길게 써도 칸 너비 안에서 줄이 바뀝니다.',color=HINT,va='top',indent=1,h=36);r+=1
put(r,1,C,'나. (작은 제목)',10,True,indent=1,h=22);r+=1
put(r,1,C,'(내용)',color=HINT,va='top',indent=1,h=36);r+=2
# 7) 4. 요청 사항
put(r,1,C,'4. (소제목) 예: 요청 사항',10,True,h=24);r+=1
put(r,1,C,'가. (내용)',color=HINT,va='top',indent=1,h=36);r+=1
put(r,1,C,'나. (내용)',color=HINT,va='top',indent=1,h=36);r+=2
# 8) 끝
put(r,1,C,'주식회사 엠솔루션 대표이사 이 민 희',14,True,al='center',h=34);last=r
for k,v in H.items():ws.row_dimensions[k].height=v
ws.print_area=f'A1:F{last}';ws.page_setup.paperSize=ws.PAPERSIZE_A4;ws.page_setup.orientation='portrait'
ws.page_setup.fitToWidth=1;ws.page_setup.fitToHeight=0;ws.sheet_properties.pageSetUpPr.fitToPage=True
ws.print_options.horizontalCentered=True;ws.page_margins=PageMargins(left=.5,right=.5,top=.5,bottom=.4)
ws.sheet_view.showGridLines=False
wb.save(OUT);print('saved',OUT,last)
