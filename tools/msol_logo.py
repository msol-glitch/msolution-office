# 회사 기본 양식 공통 로고 (12/19 대표 지정, "회사 기본 양식에는 이거 픽스"). 원본: img/msol-logo.jpg (240×56)
import os
from openpyxl.drawing.image import Image
from openpyxl.drawing.spreadsheet_drawing import OneCellAnchor, AnchorMarker
from openpyxl.drawing.xdr import XDRPositiveSize2D
from openpyxl.utils.units import pixels_to_EMU
LOGO=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','img','msol-logo.jpg')
def add_logo(ws,col=0,row=0,h=40,dx=0,dy=4):
    """ws 의 (col,row) 칸(0부터) 왼쪽 위에서 dx,dy 픽셀 떨어진 곳에 높이 h 픽셀로 로고를 넣음"""
    im=Image(LOGO);w=round(im.width*h/im.height);im.width,im.height=w,h
    im.anchor=OneCellAnchor(_from=AnchorMarker(col=col,colOff=pixels_to_EMU(dx),row=row,rowOff=pixels_to_EMU(dy)),ext=XDRPositiveSize2D(pixels_to_EMU(w),pixels_to_EMU(h)))
    ws.add_image(im);return w
