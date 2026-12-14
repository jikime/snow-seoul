"""골목에 쓰는 타일형 표면 제작. NumPy, Pillow 및 basisu 실행 파일 필요.
프로젝트 루트에서 python3 tools/house_surfaces.py 실행. 빌드에는 필요하지 않음.
"""
from pathlib import Path
import subprocess, tempfile
from PIL import Image
import numpy as np

folder = Path("public/houses")
folder.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(7836)
n = 1024
Y, X = np.mgrid[:n,:n] / n

def clamp(v):
    return np.clip(v,0,1)

def noise(w,h=None):
    """주기 경계에서 같은 값과 기울기를 갖는 보간 노이즈."""
    h = h or w
    a = rng.standard_normal((h,w))
    ix, iy = (X*w).astype(int), (Y*h).astype(int)
    x1, y1 = (ix+1)%w, (iy+1)%h
    tx, ty = (X*w)-ix,(Y*h)-iy
    tx, ty = tx*tx*(3-2*tx),ty*ty*(3-2*ty)
    return (1-ty)*((1-tx)*a[iy,ix]+tx*a[iy,x1])+ty*((1-tx)*a[y1,ix]+tx*a[y1,x1])

def mix(a,b,t):
    return np.array(a)+(np.array(b)-a)*t[...,None]

def save(name, data, normal=False):
    pic = Image.fromarray(np.uint8(np.clip(data,0,255)))
    pic.save(folder/(name+'.jpg'),quality=91,subsampling=0)
    with tempfile.TemporaryDirectory() as out:
        filename = Path(out,'input.png')
        pic.save(filename)
        subprocess.run(['basisu',str(filename),'-ktx2','-mipmap','-y_flip','-output_file',
                        str(folder/(name+'.ktx2'))]+(['-normal_map','-uastc','-uastc_rdo_l','1.6'] if normal else ['-q','238']), check=True)

def material(name, rgb, height):
    dx,dy = (np.roll(height,1,k)-np.roll(height,-1,k) for k in (1,0))
    norm = np.stack((dx,-dy,np.full_like(dx,2.)),axis=-1)
    norm /= np.linalg.norm(norm,axis=2,keepdims=True)
    save(name, rgb)
    save(name+'-n', (norm+1)*127.5,True)

for kind,w,h in [('brick',12,36),('block',6,12),('wall',1,1),('gate',1,1)]:
    grain = noise(1024)
    fine = noise(512)
    s = noise(256)
    f = noise(128)
    a = noise(64)
    b = noise(32)
    c = noise(12)
    d = noise(5)
    streaks = noise(160,4) + noise(480,12)
    dirt = d*.7+c*.4+b*.16+a*.13+f*.09+streaks*.13
    pores = clamp((-grain-fine*.6-a*.2-2)*2)
    diffuse = grain*8+fine*5+s*4+f*4+a*3+b*3+c*3+d*3 + streaks*2 - pores*27
    if kind in ('brick','block'):
        clay = kind == 'brick'
        v = Y*h + (noise(6)*1.6 + noise(64)*.45+f*.3+grain*.11)*h/n
        row = np.floor(v).astype(int)%h
        u = X*w + .5*(row%2) + (b*1.2+s*.4+grain*.22+noise(7)*1.7)*w/n
        col = np.floor(u).astype(int)%w
        vals = rng.normal(size=(h,w,4))[row,col]
        dx,dy = (np.abs((u%1)-.5)-.5)*n/w, (np.abs((v%1)-.5)-.5)*n/h
        dist = np.maximum(dx,dy) + np.maximum(0,np.minimum(dx,dy)+6)*.38 + vals[...,0]*.3
        face = clamp((-dist-1.2)*.85)
        tone = vals[...,1]*12 + vals[...,2]*6
        color = [143,77,58] if clay else [154,150,139]
        brick = color+tone[...,None] + vals[...,3,None]*[7,7,2] + (x:=noise(420,100))[...,None]*3
        rgb = mix([121,115,109],brick,face)
        rgb += (diffuse - clamp((dist+5)/3)*clamp((-dist+.7)/1.8)*34 + clamp((dy+6)/4)*face*np.sign((v%1)-.5)*(-18))[...,None]
        height = clamp((-dist-.8)*.48)*(1.75+vals[...,0]*.35) + grain*.13+s*.13 + f*.13 + x*.09- pores*.73
    elif kind=='wall':
        chip = clamp((noise(6)+.55*b+.3*a+.23*f+.1*s+.1*grain-2.15)*7)
        rgb = mix([200,194,181],[146,137,127],chip)+(diffuse*.85-9*dirt-13*clamp(dirt-1))[...,None]
        height = grain*.11+s*.13+f*.17+chip*(-.85)-pores*.95
    else:
        rust = noise(9)+.42*b+.27*a+.29*f+.14*s+.14*grain+.12*streaks
        rgb = mix([48,119,115],[100,68,43],clamp((rust-1.45)*2))
        rgb += (diffuse*.55+streaks*3)[...,None] + clamp((rust-2)*3)[...,None]*[40,0,-10]
        height = grain*.03+f*.04+clamp((rust-1.6)*6)*(-.55)
    material(kind,rgb,height)

# 1~2행은 실내, 3행은 상가와 표찰, 마지막 행은 건물번호판이다.
rng = np.random.default_rng(468)
from PIL import ImageDraw, ImageFont, ImageFilter
atlas = Image.new("RGB",(2048,2048))
for i in (0,1,2,3,5,6):
    y,x = np.mgrid[:512,:512]/512
    behind = Image.new("L",(512,512),255)
    draw = ImageDraw.Draw(behind)
    for j in range(4):
        u = int(rng.uniform(-40,460))
        draw.rectangle([u, int(rng.uniform(300,510)),u+int(rng.uniform(80,170)),520],int(rng.uniform(55,165)))
    if i%2:
        draw.rectangle([366,75,565,325],151)
        draw.rectangle([408,76,411,325],45)
        draw.rectangle([361,325,565,340],77)
    if i==1:
        draw.ellipse([115,240,170,325],63)
        draw.ellipse([94,301,208,500],68)
    if i in (0,3,6,7):
        draw.rectangle([90,120,94,400],94)
        draw.polygon([(40,165),(63,93),(118,93),(147,165)],179)
    shade=np.asarray(behind.filter(ImageFilter.GaussianBlur(12 if i==1 else 7)))/255
    u=x+.008*np.sin(6.3*x+6.1*i+3.5*y)+.12*(x-.5)*np.sin(np.pi*y*1.3)
    drape=.8+.129*np.sin((65+i*6)*u+np.sin(u*53))+.085*np.cos(176*u+.9*np.cos(u*23))
    weight=clamp((np.abs(u-.5)-[.24,0,.13,.33,.65,.01,.21,.02][i])*65+.32)
    light=clamp(1.09-.82*(x-.25-i%3*.24)**2-.5*(y-.22)**2)
    soft=clamp(x*14+.24)*clamp((1-x)*14+.24)*clamp(y*12+.25)*clamp((1-y)*12+.25)
    tone=light*(shade*.9+.12)*(1-weight+weight*drape)*(.70+.30*soft)+rng.normal(0,.009,x.shape)
    color=np.array([255,241,225] )*tone[...,None]
    atlas.paste(Image.fromarray(np.uint8(np.clip(color,0,255))),((i%4)*512,(i//4)*512))

# 가게 안쪽은 문틀 뒤로 상품과 옷걸이가 겹쳐 보이게 그린다.
for kind,pos in [('super',(0,512)),('laundry',(1536,512))]:
    pic =Image.new('RGB',(512,512),'#b9bfb6')
    drawer=ImageDraw.Draw(pic)
    colors=['#93704c','#9c3826','#4a8289','#b39d4e','#356740','#9d5742','#973539','#194780','#aaaea6']
    for j in range(3):
        a=19+j*176
        drawer.rectangle((a,20,a+128,37),'#f9fff7')
        drawer.rectangle((a+1,38,a+129,41),'#78807a')
    if kind=='super':
        for row in range(5):
            bottom=139+row*87
            drawer.rectangle((0,bottom-75,512,bottom-1),'#767f72')
            drawer.rectangle((0,bottom,512,bottom+7),'#414845')
            drawer.rectangle((0,bottom+5,512,bottom+9),'#d0cbb1')
            for col in range(24):
                x=col*22
                top=bottom-int(rng.uniform(34,66))
                color=rng.choice(colors)
                drawer.rounded_rectangle((x,top,x+20,bottom-2),radius=3,fill=color)
                if row%2:
                    drawer.rectangle((x+3,top+8,x+17,top+14),'#cecbb8')
                    drawer.rectangle((x+8,top-8,x+13,top),color)
                else:
                    drawer.ellipse((x+3,top+11,x+15,top+19),'#d7e0da')
                drawer.rectangle((x+1,top+5,x+2,bottom-4),'#b1b4a6')
                if col%4==1:
                    drawer.rectangle((x,bottom,x+18,bottom+9),'#cead6c')
        drawer.rectangle((31,46,40,512),'#464a45')
        drawer.rectangle((468,46,477,512),'#444941')
    else:
        drawer.rectangle((0,95,511,105),'#454944')
        for i in range(24):
            x=i*22
            y=int(rng.integers(118,150))
            h=int(rng.integers(306,471))
            color=rng.choice(colors+['#434a4c','#364348','#343d53']*3)
            drawer.line((x+10,99,x+10,y),fill='#535856',width=2)
            drawer.polygon([(x+8,y-5),(x+43,y+18),(x+51,h-123),(x+39,h-95),(x+30,h),(x-28,h),(x-39,y+22)],color)
            drawer.line((x+37,y+29,x+45,h-132),fill='#aebfc3',width=3)
            drawer.line((x+3,y+23,x+26,h-11),fill='#b0bcb6',width=2)
            drawer.line((x+8,y-8,x+43,y+18),fill='#d3d3be',width=3)
    pic=pic.filter(ImageFilter.GaussianBlur(2.45))
    light=np.asarray(pic).astype(float)
    y,x=np.mgrid[:512,:512]/512
    smoke=np.exp(-2*y)+.5*np.exp(-24*(x+.61*y-.46)**2)
    light=light*(1.2-.2*y[...,None])+smoke[...,None]*[22,32,39]+rng.normal(0,2.4,smoke.shape)[...,None]
    atlas.paste(Image.fromarray(np.uint8(np.clip(light,0,255))),pos)

draw=ImageDraw.Draw(atlas)
def text(u,v,string,size,fill,weight=6):
    font=ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc',size=size,index=weight)
    draw.text((u,v),string,font=font,fill=fill,anchor='mm')
draw.rectangle([0,1024,1023,1260],'#ece4c8')
draw.rectangle([0,1024,1023,1042],'#b33526')
draw.rectangle([0,1238,1023,1260],'#b33526')
text(195,1145,'성북',151,'#193847')
text(675,1145,'슈  퍼',171,'#b22c22')
draw.rectangle([0,1280,1023,1535],'#153768')
text(490,1409,'◯  새 봄 세 탁 소',135,'#f2f2dd')
draw.rectangle([1024,1024,1279,1535],'#a13622')
for i,s in enumerate('슈퍼'):
    text(1152,1155+i*240,s,188,'#fff0ca')
draw.rectangle([1280,1024,1535,1535],'#1a3578')
for i,s in enumerate('세탁'):
    text(1408,1155+i*240,s,184,'#e6eff9')
draw.rectangle([1536,1024,2047,1279],'#b63524')
text(1792,1150,'우 편 함',102,'#fdeed9')
draw.rectangle([1536,1280,2047,1535],'#e7dec3')
text(1792,1377,'주차금지',109,'#bb2e25')
text(1792,1477,'대문 앞입니다',53,'#37362e')
for i in range(24):
    u,v=i%8*256,1536+i//8*168
    draw.rectangle([u,v,u+255,v+167],'#103264')
    draw.rounded_rectangle([u+7,v+7,u+248,v+159],radius=9,outline='#dddedd',width=3)
    text(u+128,v+36,'성북로23길',34,'#f6f7f5')
    text(u+128,v+63,'Seongbuk-ro 23-gil',17,'#dddedd',2)
    text(u+128,v+118,str(i+11),85,'#f5f7f4')
atlas.save(folder/'atlas.jpg',quality=95,subsampling=0)
