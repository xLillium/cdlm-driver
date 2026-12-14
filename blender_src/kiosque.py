"""Kiosque à musique, Place du 14 Juillet.

The common apex and pitch of the eight IGN LiDAR HD roof returns give the
centre and rotation independently of the cadastral octagon. Heights use
41.8 NGF at the south-east door. Rendered scrolls, voussoirs and fretwork
are original approximations of the public street views.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from bourg import *
from juillet_site import J,BASE

VERT=0x293d39
EPAIS=0x25312e
BRIQUE=0x9e5142
ZINC_VERT=0x5d6e73
LIMON=.866
R=3.677
A=pi/8

def octo(d):
    return [(d*sin((i+.5)*pi/4)/cos(A),-d*cos((i+.5)*pi/4)/cos(A)) for i in range(8)]

class Musique(Bourg):
    def fer(self,a,b,z,h,step=False):
        y=-3.534;w=b-a;c=(a+b)/2
        for dz,t in ((.043,.044),(.936,.052),(.819,.022)):
            self.block(c,y,z+dz,w,.062,t,'iron',VERT)
        if self.low:return
        m=max(3,round(w/.129))
        for i in range(m+1):
            x=a+w*i/m
            self.block(x,y,z+h*.489,.016,.02,h-.069,'iron',VERT)
            if i%2:continue
            for sign in (-1,1):
                u=sign*w/m
                if i==0 and sign<0 or i==m and sign>0:continue
                for d in (.173,.743):
                    self.curve([(x,y0) for x,y0 in [(x,z+d-.064),(x+u*.323,z+d-.044),
                               (x+u*.424,z+d),(x+u*.252,z+d+.05),(x,z+d+.069)]],y-.018,.015,VERT)
        if step:
            for x in (a,b):
                self.lathe(x,y,[(z,.034),(z+.943,.034),(z+.974,.057),(z+1.052,.041)],'iron',EPAIS,10)

    def supports(self,i):
        # The paired knee brackets and the iron ribs meet above the posts.
        x=3.524*math.tan(A);y=-3.524
        profile=[(2.07,.116),(2.176,.126),(2.283,.111),(2.34,.075),(4.756,.059),
                 (4.791,.083),(4.827,.093),(4.873,.07),(5.209,.067),(5.279,.127),(5.5,.114)]
        self.lathe(-x,y,profile if not self.low else [(2.07,.085),(5.505,.082)],'iron',VERT,12 if not self.low else 6)
        self.block(0,y,5.417,2*x,.118,.098,'iron',EPAIS)
        if i!=4:self.fer(-x,x,2.104,.945)
        else:
            for s in (-1,1):self.fer(*sorted([s*x,s*.99]),2.104,.945,True)
        if self.low:return
        for s in (-1,1):
            pos=[(s*(x-.893+.885*cos(t)),y,4.545+.879*sin(t)) for t in span(0,pi/2,11)]
            for a,b in zip(pos,pos[1:]):self.beam(a,b,.032,'iron',VERT)
            for k in range(3):
                cx=s*(x-.223-.189*k);h=5.183+.06*k
                points=[(cx+.116*s*cos(t)*(1-t/10),h+.117*sin(t)*(1-t/10)) for t in span(0,7.47,23)]
                self.curve(points,y-.014,.019,VERT)
            self.beam((s*x,y,4.979),(s*(x-.47),y,5.38),.044,'iron',VERT)
            self.beam((s*(x-.133),y,5.136),(s*(x-.107),y-.07,5.108),.059,'bronze',0xb89961,sides=8)
        self.lathe(-x,y,[(4.424,.062),(4.481,.088),(4.648,.086),(4.745,.061)],'iron',VERT,10)

    def couverture(self,i):
        d=4.124;w=d*math.tan(A)
        # Roof seam and lining align across all eight hips.
        peak=7.113;bord=5.591
        def p(f,t,z):
            return (t*w*f,-d*f,lin(peak,bord,f)+z)
        self.panel3([p(0,0,0),p(1,-1,0),p(1,1,0)],'iron',0x819197)
        self.panel3([p(0,0,-.139),p(1,1,-.139),p(1,-1,-.139)],'oak',0xc69978)
        self.beam(p(1,-1,-.062),p(1,1,-.062),.164,'iron',ZINC_VERT)
        self.beam(p(0,0,.026),p(1,-1,.026),.053,'iron',0x667376)
        self.beam(p(.015,-1,-.17),p(.975,-1,-.17),.123,'iron',EPAIS)
        if self.low:return
        for t in (-.667,-.334,.0,.334,.667):
            self.beam(p(.043,t,.021),p(1,t,.021),.027,'iron',0x6e7c7e)
        for t in (-.5,0,.5):
            self.beam(p(.071,t,-.152),p(.985,t,-.152),.058,'iron',EPAIS)
        for f in np.arange(.132,.98,.036):
            self.beam(p(f,-1,-.139),p(f,1,-.139),.009,'matte',0x472e1c)
        for f in (.35,.708,.906):
            self.beam(p(f,-1,-.166),p(f,1,-.166),.055,'iron',VERT)
        if i%2==0:
            with self.local(0,0,7.067,i*pi/4):
                for s in (-1,1):
                    self.curve([(s*(.28+.132*(1-t/8)*cos(t)),.15+.13*(1-t/8)*sin(t)) for t in span(0,7.54,16)],0,.025,VERT)
                    self.curve([(0,.565),(s*.078,.356),(s*.296,.194),(s*.548,.079)],0,.024,VERT)

    def soubassement(self,i):
        y=-R;w=R*math.tan(A)
        if i==0:holes=[(0,-.874,1.08,2.144)]
        elif i==4:holes=[]
        else:holes=[(0,.691,1.046,.669)]
        self.envelope(-w,w,y,-1.28,1.903,holes,'rubble',1.,.302)
        if i!=4:
            for s in (-1,1):
                self.block(s*(.641 if i==0 else .628),y-.024,.239 if i==0 else 1.029,.208,.102,
                           2.133 if i==0 else .894,'brick',.941)
            self.block(0,y-.027,1.43 if i==0 else 1.47,1.558,.144,.224,'brick',.977)
            if not self.low:
                for j in range(15):
                    x=(j-7)*.101
                    self.slab(x,y-.102,1.43 if i==0 else 1.47,.012,.22,0xc0ad99)
        if i==0:
            self.block(0,y+.183,.186,1.111,.128,2.211,'oak',0xd1ad8a)
            self.chaine(0,y-.107,1.549,.324,.298,.179,.938)
            self.slab(0,y+.027,-.058,1.088,.207,0x211c14)
            if self.low:return
            for x in np.arange(-.45,.49,.088):self.slab(x,y+.114,.206,.01,2.134,0x4d3021)
            for s in (-1,1):
                self.block(s*.652,y-.547,-.052,.158,1.151,.508,'rubble',.955)
                self.beam((s*.649,y,.527),(s*.649,y-1.189,.071),.13,'mineral',LIMON)
                for j in range(7):
                    self.block(s*.646,y-j*.137,.49-j*.034,.026,.027,.91,'iron',VERT)
                self.beam((s*.646,y,.939),(s*.646,y-.869,.753),.037,'iron',VERT)
            return
        if holes:
            self.block(0,y-.018,.568,1.52,.149,.22,'brick',.95)
            self.slab(0,y+.213,1.035,1.059,.724,0x202426)
            self.block(0,y+.012,1.021,.18,.263,.745,'brick',.989)
            if not self.low:
                for s in (-1,1):
                    for j in range(4):self.block(s*(.119+j*.116),y+.061,1.026,.028,.03,.69,'iron',0x515956)

    def build(self):
        self.section('01 · Socle','Maçonnerie, soupiraux et chaînages alternés')
        self.prism(octo(R+.049),-.445,.234,'mineral',.812)
        self.prism(octo(R-.241),-.125,1.82,'rubble',.754)
        for h,b,t,c in [(1.759,.119,.042,.844),(1.878,.089,.129,.938),(1.967,.109,.182,.979)]:
            self.prism(octo(R+t),h,h+b,'mineral',c)
        self.prism(octo(R+.118),2.059,2.097,'beton',.945)
        self.floor(octo(R+.152),2.097,name='Plateau du kiosque')
        self.solid(octo(R+.027),-1.11,1.717,'Socle du kiosque')
        self.zone(octo(5.061))
        for i in range(8):
            with self.local(ang=i*pi*.25):
                self.soubassement(i)
                for u in (-1,1):
                    if self.low:continue
                    for j in range(19):
                        dx=(.326 if (j+u)%3 else .207)
                        self.block(u*(R*math.tan(A)-dx*.5),-R-.009,.276+.081*j,dx,.069,.074,'matte',
                                   mod(BRIQUE,self.rng.uniform(.68,1.33)))
        self.section('02 · Rotonde','Colonnettes et garde-corps du kiosque')
        for i in range(8):
            with self.local(ang=i*pi*.25):
                self.supports(i)
                if i!=4:self.obstacle(-1.47,1.47,-3.591,-3.506,2.041,3.073,'Balustrade du kiosque')
        self.section('03 · Toiture','Zinc à tasseaux et plafond lambrissé')
        for i in range(8):
            with self.local(ang=i*pi*.25):self.couverture(i)
        self.lathe(0,0,[(6.709,.147),(6.829,.242),(7.13,.207),(7.26,.114),(7.391,.079),
                      (7.475,.122),(7.584,.042),(8.793,.017)],'iron',VERT,12)
        self.section('04 · Perron','Volée vers la place et limons en pierre')
        with self.local(ang=pi):
            a=-7.085;b=-3.764
            z=self.terrain(0,a-.05)
            self.stair(-1.038,1.038,a,b,z,2.097,11,'mineral',.867,.116)
            self.zone(rectangle(-1.534,1.534,a-.283,b+.183))
            for s in (-1,1):
                x=s*1.173
                self.prism([(a,z-.184),(a,z+.277),(b,2.311),(b+.04,2.311),(b+.04,z-.184)],
                           x-.134,x+.134,'rubble',.952,0)
                self.beam((x,a,z+.319),(x,b,2.376),.314,'mineral',.961,.129)
                self.obstacle(x-.126,x+.126,a,b+.197,z-.151,2.409,'Limon du kiosque')

def build(low):
    S=Musique('kiosque',[J.x,BASE,J.z],171,low)
    with S.house([327824],J.x,J.z,BASE,36.72):S.build()
    S.finish('Kiosque à musique. Axe, huit pans, niveau de scène et escalier relevés sur les points IGN. Fer forgé, lambrequins et parement interprétés.')

if __name__=='__main__':
    build(False)
    build(True)
