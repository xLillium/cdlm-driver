"""Eight original interiors for the upper windows on Rue Gambetta.

A room is a 3.76 × 3.12 × 3.14 metre stage. X follows the window, Y goes
in and Z is up. Collections are independent depth layers. Rebuild the
editable scenes with Blender and bake the projections with scripts/interior_bake.py.
No imagery, surveyed interior layouts or external assets are used here.
"""
from collections import defaultdict
from pathlib import Path
from math import cos,sin,pi,tau,sqrt
import random

W,D,H=3.76,3.12,3.14
R=W/2
SILL=.78
LAYERS=('Fond','Gauche','Droite','Plafond','Sol','Meubles','Suspension','Voilage')
TITLES=('Bibliothèque','Atelier','Cuisine','Salon','Musique','Jardin d’hiver','Bureau','Combles')
PAL=[
  (0x4d736a,0xe5d6b7,0x793f2f,0xdbc699),
  (0xe6c6a9,0xf5ebd6,0x587c81,0xd3c0a2),
  (0xd4d8c8,0xf8ebd4,0x416768,0xd39360),
  (0xb37564,0xecd8bd,0x254942,0x924631),
  (0x49617c,0xefd9bb,0x382820,0xc0ad80),
  (0x95ac94,0xefe9d4,0x27676c,0xd6c691),
  (0xc3ac78,0xf4deaf,0x60402d,0x306168),
  (0xb9a894,0xf1dfc2,0x593522,0xc99a74)]
OAK=0x9b6240
WALNUT=0x542e21
GOLD=0xd09b4e
IVORY=0xf5e2bd
INK=0x211d20
SAGE=0x677c64
CLAY=0xa4492c
ENAMEL=0x356972
CLOTH=0xf1e3cc
BOOKS=[0x963c32,0xddb570,0x426b62,0x713630,0x425469,0xabb7ac,0x915c35,0x513443,0x976937,0xe5d9bb]


def mix(c,k):
    return sum(min(255,int(((c>>s)&255)*k))<<s for s in (16,8,0))


class Room:
    def __init__(self,index):
        self.i=index
        self.title=TITLES[index]
        self.r=random.Random(7417+113*index)
        self.wall,self.trim,self.paint,self.fabric=PAL[index]
        self.items=defaultdict(list)
        self.lights=[]
        self.layer(0,'Fond')

    def layer(self,i,label):
        self.side=i
        self.label=label

    def mesh(self,pts,faces,c,mat='paint'):
        self.items[self.side,self.label].append((c,mat,pts,faces))

    def box(self,x,y,z,w,d,h,c,mat='paint'):
        u,v,t=w*.5,d*.5,h*.5
        pts=[(x+a*u,y+b*v,z+j*t) for j in (-1,1) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        self.mesh(pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c,mat)

    def lathe(self,x,y,z,profile,c,mat='paint',n=16,aspect=1.,pleat=0):
        v=[]
        for t,r in profile:
            for j in range(n):
                theta=tau*j/n
                k=r*(1+pleat*(-1)**j)
                v.append((x+k*cos(theta),y+k*sin(theta)*aspect,z+t))
        count=len(v)-n
        f=[tuple(reversed(range(n))),tuple(range(count,count+n))]
        for i in range(0,count,n):
            for j in range(n):
                a=i+j;b=i+(j+1)%n
                f.append((a,b,b+n,a+n))
        self.mesh(v,f,c,mat)

    def orb(self,x,y,z,r,c,mat='paint',ry=1.,rz=1.,n=14):
        self.lathe(x,y,z,[(r*rz*sin(t*pi/10),r*cos(t*pi/10)) for t in range(-4,5)],c,mat,n,ry)

    def stem(self,p,q,r,c,mat='paint',n=6):
        x,y,z=[b-a for a,b in zip(p,q)]
        h=sqrt(x*x+y*y+z*z)
        d=sqrt(x*x+y*y)
        u=(-y/d,x/d,0.) if d>1.e-6 else (1.,0.,0.)
        v=(-z*u[1]/h,z*u[0]/h,(x*u[1]-y*u[0])/h)
        points=[]
        for base in [p,q]:
            for j in range(n):
                a=tau*j/n
                points.append(tuple(b+r*(cos(a)*m+sin(a)*t)for b,m,t in zip(base,u,v)))
        self.mesh(points,[tuple(reversed(range(n))),tuple(range(n,2*n))]+
                  [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],c,mat)

    def panel(self,x,y,z,w,h,b,c,mat='paint'):
        for s in (-1,1):
            self.box(x+s*(w-b)*.5,y,z,b,b*.94,h,c,mat)
            self.box(x,y,z+s*(h-b)*.5,w-2*b,b*.94,b,c,mat)

    def frame(self,x,y,z,w,h,kind=0):
        # Original small studies of the river, fields and evening hillside.
        c=GOLD if kind%2 else WALNUT
        self.box(x,y,z,w,.031,h,IVORY)
        self.panel(x,y-.025,z,w+.023,h+.023,.047,c,'wood')
        self.panel(x,y-.035,z,w-.051,h-.051,.012,mix(GOLD,1.21),'metal')
        a=w-.135;b=h-.135
        if kind==2:
            self.box(x,y-.019,z,a,.013,b,0x455b60,'mirror')
            self.orb(x-.13*a,y-.035,z+.14*b,a*.26,0x788c88,ry=.01,rz=.68)
            return
        sky=[0x9ebbc0,0xe6c779,0xaed0d5,0xa78b9a][kind%4]
        self.box(x,y-.021,z,a,.012,b,sky,'paper')
        self.orb(x+.235*a,y-.039,z+.222*b,b*.103,0xffeac5,ry=.014)
        for i,(high,col) in enumerate([(.53,0x7d8f81),(.45,0x486766),(.34,0x97adad),(.15,0x79784e)]):
            for j in range(34):
                t=j/34
                size=b*(high+.043*sin(t*8.15+i+kind)+self.r.random()*.018)
                self.box(x+(t-.486)*a,y-.032-.002*i,z-b/2+size/2,a*.031,.002,size,mix(col,self.r.uniform(.91,1.09)),'paper')
        for s in [-.31,-.23,-.37]:
            self.orb(x+s*a,y-.043,z-.01*b,.032*a,0x2a4841,ry=.08,rz=3.7)

    def bookcase(self,x,y,w,z=.74,h=2.06,rows=5):
        c=self.paint if self.i!=6 else WALNUT
        self.box(x,y+.13,z+h*.5,w,.11,h,mix(c,.54),'wood')
        for j in [-1,1]:
            self.box(x+j*(w-.053)*.5,y,z+h*.5,.053,.31,h+.066,c,'wood')
        for i in range(rows+1):
            level=z+h*i/rows
            self.box(x,y,level,w,.33,.041,mix(c,1.23),'wood')
            if i==rows:break
            u=x-w/2+.065
            while u<x+w/2-.117:
                if self.r.random()<.111:u+=.09
                t=self.r.uniform(.027,.081)
                if u+t>x+w/2-.048:break
                rise=h/rows*self.r.uniform(.55,.855)
                d=self.r.uniform(.162,.221)
                col=self.r.choice(BOOKS)
                self.box(u+t/2,y+.05-d/2,level+.022+rise*.5,t-.002,d,rise,col,'paper')
                if self.r.random()<.62:
                    for q in [.26,.81]:
                        self.box(u+t/2,y+.049-d,level+.022+q*rise,t*.82,.006,.014,self.r.choice([GOLD,IVORY]),'metal')
                u+=t
        self.box(x,y-.017,z+h+.054,w+.104,.37,.075,mix(c,1.10),'wood')
        self.box(x,y-.01,z+h+.105,w+.161,.4,.036,mix(c,1.42),'wood')
        self.box(x,y,z*.5,w,.30,z,c,'wood')
        for u in [-.25,.25]:
            self.panel(x+w*u,y-.166,z*.51,w*.46,z-.14,.031,mix(c,1.32),'wood')
            self.orb(x+w*u*.22,y-.19,z*.61,.027,GOLD,'metal',n=8)

    def vase(self,x,y,z,h,c,form=0):
        a=[[(0,.19),(.03,.213),(.39,.331),(.66,.294),(.85,.117),(.98,.118),(1.,.139)],
           [(0,.18),(.05,.18),(.12,.25),(.67,.249),(.76,.116),(.98,.105),(1,.123)],
           [(0,.31),(.06,.32),(.73,.421),(.78,.477),(.91,.475),(.94,.39),(1,.38)]][form]
        self.lathe(x,y,z,[(q*h,r*h)for q,r in a],c,'glaze')
        self.lathe(x,y,z,[(.981*h,a[-1][1]*h+.004),(h+.006,a[-1][1]*h+.004)],mix(c,1.35),'glaze')

    def plant(self,x,y,z,h,c,flower=False,trail=False):
        self.vase(x,y,z,h*.32,c,2)
        r=self.r
        for j in range(14 if trail else 9):
            a=2.39996*j
            stem=(x,y,z+h*.28)
            end=h*r.uniform(.58,.98)
            spread=h*r.uniform(.24,.56)
            for i in range(1,6):
                q=i*.20
                height=q*(end-h*.24)
                if trail:height-=h*q*q*r.uniform(.92,1.28)
                elif not flower:height-=h*q*q*.18
                u=x+spread*cos(a)*q
                v=y+spread*sin(a)*q*.63
                t=z+.28*h+height
                self.stem(stem,(u,v,t),h*.006,0x53632a,'leaf',4)
                stem=(u,v,t)
                d=.116*h*(1 if i>2 else .81)
                if flower and i>3:continue
                k=a+1.3*(-1)**i
                dx,dy=cos(k)*d,sin(k)*d
                col=r.choice([0x405e2f,0x4e7334,0x688541,0x78914b,0x3e613b])
                self.mesh([stem,(u+.62*dx-.48*dy,v+.62*dy+.48*dx,t+.18*d),
                    (u+1.63*dx,v+1.63*dy,t+d*(.04 if trail else .81)),
                    (u+.6*dx+.46*dy,v+.6*dy-.46*dx,t+.39*d),
                    (u+.81*dx,v+.81*dy,t+.57*d)],
                    [(0,1,4),(1,2,4),(2,3,4),(3,0,4)],col,'leaf')
            if flower:
                for i in range(5):
                    b=tau*i/5
                    self.orb(u+cos(b)*.035*h,v-.013*i,t+sin(b)*.035*h,.036*h,
                        [0xebc178,0xc45745,0xf6e3bc][j%3],'petal',ry=.51,n=5)
                self.orb(u,v-.07,t,.018*h,0xb3742a,n=5)

    def lamp(self,x,y,z,size,c,shape=0,hang=True):
        if hang:
            self.stem((x,y,z+.03),(x,y,H-.016),.009,INK)
            self.lathe(x,y,H-.11,[(0,.025),(.04,.053),(.10,.126)],mix(GOLD,.61),'metal')
        r=size
        if shape==0:
            self.lathe(x,y,z,[(-r*.31,r),(.69*r,.65*r)],c,'shade',40,pleat=.031)
            self.lathe(x,y,z,[(-r*.33,r),(-r*.29,r)],mix(c,.55),'metal',30)
        elif shape==1:
            self.orb(x,y,z,r*.84,c,'shade',rz=1.09,n=32)
            for q in range(-6,7):
                t=q*r*.113
                k=r*sqrt(max(.0,.84**2-(t/r/1.09)**2))
                self.lathe(x,y,z,[(t-.004,k+.004),(t+.004,k+.004)],mix(c,.72),'paper',24)
        else:
            self.lathe(x,y,z,[(-r*.34,r),(-r*.25,r),(.16*r,.38*r),(.43*r,.36*r)],c,'glaze',24)
            self.lathe(x,y,z,[(-r*.362,r),(-r*.34,r)],IVORY,'shade',24)
        if hang:
            self.lathe(x,y,z,[(.32*r,.05),(.58*r,.041),(.81*r,.029)],GOLD,'metal')
        self.orb(x,y,z-.32*r,.065,0xffefd7,'bulb')
        self.lights.append((x,y,z-.46*r,1. if hang else .54))

    def shell(self):
        c=self.wall
        self.layer(0,'Cimaise et lambris')
        self.box(0,D+.03,H/2,W+.14,.06,H+.1,c,'plaster')
        self.box(0,D-.018,.455,W,.035,.91,mix(c,.77),'wood')
        for j in range(8):
            self.panel(-R+W*(j+.5)/8,D-.055,.45,.389,.672,.032,mix(c,1.08),'wood')
        for z,h,d in [(.09,.18,.076),(.87,.098,.065),(.94,.027,.093),
                      (H-.223,.026,.072),(H-.142,.122,.061),(H-.077,.049,.097),(H-.03,.061,.145)]:
            self.box(0,D-d/2,z,W,d,h,self.trim,'wood')
        for side in (-1,1):
            self.layer(1 if side<0 else 2,'Mur et porte')
            at=lambda gap:side*(R-gap)
            self.box(at(-.03),D/2,H/2,.06,D+.018,H+.1,mix(c,.928),'plaster')
            self.box(at(.018),D/2,.455,.036,D,.91,mix(c,.72),'wood')
            for z,h,d in [(.09,.18,.066),(.848,.083,.061),(.913,.042,.085),
                          (H-.221,.03,.066),(H-.153,.112,.054),(H-.072,.054,.096),(H-.032,.065,.146)]:
                self.box(at(d/2),D/2,z,d,D,h,self.trim,'wood')
            if side==(-1 if self.i%2 else 1):
                y=1.86
                self.box(at(.056),y,1.129,.043,1.013,2.26,self.paint,'wood')
                for dx in (-.552,.552):
                    self.box(at(.069),y+dx,1.162,.138,.102,2.324,self.trim,'wood')
                self.box(at(.072),y,2.295,.144,1.203,.113,self.trim)
                for z,h in [(.53,.743),(1.618,.993)]:
                    for q in (-.367,.367):
                        self.box(at(.095),y+q,z,.042,.04,h,mix(self.paint,1.32),'wood')
                    for q in (-.5,.5):
                        self.box(at(.095),y,z+h*q,.042,.769,.04,mix(self.paint,1.29),'wood')
                self.orb(at(.145),y-.424,1.025,.046,GOLD,'metal')
            else:
                for i in range(3):
                    y=.43+.899*i
                    self.box(at(.046),y,1.96,.084,.624,.819,mix(OAK,.86),'wood')
                    self.box(at(.097),y,1.96,.036,.543,.737,IVORY)
                    self.box(at(.128),y,1.95,.036,.429,.579,[0x658387,0x964e38,0x9f9365][i])
                    for j in range(5):
                        self.orb(at(.15),y+.096*cos(j*2.39),1.95+.13*sin(j*2.39),.057,
                                 (GOLD,IVORY,SAGE,INK,0xaf7766)[(i+j)%5],ry=.75,rz=1.21,n=9)
                self.box(at(.132),1.476,1.26,.254,2.637,.064,self.paint,'wood')
                for j in range(7):
                    self.vase(at(.157),.36+j*.361,1.293,self.r.uniform(.16,.33),self.r.choice(BOOKS),j%3)
        self.layer(3,'Solives et rosace')
        self.box(0,D/2,H+.033,W+.04,D+.04,.066,self.trim,'plaster')
        if self.i in (0,1,2,7):
            for j in range(6):
                self.box(0,.15+j*.554,H-.063,W,.124,.13,WALNUT if self.i in (0,7) else OAK,'wood')
            for x in (-1.29,1.29):
                self.box(x,D*.5,H-.166,.19,D,.18,mix(WALNUT,.82),'wood')
            if self.i==7:
                for j in range(19):
                    self.box(-1.788+j*.199,D/2,H-.032,.19,D,.04,mix(OAK,self.r.uniform(.9,1.2)),'wood')
        else:
            for t in (.15,.45):
                for s in (-1,1):
                    self.box(s*(R-t),D/2,H-.024,.053,D-2*t,.063,mix(self.trim,.932))
                    self.box(0,D/2+s*(D/2-t),H-.024,W-2*t+.05,.053,.066,mix(self.trim,.932))
            for j in range(3):
                self.lathe(0,1.16,H-.07+j*.021,[(0,.175+.124*j),(.04,.199+.124*j)],self.trim,'plaster',36)
        self.layer(4,'Parquet et tapis')
        self.box(0,D/2,-.067,W+.02,D+.02,.13,WALNUT)
        for i in range(21):
            self.box(-R+(i+.5)*W/21,D/2,-.022,W/21-.005,D,.044,mix(OAK,self.r.uniform(.74,1.08)),'wood')
        if self.i!=2:
            for j,col in enumerate((self.fabric,self.trim,self.paint,self.fabric)):
                self.box(0,1.42,.012+j*.003,2.57-j*.115,1.94-j*.115,.015,col,'fabric')
            for i in range(11):
                for j in range(7):
                    self.orb((i-5)*.198,1.418+(j-3)*.202,.037,.039,self.paint if (i+j)%2 else self.trim,'fabric',rz=.156,n=6)

    def console(self,x,y,w,z,c):
        self.box(x,y,z-.041,w,.467,.082,c,'wood')
        self.box(x,y,z-.135,w-.043,.412,.153,mix(c,.8),'wood')
        for s in (-1,1):
            self.box(x+s*w*.238,y-.227,z-.147,w*.436,.044,.127,mix(c,1.11),'wood')
            self.orb(x+s*w*.238,y-.271,z-.148,.022,GOLD,'metal')
            for t in (-1,1):
                self.lathe(x+s*(w/2-.078),y+t*.168,0,[(.014,.042),(.14,.035),(.221,.059),
                  (z-.322,.038),(z-.297,.063),(z-.204,.05)],c,'wood',9)

    def furnish(self):
        i=self.i
        if i==0:
            self.layer(0,'Bibliothèque')
            for x in [-1.257,0,1.257]:self.bookcase(x,2.943,1.126)
            self.layer(5,'Fauteuil et table de lecture')
            self.armchair(-.796,1.88,self.paint)
            self.console(.582,1.91,1.162,.822,OAK)
            for k in range(5):
                self.box(.62+.019*k,1.94,.846+.05*k,.348,.24,.046,self.r.choice(BOOKS),'paper')
            self.plant(1.038,1.816,.82,.59,ENAMEL)
        elif i==1:
            self.layer(0,'Accrochage')
            self.frame(-.978,3.051,2.061,1.187,.855,1)
            self.frame(.155,3.051,2.399,.639,.643,3)
            self.frame(.205,3.051,1.543,.693,.863)
            self.frame(1.16,3.051,1.973,.948,1.204)
            self.console(-.65,2.736,1.78,.844,WALNUT)
            self.plant(-.92,2.713,.848,.796,CLAY,True)
            self.layer(5,'Chevalet')
            x=.413
            for s in (-1,1):
                self.stem((x+s*.466,1.668,0),(x+s*.215,2.169,2.118),.034,OAK)
            self.box(x,2.05,1.621,.074,.085,1.93,OAK,'wood')
            self.box(x,1.959,1.194,1.19,.137,.075,OAK,'wood')
            self.frame(x,1.882,1.628,1.07,.823,3)
            self.console(-.797,1.693,.912,.926,OAK)
            self.vase(-.738,1.59,.929,.312,SAGE)
            for t in range(12):
                self.stem((-.738,1.59,1.18),(-.738+self.r.uniform(-.11,.11),1.615,self.r.uniform(1.36,1.59)),.009,INK)
        elif i==2:
            self.layer(0,'Vaisselier')
            self.box(0,2.834,.46,W,.554,.92,self.paint,'wood')
            self.box(0,2.781,.931,W,.664,.076,OAK,'wood')
            for i in range(6):
                x=-1.569+.628*i
                self.panel(x,2.54,.497,.58,.705,.032,mix(self.paint,1.35),'wood')
                self.orb(x+.188,2.501,.756,.025,GOLD,'metal')
            for j in range(6):
                for k in range(25):
                    self.box(-R+.075+.15*k,3.078,1.033+j*.15,.146,.067,.146,
                        mix(0xebe4cc,.81+self.r.random()*.285) if (k+j)%5 else 0x92ad9d,'glaze')
            for k in [-1,1]:
                x=1.134*k
                self.box(x,2.947,2.253,1.361,.328,1.038,self.trim,'wood')
                for t in (-1,1):
                    self.panel(x+.332*t,2.752,2.253,.62,.941,.044,self.paint,'wood')
                    self.orb(x+.089*t,2.71,2.019,.024,GOLD,'metal')
            for i in range(2):
                self.box(0,2.937,1.93+i*.431,.904,.339,.056,OAK,'wood')
                for j in range(3):self.vase(-.28+j*.296,2.937,1.964+i*.431,.271,self.r.choice(BOOKS),j%3)
            self.plant(-1.192,2.73,.972,.656,CLAY)
            self.layer(5,'Desserte')
            self.console(-.331,1.761,1.8,.844,OAK)
            self.plant(-.796,1.77,.845,.821,ENAMEL,True)
            self.lathe(.181,1.72,.847,[(0,.11),(.17,.254)],IVORY,'glaze')
            for k in range(7):self.orb(.181+.148*cos(k*2.4),1.69+.118*sin(k*2.4),1.007+.024*(k%3),.079,[CLAY,GOLD][k%2],'petal')
        elif i==3:
            self.layer(0,'Trumeau et cheminée')
            self.box(0,2.979,1.585,1.675,.256,3.17,mix(self.wall,1.1),'plaster')
            self.box(0,2.759,.58,1.528,.27,1.16,self.trim,'plaster')
            self.box(0,2.618,.437,.972,.027,.877,INK)
            self.box(0,2.687,1.171,1.679,.452,.092,self.trim)
            self.panel(0,2.57,.506,1.021,1.031,.066,GOLD,'metal')
            self.frame(0,2.806,2.019,1.231,1.455,2)
            for s in (-1,1):
                self.frame(s*1.287,3.02,1.884,.68,.921,1)
                self.vase(s*.542,2.61,1.219,.28,0x83624a)
            self.layer(5,'Deux bergères')
            for s in (-1,1):self.armchair(s*.89,1.79,self.paint)
            self.console(0,1.433,.825,.617,WALNUT)
            self.plant(-.16,1.451,.616,.627,CLAY,True)
        elif i==4:
            self.layer(0,'Piano droit')
            self.frame(-.06,3.02,2.201,1.663,.986,3)
            for k in (-1,1):self.frame(k*1.324,3.01,2.061,.61,.867,1)
            self.box(0,2.79,.746,1.814,.456,1.43,INK,'wood')
            self.panel(0,2.54,1.19,1.633,.391,.038,0x724939,'wood')
            self.box(0,2.517,.839,1.86,.382,.182,0x2b2023,'wood')
            for j in range(36):
                x=-.814+.047*j
                self.box(x,2.411,.949,.044,.191,.047,IVORY)
                if j%7 in (0,1,3,4,5):self.box(x+.024,2.444,.975,.022,.107,.041,INK)
            self.box(.073,2.502,1.147,.49,.032,.317,CLOTH,'paper')
            for j in range(7):self.box(.073,2.484,1.058+.034*j,.385,.011,.008,INK)
            self.plant(-.626,2.723,1.461,.62,GOLD,True)
            self.layer(5,'Banquette')
            self.box(0,1.962,.574,1.28,.431,.184,0x862d27,'fabric')
            for k in (-1,1):self.box(k*.55,1.962,.253,.061,.307,.509,INK,'wood')
            self.plant(1.32,1.919,.02,1.687,CLAY)
        elif i==5:
            self.layer(0,'Verrière')
            for q in range(5):
                x=(q-2)*.652
                self.box(x,3.037,1.8,.628,.034,1.944,mix(0x92b7b2,1.15-.111*(q%3)),'mirror')
                self.panel(x,2.984,1.8,.664,2.024,.071,self.paint,'metal')
                self.box(x,2.931,1.975,.592,.056,.031,self.paint)
            for k in range(5):
                self.plant((k-2)*.632,2.599,.02,self.r.uniform(.92,1.876),self.r.choice([CLAY,SAGE,IVORY]))
            self.layer(5,'Plantes')
            self.console(-.45,1.996,1.524,.79,ENAMEL)
            self.plant(-.822,1.962,.795,1.088,IVORY,True)
            self.plant(.854,1.845,.01,2.026,CLAY)
        elif i==6:
            self.layer(0,'Bureau et classeurs')
            self.bookcase(-1.145,2.922,1.106,1.15,1.645,4)
            self.frame(.644,3.015,2.134,1.753,1.08)
            self.panel(.617,3.011,1.151,1.722,.503,.046,OAK,'wood')
            self.layer(5,'Table à dessin')
            self.console(.16,1.983,1.893,.918,WALNUT)
            self.lamp(.584,1.923,1.506,.219,ENAMEL,2,False)
            self.lathe(.584,1.923,.922,[(0,.15),(.074,.131),(.11,.027),(.595,.014)],GOLD,'metal')
            for j in range(8):
                self.box(-.327+self.r.uniform(-.068,.068),1.91,.934+.047*j,.378,.251,.046,self.r.choice(BOOKS),'paper')
        else:
            self.layer(0,'Charpente')
            for s in [-1,1]:
                self.stem((s*1.779,2.861,.28),(s*.306,2.861,H-.166),.113,WALNUT,'wood',4)
                self.frame(s*.596,3.01,1.963,.78,.997)
            self.box(0,2.836,2.817,W,.246,.197,OAK,'wood')
            self.box(0,2.929,1.522,.17,.213,3.044,WALNUT,'wood')
            self.layer(5,'Malles')
            for j in range(3):
                x=-.32+j*.104;z=.252+.502*j;w=1.53-.15*j
                self.box(x,2,z,w,.708,.495,mix(OAK,.79+j*.22),'wood')
                for q in (-1,1):
                    self.box(x+w*.33*q,1.633,z,.071,.047,.496,INK)
                    self.box(x,1.629,z+.211*q,w,.028,.045,GOLD,'metal')
                self.box(x,1.618,z+.078,.152,.031,.121,GOLD,'metal')

    def armchair(self,x,y,c):
        self.box(x,y,.364,.857,.74,.36,c,'fabric')
        self.box(x,y+.265,.794,.919,.241,.947,mix(c,.86),'fabric')
        self.orb(x,y+.261,1.224,.458,c,'fabric',ry=.282,rz=.315)
        self.orb(x,y-.131,.544,.369,mix(c,1.35),'fabric',ry=.966,rz=.341)
        for s in (-1,1):
            self.orb(x+.419*s,y,.622,.111,mix(c,1.20),'fabric',ry=3.575,rz=1.384)
            for t in (-1,1):
                self.box(x+.368*s,y+.327*t,.173,.066,.059,.317,OAK,'wood')

    def near(self):
        i=self.i
        self.layer(6,'Suspension et plantes')
        position=[(-.292,2.447,.269),(.243,2.34,.213),(-.19,2.241,.284),
                  (.249,2.281,.267),(-.087,2.38,.276),(.047,2.267,.209),
                  (.308,2.357,.232),(-.263,2.427,.16)][i]
        x,z,r=position
        if i==4:
            self.stem((0,.906,2.262),(0,.906,H),.016,GOLD,'metal')
            self.orb(0,.906,2.322,.052,GOLD,'metal')
            for j in range(5):
                a=tau*j/5
                dx=.383*cos(a);dy=.383*sin(a)
                self.stem((0,.906,2.312),(dx,.906+dy,2.212),.015,GOLD,'metal')
                self.stem((dx,.906+dy,2.212),(dx,.906+dy,2.38),.018,GOLD,'metal')
                self.orb(dx,.906+dy,2.421,.081,IVORY,'shade',rz=1.28)
            self.lights.append((0,.875,2.149,1.04))
        else:
            self.lamp(x,.904,z,r,[IVORY,ENAMEL,0xda8b31,0xecce93,IVORY,IVORY,0xc49b50,0xacc4b7][i],
                      [0,2,2,0,1,1,0,2][i])
        if i in (0,2,3,6):
            self.box(0,.859,.827,1.56,.326,.047,self.paint,'wood')
            self.plant([.344,0,-.385,-.479,0,0,-.316][i],.878,.85,.803 if i!=3 else 1.119,
                       IVORY if i!=0 else CLAY,i in (0,3))
            if i==6:
                for j in range(3):self.box(.175+.04*j,.886,.877+.057*j,.297,.242,.051,BOOKS[j],'paper')
        if i in (1,5,7):
            x=-.613 if i==1 else .466
            for s in (-1,1):self.stem((x,.978,3.04),(x+s*.153,.978,2.157),.008,OAK)
            self.stem((x,.978,3.04),(x,.978,3.14),.023,WALNUT)
            self.plant(x,.97,2.064,.606,CLAY if i!=5 else ENAMEL,trail=True)

    def curtains(self):
        self.layer(7,'Voilage près de la vitre')
        # The reference opening spans 1.20 x 1.82. Stitched panels are
        # rescaled per opening while the room retains metric depth.
        x0=.6;z0=SILL;ht=1.82
        i=self.i
        for s in [-1,1]:
            if (s==1 and i in (1,6)) or (s==-1 and i in (2,7)):continue
            w=[.261,.359,.304,.372,.23,.198,.285,.28][i]
            tie=i in (0,1,3,5,7)
            pieces=30;steps=28
            v=[];f=[]
            for j in range(steps+1):
                t=j/steps
                curve=(abs(t-.349)*1.47)**1.43 if tie else .19+.116*cos(t*3.3)
                for k in range(pieces+1):
                    q=k/pieces
                    wave=cos(q*tau*5.4+t*.862)
                    width=w*(.46+.669*curve)
                    z=z0+ht*t+.023*cos(q*tau*1.5)*(1-t)
                    x=s*(x0+.025-q*width+.014*sin(t*tau+.36*k))
                    y=.081+.025*wave+.024*t*t
                    v.append((x,y,z))
                    if j*k:
                        n=len(v)-1
                        f.append((n-pieces-2,n-pieces-1,n,n-1))
            self.mesh(v,f,self.fabric if i in (3,4,6) else CLOTH,'linen')
            if tie:
                x=s*(x0-w*.207)
                self.box(x,.044,z0+ht*.35,.46*w,.109,.043,GOLD,'metal')
                for t in (0.,.047):
                    self.stem((x,.027,z0+ht*.38),(x-s*.037,.033,z0+ht*(.292-t)),.009,GOLD)
                    self.lathe(x-s*.037,.035,z0+ht*(.294-t),[(-.052,.014),(.011,.026),(.03,.012)],GOLD,'fabric',8)
        if i in (1,3,6):
            for j in range(9):
                self.orb(-.543+.136*j,.091,z0+ht-.04,.075,CLOTH,'linen',ry=.26,rz=1.14,n=12)
        # A slim foreground silhouette has stronger parallax than the
        # large objects on the walls. Leave several sills quite bare.
        if i in (2,4,5):
            self.plant(.295 if i==4 else -.343,.135,z0-.061,.519 if i!=5 else .693,
                       [IVORY,CLAY,ENAMEL][i%3],i!=5)
        if i==7:
            for j in range(3):
                self.vase(-.319+j*.199,.158,z0-.016,[.307,.244,.191][j],BOOKS[j],j%3)

    def build(self):
        self.shell()
        self.furnish()
        self.near()
        self.curtains()
        assert {k[0]for k in self.items}==set(range(8))
        return self


def make(index):
    return Room(index).build()


def save():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene['description']='Décors imaginaires. Huit plans par pièce, de la fenêtre au mur du fond.'
    mats={}
    def material(c,kind):
        if (c,kind) in mats:return mats[c,kind]
        m=bpy.data.materials.new(name=f'{kind} · {c:06X}')
        rgb=tuple((((c>>shift)&255)/255.)**2.2 for shift in (16,8,0))
        m.diffuse_color=(*rgb,1.)
        m.roughness=.29 if kind in ('metal','glaze') else .79
        m.metallic=.61 if kind=='metal' else .0
        bsdf=m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value=m.diffuse_color
        bsdf.inputs['Roughness'].default_value=m.roughness
        bsdf.inputs['Metallic'].default_value=m.metallic
        if kind in ('bulb','shade'):
            bsdf.inputs['Emission Color'].default_value=(1.,.51,.18,1.)
            bsdf.inputs['Emission Strength'].default_value=1.1 if kind=='shade' else 2.4
        mats[c,kind]=m
        return m
    for j in range(8):
        room=make(j)
        col=bpy.data.collections.new(f'{j+1:02d} · '+room.title)
        scene.collection.children.link(col)
        offset=((j%4-1.5)*4.76,(j//4)*5.35,0)
        for (side,label),items in room.items.items():
            name=f'{j+1:02d} · {label}'
            vv=[];ff=[];slots={};idx=[]
            for c,kind,p,f in items:
                k=len(vv)
                vv.extend(p)
                ff.extend(tuple(k+l for l in face) for face in f)
                ind=slots.setdefault((c,kind),len(slots))
                idx.extend([ind]*len(f))
            mesh=bpy.data.meshes.new(name)
            mesh.from_pydata(vv,[],ff)
            for tag in slots:mesh.materials.append(material(*tag))
            mesh.polygons.foreach_set('material_index',idx)
            mesh.update()
            assert not mesh.validate(),name
            obj=bpy.data.objects.new(name,mesh)
            obj.location=offset
            obj['projection']=LAYERS[side]
            obj['atlas']=j
            col.objects.link(obj)
        for x,y,z,p in room.lights:
            light=bpy.data.lights.new(room.title,'POINT')
            light.color=(1.,.55,.29)
            light.energy=66*p
            light.shadow_soft_size=.19
            obj=bpy.data.objects.new(room.title,light)
            obj.location=(offset[0]+x,offset[1]+y,z)
            col.objects.link(obj)
    path=Path(__file__).resolve().parents[1]/'blender_out'/'logis.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    assert len(scene.collection.children)==8 and not bpy.data.libraries
    assert all(set(m['projection'] for m in c.objects if m.type=='MESH')==set(LAYERS)
               for c in scene.collection.children)
    print('LOGIS',len(scene.objects),'objects',sum(len(m.polygons) for m in bpy.data.meshes),'faces',path.stat().st_size,'bytes')


if __name__=='__main__':save()
