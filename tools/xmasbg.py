# 크리스마스 배경 (직접 만든 그림: 사진 느낌의 흐린 불빛·트리·눈). 외부 이미지 사용 없음.
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
W,H=1920,1080;rng=np.random.default_rng(20261225)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
img=np.zeros((H,W,3),np.float32)
# 밤 실내 바탕: 위는 짙은 남색, 아래는 따뜻한 갈색
t=yy/H
top=np.array([14,20,38]);bot=np.array([52,30,22])
img+=top*(1-t[...,None])+bot*t[...,None]
# 왼쪽 아래 창가의 따뜻한 빛
g=np.exp(-(((xx-260)/700)**2+((yy-1000)/420)**2));img+=g[...,None]*np.array([120,70,30])
def blur(a,r):
    fy=np.fft.fftfreq(H)[:,None];fx=np.fft.rfftfreq(W)[None,:]
    k=np.exp(-2*(np.pi*r)**2*(fx**2+fy**2))
    out=np.empty_like(a)
    for c in range(3): out[...,c]=np.fft.irfft2(np.fft.rfft2(a[...,c])*k,s=(H,W))
    return out
# 1) 멀리 흐린 불빛(보케): 테두리가 살짝 밝은 원판
def bokeh(layer,cx,cy,r,col,a):
    d=np.sqrt((xx-cx)**2+(yy-cy)**2)
    disc=np.clip((r-d)/2.5,0,1);rim=np.exp(-((d-r*0.92)/(r*0.08+1))**2)*0.35
    layer+=((disc*(0.75+0.25*(d/r)))+rim*disc)[...,None]*np.array(col)*a
warm=[(255,196,110),(255,170,80),(255,214,150),(250,120,70),(255,235,190)]
cool=[(200,40,40),(40,140,80),(255,200,120)]
L=np.zeros_like(img)
for i in range(62):
    cx=rng.uniform(-50,W+50);cy=rng.uniform(-40,H*0.78)
    r=rng.uniform(22,95)*(0.6+0.8*(cy/H))
    col=warm[rng.integers(len(warm))] if rng.random()<0.78 else cool[rng.integers(len(cool))]
    bokeh(L,cx,cy,r,col,rng.uniform(0.07,0.30))
img+=blur(L,3.5)
# 2) 오른쪽 트리: 흐린 초록 원뿔 + 결 + 작은 전구
tree=np.zeros((H,W),np.float32)
tx,ty0,ty1=1480,170,1080
for k in range(9):
    y0=ty0+k*(ty1-ty0)/9.5;y1=y0+(ty1-ty0)/4.2;half=(y1-ty0)*0.42
    m=Image.new('L',(W,H),0);ImageDraw.Draw(m).polygon([(tx,y0),(tx-half,y1),(tx+half,y1)],fill=255)
    tree=np.maximum(tree,np.asarray(m,np.float32)/255)
tex=np.asarray(Image.fromarray((rng.random((H//6,W//6))*255).astype(np.uint8)).resize((W,H),Image.BICUBIC),np.float32)/255
treecol=np.array([18,52,30])*(0.6+0.7*tex)[...,None]
tm=blur(np.repeat(tree[...,None],3,2),9)[...,0]
img=img*(1-tm[...,None]*0.9)+treecol*tm[...,None]*0.9
Lt=np.zeros_like(img)
ys,xs=np.nonzero(tree[::4,::4]>0.9);idx=rng.choice(len(ys),420,replace=False)
for j in idx:
    cy,cx=ys[j]*4,xs[j]*4;col=warm[rng.integers(len(warm))] if rng.random()<0.85 else cool[rng.integers(len(cool))]
    s=rng.uniform(3,7);x0,x1=max(0,cx-40),min(W,cx+40);y0,y1=max(0,cy-40),min(H,cy+40)
    d2=(xx[y0:y1,x0:x1]-cx)**2+(yy[y0:y1,x0:x1]-cy)**2
    Lt[y0:y1,x0:x1]+=(np.exp(-d2/(2*s*s))*1.6+np.exp(-d2/(2*(s*4)**2))*0.25)[...,None]*np.array(col)
img+=blur(Lt,3.0)
# 트리 꼭대기 별빛
d2=(xx-tx)**2+(yy-(ty0-6))**2;img+=(np.exp(-d2/(2*14**2))*1.2+np.exp(-d2/(2*70**2))*0.35)[...,None]*np.array([255,225,160])
# 3) 앞쪽 눈송이 (가까운 건 크고 흐리게)
S=np.zeros((H,W),np.float32)
for i in range(520):
    cx,cy=rng.uniform(0,W),rng.uniform(0,H);s=rng.uniform(0.8,2.6)
    x0,x1=int(max(0,cx-12)),int(min(W,cx+12));y0,y1=int(max(0,cy-12)),int(min(H,cy+12))
    d2=(xx[y0:y1,x0:x1]-cx)**2+(yy[y0:y1,x0:x1]-cy)**2;S[y0:y1,x0:x1]+=np.exp(-d2/(2*s*s))*rng.uniform(0.35,0.9)
for i in range(40):
    cx,cy=rng.uniform(0,W),rng.uniform(0,H);s=rng.uniform(5,11)
    x0,x1=int(max(0,cx-40)),int(min(W,cx+40));y0,y1=int(max(0,cy-40)),int(min(H,cy+40))
    d2=(xx[y0:y1,x0:x1]-cx)**2+(yy[y0:y1,x0:x1]-cy)**2;S[y0:y1,x0:x1]+=np.exp(-d2/(2*s*s))*rng.uniform(0.25,0.5)
img+=S[...,None]*np.array([235,240,250])
# 사진 느낌: 톤 압축, 비네팅, 입자
img=255*(1-np.exp(-img/190))
v=1-0.45*(((xx-W/2)/(W*0.62))**2+((yy-H/2)/(H*0.7))**2);img*=np.clip(v,0.45,1)[...,None]
img+=rng.normal(0,3.2,(H,W,1))
Image.fromarray(np.clip(img,0,255).astype(np.uint8)).save('/home/claude/msolution-office/img/xmas.jpg',quality=82,optimize=True,progressive=True)
print('ok')
