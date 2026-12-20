"""Langeais joinery. Pixel coordinates follow joineryMap in surface-rasters.js."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import math,random,unicodedata
import numpy as np
from functools import lru_cache

TEX=Path(__file__).resolve().parents[1]/'public/textures'
# Survey captions, in the order already baked into the town's UVs. Standalone
# rebuilds don't require the GIS cache. town.prepare_shops still supplies keys
# with their original case, including frontages now covered by bespoke models.
CAPTIONS=(
    'Maison de Rabelais','La Conciergerie','La Blanche Hermine','Au Coin des Halles',
    'Café du Château',"Boulangerie de l'Église",'La Fringale',"Café Restaurant de l'église",
    'Pause Gourmande','Duo Coiffure','Le Divine Atelier','Christelle & Hervé Mercier',
    "L'ami James",'Art et Touraine Gourmande','Maison des Vins de Langeais','Le Reinitas',
    'AXA','Les Agapes','Pharmacie Les 3 Tours','MARGUERITE',
    'Eve conduite','Le Precept','La Vallée des Fromagers','Langeais Optique',
    'Audilab','Le Salon by Gwen','Ma Bouquetterie','Crédit Agricole',
)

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
def noise(rng,size,scale_x,scale_y):
    w,h=size
    coarse=rng.standard_normal((max(2,h//scale_y),max(2,w//scale_x)),dtype='f4')
    return np.asarray(Image.fromarray(coarse).resize(size,Image.Resampling.BICUBIC))

def coated(im,seed,base=0,touches=(),shutter_age=0,glass=()):
    """Layer chalking, raised fibres, splashback and handling on painted wood."""
    rng=np.random.default_rng(seed)
    w,h=im.size
    y,x=np.ogrid[:h,:w]
    rgb=np.array(im,dtype='f4')
    grain=noise(rng,im.size,1,39)
    cloud=noise(rng,im.size,31,26)
    runs=noise(rng,im.size,5,81)
    lift=grain*3.1+runs*2.7+cloud*3.2+noise(rng,im.size,2,6)*1.6
    for left,top,right,bottom in glass:
        lift[top:bottom+1,left:right+1]*=.15
    rgb+=lift[...,None]
    rgb[:,:,0]+=cloud*2
    rgb[:,:,2]-=cloud*2
    if base:
        # Wet ochre flecks sit over cooler grey dust, densest at the shoe line.
        edge=np.clip((y-h+base+runs*2)/base,0,1)
        spray=noise(rng,im.size,2,2)
        wet=np.clip(.53+cloud*.18+spray*.20,0,1)*edge
        rgb*=1-(.24*edge+.24*wet)[...,None]
        rgb+=edge[...,None]*np.array([3,5,8])+wet[...,None]*np.array([14,7,-2])
        spots=(spray>1.6)&(edge>.12)
        rgb[spots]=rgb[spots]*.68+[45,32,14]
    for cx,cy,rx,ry in touches:
        stain=np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)*np.clip(.36+.05*cloud+.04*grain,0,1)
        rgb+=(np.array([21,14,9])-rgb)*stain[...,None]
    if shutter_age:
        sun=(1-y/h)**2
        chalk=np.clip((.09+.18*shutter_age)*sun+shutter_age*(runs*.027+cloud*.032),0,.38)
        rgb+=(np.array([239,224,193])-rgb)*chalk[...,None]
        # Oxide feathers out below each high and low strap, with a thin rivulet.
        for cx in (100,123,228,251):
            for cy in (33,354):
                drop=np.maximum(0,y-cy)
                spread=x-cx-.026*drop-.36*runs
                rust=np.exp(-drop/rng.uniform(9,24))*(y>cy)*(
                    .33*np.exp(-.018*spread**2)+.55*np.exp(-.5*spread**2))
                rgb+=(np.array([119,57,25])-rgb)*(rust*shutter_age)[...,None]
        if shutter_age>.6:
            flake=noise(rng,im.size,3,2)+.21*grain+(y-378)*.051
            rgb[(flake>.96)&(y>347)]=[144,106,72]
            rgb[(flake>1.34)&(y>347)]=[82,61,44]
    return Image.fromarray(np.uint8(np.clip(rgb,0,255)))

def scuffs(im,rng,x,y,w):
    d=ImageDraw.Draw(im,'RGBA')
    for _ in range(25):
        a,b=x+rng.randrange(w-26),y-rng.randrange(12)
        d.line((a,b,a+rng.randrange(4,26),b+rng.randrange(-3,3)),
               rng.choice([(38,26,17,93),(217,199,164,50),(77,60,46,74)]))

def foliage(d,rng,x,y,size,flowers=False):
    for _ in range(size):
        u=x+rng.randint(-size,size)
        v=y-rng.randint(size//2,2*size)
        d.line((x,y,u,v),fill=(59,81,44),width=2)
        dx=rng.randint(3,8)
        d.polygon([(u,v+8),(u-dx,v),(u-3,v-10),(u+3,v-4)],
                  rng.choice([(74,104,57),(33,68,48),(130,148,69),(90,127,81)]))
        if flowers and rng.random()<.54:
            c=rng.choice([(207,91,97),(242,205,127),(246,231,211),(159,85,113)])
            for j in range(5):
                a=u+4*math.cos(j*1.257)
                b=v+4*math.sin(j*1.257)
                d.ellipse((a-3,b-3,a+3,b+3),lit(c,rng.uniform(.72,1.12)))
            d.ellipse((u-2,v-2,u+2,v+2),(218,146,52))
    d.polygon([(x-size*.55,y),(x+size*.55,y),(x+size*.4,y+size),(x-size*.4,y+size)],(135,77,51))
    d.rectangle((x-size*.6,y,x+size*.6,y+4),fill=(193,123,82))

def window(i):
    rng=random.Random(75+i)
    frame=rng.choice([(220,213,198),(190,181,160),(231,229,212),(101,111,105),(128,139,145)])
    pane=rng.choice([(53,74,86),(44,61,72),(47,60,67),(68,86,99)])
    pic=Image.new('RGB',(256,384),(78,69,55))
    d=ImageDraw.Draw(pic)
    moulding(d,(5,6,250,378),4,frame)
    moulding(d,(13,14,242,371),5,lit(frame,.93))
    for y in range(20,365):
        d.line((19,y,236,y),fill=mix(lit(pane,1.4),lit(pane,.35),y/384))
    ridge=rng.randint(88,230)
    d.polygon([(19,ridge),(110,ridge-56),(236,ridge+13),(236,364),(19,364)],fill=lit(pane,.61))
    d.rectangle((61,ridge-58,84,ridge),fill=lit(pane,.65))
    if i%4==0:
        d.rectangle((23,235,236,362),fill=(127,91,51))
        for x in range(24,231,20):d.rectangle((x,244,x+12,318),fill=(83,75,55))
    if i not in (0,5,6):
        tint=rng.choice([(210,203,177),(189,181,176),(146,116,100),(132,148,137)])
        for x,side in [(19,1),(235,-1)]:
            reach=rng.randint(40,90)
            for k in range(0,reach,2):
                c=lit(mix(tint,pane,.32),(.64+.17*math.cos(k*.53))*(1-.18*k/reach))
                d.line([(x+side*k,20),(x+side*k*.59,179),(x+side*k*.7,252),(x+side*k,363)],fill=c,width=3)
    if i in (0,2,5,9,11):
        foliage(d,rng,rng.choice([79,170]),336,26,i%2)
    for x in (20,128,235):
        moulding(d,(x-5,16,x+5,366),2,frame)
    rows=3 if i%3 else 4
    for j in range(1,rows):
        y=18+345*j//rows
        d.rectangle((19,y+4,236,y+6),fill=lit(frame,.35))
        moulding(d,(19,y-4,236,y+3),2,frame)
    if i==6:
        for y in range(19,258,8):
            moulding(d,(18,y,237,y+7),2,lit(frame,.82))
    d.line((1,1,1,382),fill=(61,52,47),width=4)
    d.line((1,2,252,2),fill=(59,48,42),width=6)
    d.line((245,376,245,0),fill=lit(frame,.72),width=2)
    glass=[]
    for a,b in ((26,122),(134,229)):
        for j in range(rows):
            top=max(259 if i==6 else 20,22+345*j//rows if j else 20)
            glass.append((a,top,b,13+345*(j+1)//rows if j+1<rows else 364))
    pic=coated(pic,400+i,base=21,glass=glass)
    d=ImageDraw.Draw(pic,'RGBA')
    for x in (24,122,134,231):
        for _ in range(35):
            u=x+rng.gauss(0,6)
            y=369-abs(rng.gauss(0,9))
            d.ellipse((u,y,u+1.6,y+1.6),outline=rng.choice([(237,222,189,76),(54,42,30,85)]))
    return pic

def door(i):
    c=paints[i%len(paints)]
    im=Image.new('RGB',(256,384),(53,44,43))
    d=ImageDraw.Draw(im)
    moulding(d,(6,3,250,383),4,lit(c,1.12))
    moulding(d,(15,12,241,383),4,c)
    for x in (31,129):
        if i%3:
            moulding(d,(x,33,x+91,207),4,lit(c,1.4))
            for y in range(37,204):
                d.line((x+4,y,x+87,y),fill=mix((78,96,98),(25,33,33),(y-37)/166))
            for j in range(1,4):
                moulding(d,(x,32+j*42,x+91,35+j*42),1,lit(c,1.3))
            moulding(d,(x+43,32,x+46,208),1,lit(c,1.5))
        else:moulding(d,(x,32,x+91,211),9,lit(c,.8))
        moulding(d,(x,232,x+91,354),8,lit(c,.94))
    x=39 if i%2 else 215
    panes=[(a,y,b,z) for a,b in ((35,73),(78,118),(133,171),(176,216))
           for y,z in ((37,73),(78,115),(120,157),(162,203))] if i%3 else []
    im=coated(im,200+i,base=89,touches=[(x,215,19,24),(127,221,56,11)],glass=panes)
    d=ImageDraw.Draw(im)
    moulding(d,(86,214,167,225),3,(175,142,88))
    d.rectangle((89,217,164,222),fill=(51,47,38))
    moulding(d,(20,365,236,380),2,(145,114,70))
    for j in range(-7,8):
        for k in range(-8,8):
            z=64-(k+.5)**2-j*j
            if z>0:d.point((x+k,214+j),lit((194,147,77),.46+.064*math.sqrt(z)-.042*j-.034*k))
    d.ellipse((x-5,209,x-1,212),fill=(250,225,171))
    scuffs(im,random.Random(i),20,380,216)
    return im

def shutter(i):
    c=shutters[i%len(shutters)]
    im=Image.new('RGB',(256,384),tuple(c))
    d=ImageDraw.Draw(im)
    rng=random.Random(300+i)
    for x in (0,128):
        moulding(d,(x+1,1,x+126,382),3,c)
        if i%4:
            for y in (14,202):
                for yy in range(y,y+166,6):
                    dust=rng.uniform(.92,1.08)
                    for k,gain in enumerate((.47,.66,.79,.87,1.06,1.12)):
                        d.line((x+13,yy+k,x+114,yy+k),fill=lit(c,gain*dust))
        else:
            for xx in range(x+12,x+121,21):
                d.rectangle((xx,1,xx+1,382),fill=lit(c,.64))
            for yy in (54,298):
                moulding(d,(x+4,yy,x+122,yy+17),2,c)
    im=coated(im,300+i,base=51,shutter_age=(.36,.71,1,.48)[i%4])
    d=ImageDraw.Draw(im)
    for x in (0,128):
        for y in (28,349):
            moulding(d,(x+95,y,x+127,y+5),1,(49,53,52))
            for u in (x+100,x+123):
                d.ellipse((u-2,y+1,u+2,y+4),fill=(98,81,66))
                d.line((u-1,y+1,u+1,y+1),fill=(153,147,130))
    return im

def trade(name):
    key=unicodedata.normalize('NFKD',name.casefold()).encode('ascii','ignore').decode()
    for category,words in (
        ('bakery',('boulanger','patiss','rabelais','mercier')),
        ('pharmacy',('pharmac',)),
        ('optician',('optique','audilab')),
        ('salon',('coiff','salon')),
        ('cellar',('fromag','vins','gourmand','caviste')),
        ('office',('banque','credit','assur','axa','immobil','conduite','auto-ecole')),
        ('flowers',('fleur','bouquet','marguerite')),
        ('bistro',('cafe','brasserie','restaurant','hermine','halles','conciergerie',
                   'fringale','james','reinitas','agapes','bar '))):
        if any(word in key for word in words):return category
    return 'atelier'

def bottle(d,rng,x,y,height):
    body=rng.choice([(67,81,43),(48,55,33),(106,53,38),(53,56,52),(88,44,37)])
    a=y-height
    d.rounded_rectangle((x-5,a+9,x+5,y),4,body)
    d.rectangle((x-2,a,x+2,a+11),body)
    d.line((x-3,a+12,x-3,y-2),lit(body,1.88))
    d.rectangle((x-2,a,x+2,a+4),rng.choice([(182,113,45),(153,46,36),(180,158,103)]))
    d.rectangle((x-4,y-15,x+4,y-6),rng.choice([(207,185,137),(151,129,91),(111,86,66)]))
    d.line((x-2,y-12,x+2,y-12),body)

def shelf(d,w,y,c):
    d.rectangle((0,y,w,y+8),lit(c,.44))
    d.rectangle((0,y,w,y+4),c)
    d.line((0,y,w,y),lit(c,1.35))

def pendant(d,x,y):
    d.line((x,0,x,y),(39,32,28),2)
    d.ellipse((x-8,y,x+8,y+12),(255,237,182))
    d.pieslice((x-19,y-11,x+19,y+19),180,360,(165,105,51))
    d.line((x-18,y+4,x+18,y+4),(255,201,104),2)

def bread(d,rng,w,right):
    for x in range(0,w,18):d.line((x,0,x,216),(71,44,27),2)
    for x in range(28,w,134):pendant(d,x,rng.randint(27,39))
    for j,y in enumerate((119,162,204)):
        if j==0 and not right:
            for x in range(8,w,13):
                top=y-rng.randint(48,76)
                u=x+rng.randint(-9,9)
                d.line((x,y,u,top),(161,81,27),11)
                d.line((x-2,y,u-2,top),(226,157,72),7)
                for k in range(4):
                    v=(k+.5)/4
                    a,b=x+(u-x)*v,y+(top-y)*v
                    d.line((a-3,b+3,a+2,b-4),(254,217,143),2)
            d.rectangle((0,y-18,w,y),(119,72,37))
            d.line((0,y-18,w,y-18),(217,152,91),3)
        else:
            for x in range(19,w,36):
                c=lit((207,125,44),rng.uniform(.8,1.16))
                h=rng.randint(15,22)
                if right:
                    d.rounded_rectangle((x-14,y-h,x+14,y),5,c)
                    d.ellipse((x-14,y-h-4,x+14,y-h+5),(244,208,139))
                    for a in range(-9,10,6):
                        d.ellipse((x+a-3,y-h-7,x+a+3,y-h),rng.choice([(146,36,37),(196,72,39),(102,47,28)]))
                else:
                    d.ellipse((x-16,y-h,x+16,y+3),c)
                    d.arc((x-16,y-h,x+16,y+3),190,336,(255,207,123),3)
                    for a in (-7,0,7):d.line((x+a-2,y-5,x+a+2,y-h+3),(250,203,132),2)
        shelf(d,w,y,(145,86,41))
        for x in range(28,w,104):d.rectangle((x-7,y-3,x+7,y+6),(230,213,181))

def bistro(d,rng,w,right,i):
    # The chalkboard and the bistro table belong to opposite bays.
    for y in ((93,143) if i%2 else (122,)):
        for x in range(12,w,16):
            if rng.random()>.19:bottle(d,rng,x,y,rng.randrange(31,49))
        shelf(d,w,y,(121,72,45))
    for x in range(31,w,67 if i%2 else 134):pendant(d,x,rng.randrange(23,43))
    if right:
        for x in ((94,218) if i%2 else (35,166)):
            cloth=rng.choice([(189,147,95),(208,183,148),(157,92,66)])
            d.ellipse((x-45,135,x-9,197),(60,35,27),outline=(150,98,57),width=4)
            d.ellipse((x+9,135,x+45,197),(60,35,27),outline=(150,98,57),width=4)
            d.polygon([(x-46,168),(x+46,168),(x+53,216),(x-53,216)],cloth)
            for u in (-37,-32,32,37):d.line((x+u,169,x+u*1.14,215),lit(cloth,.72),2)
            d.ellipse((x-46,160,x+46,177),lit(cloth,1.17))
            if i%3==0:foliage(d,rng,x,154,13,True)
            else:bottle(d,rng,x,167,42)
            for u in (x-20,x+20):
                d.arc((u-6,146,u+6,160),0,180,(245,214,178),2)
                d.line((u,159,u,168),(245,214,178))
                d.line((u-4,168,u+4,168),(245,214,178))
    else:
        centre=94 if w>200 else 31
        if w>200 and i%2:centre=163
        d.rectangle((centre-57,67,centre+57,199),(41,43,38),outline=(151,94,58),width=5)
        label(d,(centre-45,79,centre+45,94),('La carte','Le menu','Le marché')[i%3],(226,188,119),'georgiai',False)
        for k,t in enumerate(('Entrées','Plat du jour','Desserts','Vins au verre')):
            y=107+20*k
            label(d,(centre-42,y,centre+42,y+10),t,(224,216,190),'georgiai',False)
            d.line((centre-19,y+14,centre+19,y+14),(128,117,91))

def dispensary(d,rng,w,right):
    for y in (96,137,178,211):
        for x in range(5,w-11,14):
            h=rng.randint(16,30)
            d.rectangle((x,y-h,x+12,y),lit((223,226,210),rng.uniform(.82,1.08)))
            d.rectangle((x,y-h+4,x+12,y-h+8),rng.choice([(74,137,127),(65,112,150),(201,152,98)]))
        shelf(d,w,y,(181,190,177))
    if not right:
        x=95
        for a,b in ((12,34),(34,12)):
            d.rectangle((x-a,108-b,x+a,108+b),(41,163,105))
            d.rectangle((x-a+4,112-b,x+a-4,104+b),(88,215,146))

def eyewear(d,rng,w,right):
    for x in range(31,w,67):
        d.rounded_rectangle((x-27,19,x+27,209),9,(193,187,165),outline=(235,220,181),width=3)
        for y in (43,87,125,166,196):
            color=rng.choice([(59,37,35),(85,69,51),(33,73,71),(125,55,40)])
            r=rng.randint(6,10)
            d.line((x-5,y-2,x+5,y-2),color,2)
            for u in (x-13,x+13):
                d.rounded_rectangle((u-10,y-r,u+10,y+r),r if right else 5,
                    fill=(62,57,51) if right and y<166 else (173,179,164),outline=color,width=2)
                d.line((u-6,y-2,u-2,y-r+3),(221,219,196),1)
            d.line((x-20,y+14,x+20,y+14),(125,92,62),2)

def salon(d,rng,w,right):
    for x in range(61,w,134):
        d.rounded_rectangle((x-46,16,x+46,154),42,(100,119,124),outline=(183,135,86),width=5)
        d.polygon([(x-40,85),(x+13,26),(x+34,43),(x-40,122)],(146,155,147))
        for u in (x-52,x+52):
            for y in (46,83,120):
                d.ellipse((u-5,y-9,u+5,y+9),(251,220,157))
        for u in range(x-39,x+40,15):bottle(d,rng,u,151,rng.randrange(21,34))
        d.rounded_rectangle((x-34,161,x+34,205),11,(53,39,35) if right else (109,56,43))
        d.line((x-25,166,x+25,166),(147,101,77),2)
        d.line((x,205,x,216),(172,154,117),6)
    shelf(d,w,152,(144,93,61))

def cellar(d,rng,w,right):
    for x in range(-216,w+216,42):
        for s in (-1,1):
            d.line((x,0,x+s*216,216),(133,82,43),5)
            d.line((x,0,x+s*216,216),(183,128,73))
    for y in range(21,194,42):
        for x in range(20,w,42):
            if rng.random()>.8:continue
            for u,v in ((x,y-8),(x-7,y+3),(x+7,y+3)):
                d.ellipse((u-6,v-6,u+6,v+6),(37,32,23),outline=(84,78,59))
                d.ellipse((u-2,v-2,u+2,v+2),(139,103,71))
    if right:
        for x in range(31,w,65):
            for j in range(rng.randint(2,4)):
                y=198-j*20
                d.rounded_rectangle((x-26,y-19,x+26,y),6,(185,116,43))
                d.ellipse((x-26,y-24,x+26,y-12),(238,198,120))
                d.ellipse((x-8,y-15,x+8,y-5),(172,61,38))
    else:
        for x in range(12,w,18):bottle(d,rng,x,198,rng.randrange(49,71))
    shelf(d,w,199,(146,97,54))

def notices(d,rng,w,right):
    for y in range(5,198,8):
        d.line((0,y,w,y),(191,191,173),5)
        d.line((0,y-2,w,y-2),(227,217,193))
    for x in range(30,w,67):
        d.line((x,0,x,204),(95,99,94))
        for y in ((86,155) if right else (110,)):
            d.rectangle((x-27,y-30,x+27,y+30),(233,224,202),outline=(60,75,77),width=3)
            ink=rng.choice([(71,116,109),(61,85,110),(172,75,45)])
            d.rectangle((x-20,y-21,x+20,y-14),ink)
            d.rectangle((x-20,y-9,x+1,y+8),lit(ink,1.3))
            for v in range(y+13,y+23,4):d.line((x-20,v,x+15,v),(122,124,111))
    shelf(d,w,203,(81,92,96))

def atelier(d,rng,w,right):
    if right:
        for y in (105,149,193):
            for x in range(20,w,38):
                c=rng.choice([(152,93,56),(106,132,107),(211,156,111),(146,67,66)])
                d.rectangle((x-13,y-26,x+13,y),c)
                d.rectangle((x-15,y-29,x+15,y-23),lit(c,1.2))
                d.line((x,y-29,x,y),(235,196,131),3)
                for s in (-1,1):d.ellipse((x+6*s-6,y-37,x+6*s+6,y-29),outline=(219,178,105),width=2)
            shelf(d,w,y,(144,104,75))
    else:
        d.line((0,43,w,43),(205,155,96),3)
        for x in range(31,w,49):
            c=rng.choice([(154,75,49),(67,103,97),(191,140,105),(184,170,136),(73,69,80)])
            y=rng.randint(166,208)
            d.line([(x,42),(x,55),(x-30,70),(x+30,70),(x,55)],(197,163,121),2)
            d.polygon([(x-10,63),(x,74),(x+10,63),(x+32,72),(x+39,109),(x+22,117),
                       (x+16,99),(x+25,y),(x-24,y),(x-17,97),(x-26,123),(x-36,115),(x-30,71)],c)
            for u in (-15,-10,11):d.line((x+u,89,x+u*1.4,y-2),lit(c,.81),3)

def decals(pic,i):
    d=ImageDraw.Draw(pic,'RGBA')
    rng=random.Random(803+i)
    if i%4 in (0,1):
        cx=rng.choice((348,411))
        y=rng.randint(172,202)
        d.line([(cx-19,y),(cx,153),(cx+19,y)],(230,216,183,161))
        d.rounded_rectangle((cx-25,y,cx+25,y+17),3,(33,59,54),outline=(215,188,128))
        label(d,(cx-22,y+3,cx+22,y+14),'Fermé' if i in (0,8) else 'Ouvert',(255,231,184),'arialbd')
    if i%3==2 or i in (16,18,27):
        x,y=rng.choice((40,241,494,681)),rng.randint(205,241)
        d.rectangle((x,y,x+36,y+47),(225,215,189,222))
        label(d,(x+1,y+4,x+35,y+11),'Horaires',(53,63,59),'arialbd')
        for k in range(5):d.line((x+5,y+16+5*k,x+29-k%2*4,y+16+5*k),(95,90,75,164))
        for a,b in ((x+1,y),(x+31,y+46)):
            d.line((a-5,b+3,a+7,b-4),(233,204,138,121),4)
    if i%5 in (1,2,4):
        x,y=rng.choice((321,388,416)),rng.randint(254,282)
        d.rectangle((x,y,x+17,y+11),(45,86,124),outline=(183,191,173))
        label(d,(x+2,y+2,x+15,y+9),'CB',(228,231,214),'arialbd')
    if i%4!=3:
        x=rng.choice((43,197,513,692))
        for k in (0,29):
            y=rng.randint(265,286)
            d.line((x+k,y,x+k+8,y-6),(218,178,98,51),5)

def display(category,i,bay,width):
    rng=random.Random(3701+i*3+bay)
    cool=category in ('pharmacy','optician','office')
    wall=(91,120,121) if cool else rng.choice([(87,57,38),(77,62,49),(94,66,47),(66,69,55)])
    pic=Image.new('RGB',(width,216),wall)
    d=ImageDraw.Draw(pic)
    for y in range(216):d.line((0,y,width,y),lit(wall,.57+.57*math.sin(y*.016)))
    right=(bay==2)^(i%3==1)
    if bay==1:
        # A recessed doorway, with a far lit partition instead of stock in the aisle.
        d.rectangle((19,21,width-19,180),lit(wall,.62),outline=lit(wall,1.3),width=4)
        for x in (29,70):
            d.rectangle((x,33,x+33,142),lit(wall,1.37),outline=lit(wall,.54),width=2)
            for y in (70,106):d.line((x,y,x+33,y),lit(wall,.48),3)
        if not cool:pendant(d,rng.choice((34,96)),36)
        if category in ('salon','office','optician'):
            for y in range(35,rng.randrange(80,141),6):
                d.line((31,y,101,y),lit(wall,1.9),3)
        if category in ('bakery','cellar','atelier'):
            for y in (112,156):
                for x in range(33,103,15):bottle(d,rng,x,y,rng.randrange(24,38))
                shelf(d,width,y,(116,75,47))
        if i%2:foliage(d,rng,112,164,18)
        for x in range(-130,260,41):d.line(((x+201)//4,181,x,216),lit(wall,.56))
    elif category=='bistro':bistro(d,rng,width,right,i)
    elif category=='flowers':
        for y in (91,143,189):
            for x in range(22,width,53):
                foliage(d,rng,x+rng.randint(-8,8),y,rng.randint(21,34),True)
    else:
        draw={'bakery':bread,'salon':salon,'cellar':cellar,'atelier':atelier,'office':notices,
              'optician':eyewear,'pharmacy':dispensary}[category]
        draw(d,rng,width,right)
    # Amber pools on the stock behind a cool, very faint reflection of the street.
    halo=pic.convert('L').point(lambda l:max(0,l-148)).filter(ImageFilter.GaussianBlur(7))
    rgb=np.array(pic.filter(ImageFilter.GaussianBlur(.52)),dtype='f4')
    y,x=np.ogrid[:216,:width]
    light=np.exp(-((y-86)/101)**2)*(.72+.28*np.cos((x-30)*math.pi/66))
    vignette=np.clip(np.minimum(x,width-1-x)/20,0,1)*np.clip(np.minimum(y,215-y)/25,0,1)
    rgb*=(.55+.28*vignette+.21*light)[...,None]
    rgb+=np.asarray(halo)[...,None]*np.array([.56,.42,.25])
    rgb+=np.exp(-y/105)[...,None]*np.array([23,34,41])
    pic=Image.fromarray(np.uint8(np.clip(rgb,0,255)))
    d=ImageDraw.Draw(pic,'RGBA')
    a=rng.randrange(29,width-40)
    d.polygon([(a,0),(a+41,0),(a-9,216),(a-37,216)],(167,201,218,25))
    d.polygon([(0,67),(width*.42,15),(width,76),(width,136),(0,128)],(55,83,98,37))
    return pic

BAYS=((20,296),(307,460),(471,746))
def shop(name,i):
    c=paints[(i*7+1)%len(paints)]
    im=Image.new('RGB',(768,384),tuple(c))
    d=ImageDraw.Draw(im)
    sign=(244,225,182) if sum(c)<470 else (51,60,60)
    moulding(d,(1,1,766,382),5,c)
    moulding(d,(6,4,761,66),4,lit(c,1.03))
    for y in (10,60):d.line((11,y,755,y),fill=lit(sign,.8))
    label(d,(24,11,744,58),name,sign,'georgia' if i%3 else 'bahnschrift')
    category=trade(name)
    for bay,(x,u) in enumerate(BAYS):
        moulding(d,(x,74,u,377),5,lit(c,1.12))
        d.rectangle((x+9,85,u-9,304),fill=(38,45,46))
        im.paste(display(category,i,bay,u-x-19),(x+10,86))
        moulding(d,(x+10,312,u-10,366),5,lit(c,.94))
    decals(im,i)
    for x,u in BAYS:
        moulding(d,(x+9,149,u-9,154),1,lit(c,1.23))
        for xx in range(x+70,u-15,68):
            moulding(d,(xx-1,82,xx+2,304),1,lit(c,1.15))
    for y in (2,67,73,373):d.line((0,y,767,y),fill=lit(c,.58),width=3)
    panes=[]
    for a,b in BAYS:
        left=a+10
        for bar in [*range(a+70,b-15,68),b-8]:
            panes.extend([(left,86,bar-2,148),(left,155,bar-2,301)])
            left=bar+3
    im=coated(im,800+i,base=78,touches=[(441,230,17,43),(442,259,12,16)],glass=panes)
    moulding(ImageDraw.Draw(im),(439,205,444,263),2,(218,183,112))
    scuffs(im,random.Random(210+i),318,371,132)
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
    atlas.save(TEX/'facades.webp',quality=92,method=4)
    return uv

if __name__=='__main__':
    uv=create(CAPTIONS)
    print(f'facades.webp: 3072x4096 RGB, {len(uv)} panels, {len(CAPTIONS)} shopfronts')
