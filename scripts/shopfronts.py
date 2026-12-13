"""Procedural façade atlas. The only lettering inputs are mapped local names."""
from geo import *
from PIL import Image,ImageDraw,ImageFont
import random
from materials import TEX
from functools import lru_cache

R=random.Random(75)
def mix(c,t,k):
    return tuple(int(a+(b-a)*k) for a,b in zip(c,t))
def lit(c,k):
    return tuple(max(0,min(255,round(a*k))) for a in c)
def palette(code):
    return [int(code[i:i+2],16) for i in (0,2,4)]
paints=[palette(s) for s in ['344957','3e594e','632b31','365067','d4c7a6','4a3933','233e50','5a6c58','878b82','9c4330','6a7462','7f9285']]
shutters=[palette(s) for s in ['96a9b5','5a7479','68765c','d2c7af','576e79','a3987d','c5c6b8','629098','763e37','858b80','486b6c','485661']]
@lru_cache
def font(name,size):
    for path in [Path('C:/Windows/Fonts')/(name+'.ttf'),Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')]:
        if path.exists():return ImageFont.truetype(str(path),size)
    return ImageFont.load_default(size)
def label(d,rect,text,color,name='georgia',upper=True):
    x,y,x1,y1=rect
    s=text.upper() if upper else text
    f=font(name,32)
    width=f.getlength(s)
    f=font(name,max(7,int(32*min((x1-x)/max(1,width),(y1-y)/30))))
    d.text(((x+x1)/2,(y+y1)/2),s,color,anchor='mm',font=f)
def moulding(d,rect,w,paint):
    x,y,u,v=rect
    d.rectangle(rect,fill=tuple(paint))
    d.polygon([(x,y),(u,y),(u-w,y+w),(x+w,y+w),(x+w,v-w),(x,v)],fill=lit(paint,1.24))
    d.polygon([(x,v),(u,v),(u,y),(u-w,y+w),(u-w,v-w),(x+w,v-w)],fill=lit(paint,.62))
    if w>=3:d.rectangle((x+w,y+w,u-w,v-w),outline=lit(paint,.56),width=1)
def window(i):
    W,H=256,384
    frame=R.choice([(220,213,198),(190,181,160),(231,229,212),(101,111,105),(128,139,145)])
    pane=R.choice([(53,74,86),(44,61,72),(47,60,67),(68,86,99)])
    pic=Image.new('RGB',(W,H),(78,69,55));d=ImageDraw.Draw(pic)
    moulding(d,(5,6,250,378),4,frame)
    moulding(d,(13,14,242,371),5,lit(frame,.93))
    # Dark room, pools of warm light, reflected sky and roof silhouettes.
    for y in range(20,365):
        color=mix(lit(pane,1.26),lit(pane,.35),y/H)
        d.line((19,y,236,y),fill=color)
    ridge=R.randint(88,230)
    d.polygon([(18,ridge),(110,ridge-56),(238,ridge+13),(238,365),(18,365)],fill=lit(pane,.61))
    d.rectangle((61,ridge-58,84,ridge),fill=lit(pane,.65))
    if i%4==0:
        d.rectangle((23,235,236,362),fill=lit((158,114,64),.8))
        for x in range(24,231,20):d.rectangle((x,244,x+12,318),fill=(83,75,55))
    if i%5!=0:
        for x,side in [(18,1),(235,-1)]:
            reach=R.uniform(30,90)
            for k in range(0,int(reach),3):
                c=lit(mix((210,203,177),pane,.32),(.63+.18*math.cos(k*.65))*(1-.18*k/reach))
                d.line([(x+side*k,19),(x+side*k*.59,179),(x+side*k*.7,252),(x+side*k,363)],fill=c,width=3)
    for x in [20,128,235]:
        moulding(d,(x-5,16,x+5,366),2,frame)
    for j in range(1,3 if i%3 else 4):
        y=int(18+345*j/(3 if i%3 else 4))
        d.rectangle((19,y-4,236,y+6),fill=lit(frame,.35))
        moulding(d,(19,y-4,236,y+3),2,frame)
    if i==6:
        for y in range(19,258,8):
            d.rectangle((18,y,237,y+6),fill=lit(frame,.82))
            d.line((18,y,237,y),fill=lit(frame,1.11))
    d.line((15,18,240,18),fill=lit(pane,.62))
    d.line((1,1,1,382),fill=(61,52,47),width=4)
    d.line((1,2,252,2),fill=(59,48,42),width=6)
    d.line((245,376,245,0),fill=lit(frame,.72),width=2)
    return pic
def door(i):
    c=paints[i%len(paints)]
    im=Image.new('RGB',(256,384),(53,44,43));d=ImageDraw.Draw(im)
    moulding(d,(6,3,250,383),4,lit(c,1.12));moulding(d,(15,12,241,383),4,c)
    for j in range(2):
        x=j*98+31
        if i%3:
            d.rectangle((x,33,x+91,207),fill=(37,50,53),outline=lit(c,1.4),width=4)
            for s in range(1,4):d.line((x,33+42*s,x+91,33+42*s),fill=lit(c,1.3),width=4)
            d.line((x+44,32,x+44,208),fill=lit(c,1.5),width=4)
        else:moulding(d,(x,32,x+91,211),9,lit(c,.8))
        moulding(d,(x,232,x+91,354),8,lit(c,.94))
    d.rectangle((86,214,167,225),fill=(51,47,38),outline=(175,142,88),width=3)
    x=39 if i%2 else 215
    d.ellipse((x-8,207,x+7,221),fill=(197,162,94));d.ellipse((x-4,211,x+1,216),fill=(238,219,168))
    return im
def shutter(i):
    c=shutters[i%len(shutters)]
    im=Image.new('RGB',(256,384),tuple(c));d=ImageDraw.Draw(im)
    for j in range(2):
        x=128*j
        moulding(d,(x+1,1,x+126,382),3,c)
        if i%4:
            for y in [14,202]:
                for yy in range(y,y+166,6):
                    d.rectangle((x+13,yy,x+114,yy+5),fill=lit(c,.82))
                    d.line((x+13,yy,x+114,yy),fill=lit(c,.53))
                    d.line((x+13,yy+4,x+114,yy+4),fill=lit(c,1.08))
        else:
            for xx in range(x+12,x+121,21):d.line((xx,0,xx,383),fill=lit(c,.64),width=2)
            for yy in [54,298]:
                moulding(d,(x+4,yy,x+122,yy+17),2,c)
        for y in [28,349]:
            d.rectangle((x+95,y,x+127,y+5),fill=(49,53,52))
            d.ellipse((x+98,y,x+102,y+4),fill=(114,116,112))
    return im
def shop(name,i):
    c=paints[(i*7+1)%len(paints)]
    W,H=768,384
    im=Image.new('RGB',(W,H),tuple(c))
    d=ImageDraw.Draw(im)
    sign=(244,225,182) if sum(c)<470 else (51,60,60)
    moulding(d,(1,1,766,382),5,c)
    moulding(d,(6,4,761,66),4,lit(c,1.03))
    d.line((11,10,755,10),fill=lit(sign,.8),width=1)
    d.line((11,60,755,60),fill=lit(sign,.8),width=1)
    label(d,(24,11,744,58),name,sign,'georgia' if i%3 else 'bahnschrift')
    for x,u in [(20,296),(307,460),(471,746)]:
        moulding(d,(x,74,u,377),5,lit(c,1.12))
        d.rectangle((x+9,85,u-9,304),fill=(38,45,46))
        for y in range(86,302):
            col=mix((78,97,104),(39,40,36),(y-86)/217)
            d.line((x+10,y,u-10,y),fill=col)
        d.polygon([(x+10,146),((u+x)/2,101),(u-10,153),(u-10,244),(x+10,248)],fill=(45,53,55))
        for j in range(x+29,u-16,54):
            d.ellipse((j,119,j+15,124),fill=(253,221,160))
            d.line((j+6,91,j+6,119),fill=(45,47,45),width=2)
        for y in [201,246,287]:
            for j in range(x+15,u-35,23):
                h=R.randint(12,32)
                hue=R.choice([(142,109,66),(85,68,57),(132,77,55),(77,100,92),(132,119,96)])
                d.rectangle((j,y-h,j+17,y),fill=lit(hue,R.uniform(.61,1.25)))
                d.rectangle((j+3,y-h+5,j+13,y-h+9),fill=(140,127,99))
            d.line((x+9,y,u-9,y),fill=(108,87,64),width=4)
        d.polygon([(x+30,88),(x+74,88),(x+25,299),(x+13,299)],fill=(84,94,90))
        d.line((x+9,151,u-9,151),fill=lit(c,1.35),width=6)
        for xx in range(x+70,u-15,68):d.line((xx,82,xx,304),fill=lit(c,1.15),width=4)
        moulding(d,(x+10,312,u-10,366),5,lit(c,.94))
    d.line((441,205,441,263),fill=(230,209,152),width=6)
    for y in [2,67,73,373]:d.line((0,y,768,y),fill=lit(c,.58),width=3)
    return im

def create(shops):
    atlas=Image.new('RGB',(3072,4096),(102,90,72));uv={}
    def add(key,pic,x,y):
        w,h=pic.size;atlas.paste(pic,(x,y))
        uv[key]=[(x+2)/3072,1-(y+h-2)/4096,(x+w-2)/3072,1-(y+2)/4096]
    for i in range(12):
        add('window'+str(i),window(i),i*256,0)
        add('door'+str(i),door(i),i*256,384)
        add('shutter'+str(i),shutter(i),i*256,768)
    for i,name in enumerate(shops[:28]):
        add(name,shop(name,i),i%4*768,1152+i//4*384)
    rng=np.random.default_rng(5355)
    b=np.asarray(atlas,dtype='f4')
    b+=rng.standard_normal((b.shape[0],b.shape[1],1),dtype='f4')*3.1
    Image.fromarray(np.uint8(np.clip(b,0,255))).save(TEX/'facades.webp',quality=92,method=4)
    return uv
