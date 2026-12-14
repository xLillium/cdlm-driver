"""Shared joinery and measured stone terraces of the bourg.

Build a complete exterior, including stepped roof planes and returns on the
actual BD TOPO rear boundaries. The street schema only describes openings.
Every threshold follows the playable ground and every masonry cut respects
its local arch and sill. X runs to the right, Y into the building, Z up.
"""
from pierre import *

NACRE=0xe6e2d9
FEUILLE=0x323d38
MARC=0x51202b
NOYER=0x794229
OUTREMER=0x233d54
DORE=0xd6ac60
TOLE=0x7d8184

def releve(name):
    return {int(k):v for k,v in json.loads((Path(__file__).parent/('releve_'+name+'.json')).read_bytes()).items()}

class Bourg(Pierre):
    # Modelled thickness, in metres. The plaster on the sides of each bay
    # should never share the plane of the masonry behind it.
    return_coat=.004

    def shell(self,data,wall=.978,tile=.866,side='stone',sides=()):
        """Only skip the front wall and explicitly modelled side elevations."""
        ring=data['ring'];w=data['width']
        g=[self.terrain(x,y) for x,y in ring]
        toe=min(g)-.91
        self.solid(ring,toe,max(v[2] for f in data['triangles'] for v in f),'Maison')
        self.zone(ring)
        self.zone(rectangle(-.46,w+.46,-1.62,.49))
        for t in data['triangles']:
            a,b,c=np.array(t)
            n=np.cross(b-a,c-a)
            d=np.linalg.norm(n[:2])
            u=np.array([-n[1],n[0],0.])/d if d>.0000001 else np.array([1.,0.,0.])
            v=np.cross(n/np.linalg.norm(n),u)
            uv=[(p@u/4,p@v/4) for p in (a,b,c)]
            self.panel3(t,'slate',tile,uv)
        for step in data.get('steps',()):
            self.panel3(step,side,wall)
        for a,b in data['seams']:
            self.beam(a,b,.119,'iron',TOLE,sides=4 if self.low else 7)
        for i,path in enumerate(data['walls']):
            if i==0 or i in sides:continue
            for a,b in zip(path,path[1:]):
                if math.dist(a[:2],b[:2])<.001:continue
                self.quad((*a[:2],toe),(*b[:2],toe),b,a,side,wall)
                if self.low:continue
                if math.dist(a,b)>.36:
                    self.beam(a,b,.109,'iron',0x686966)
            if self.low:continue
            # Quiet, estimate-only openings on longer courtyard returns.
            p=path[0];q=path[-1]
            if min(p[1],q[1])<3.51 or abs(p[0]-q[0])<2.89:continue
            with self.edge(p,q) as l:
                base=self.terrain(l*.5,-.05)
                h=min(v[2] for v in path)-base
                if h<2.37:continue
                for j in range(max(1,round(l/3.3))):
                    x=l*(j+.5)/max(1,round(l/3.3))
                    nf=max(1,min(3,int(h/2.91)))
                    for k in range(nf):
                        low=base+(k+.25)*h/nf
                        height=min(1.63,h/nf*.56)
                        self.slab(x,-.004,low+height*.5,.906,height,0x43535b,'glass',.68)
                        self.slab(x,-.013,low+height*.5,.037,height,IVOIRE)
                        self.slab(x,-.015,low+height*.684,.906,.049,IVOIRE)
                        self.block(x,-.037,low-.056,1.128,.134,.112,'mineral',.985)
        return w

    def threshold(self,x,z,w):
        ground=self.terrain(x,-.24)
        if z-ground<.014:return
        n=max(1,math.ceil((z-ground)/.187))
        for j in range(n):
            depth=.197+(n-1-j)*.276
            h=(z-ground)*(j+1)/n+.217
            self.block(x,(.235-depth)/2,ground-.217+h*.5,w+.144,depth+.235,h,
                       'mineral',.857 if j==n-1 else .813,ch=.012,axis=0)
        if z-ground>.24:
            self.obstacle(x-w/2,x+w/2,-.12-(n-1)*.276,.196,ground-.13,z,'Perron')

    def grille(self,x,y,z,w,h,col=FONTE,scroll=False):
        if self.low:
            self.block(x,y,z+h*.97,w,.045,.054,'iron',col)
            return
        if scroll:
            self.rail(x,y,z,w,h,col,True)
            return
        for b,t in [(h,.045),(.05,.022)]:
            self.block(x,y,z+b,w,.054,t,'iron',col)
        n=max(3,round(w/.138))
        for i in range(n+1):
            t=x+w*(i/n-.5)
            self.block(t,y,z+h*.5,.019,.022,h,'iron',col)
            if i in (0,n):
                self.block(t,y+.064,z+h,.047,.165,.046,'iron',col)

    def voussure(self,x,z,w,h,r,style,shade=1.):
        """Stone surround with dressed jambs, rebate and cornice over lintel."""
        if style=='simple':return
        for s in (-1,1):
            q=x+s*(w/2+.102)
            self.chaine(q,-.053,z-.04,.208,h+.083,.131,shade)
            if self.low:continue
            self.chaine(q-s*.065,-.076,z,.039,h+.013,.067,.873,.003)
            if style=='pilastre':
                for t in (-1,0,1):
                    self.slab(q+t*.038,-.055,z+h*.5,.015,h-.13,0xa39a8b)
                self.course(q,-.048,z+h-.111,.186,[(.039,.042,.82),(.062,.076,.95)])
        if r:
            self.arc(x,-.05,z+h,w*.5,r,.206,.256,'mineral',shade,seg=13,joints=True)
            if not self.low:
                self.arc(x,-.091,z+h,w*.5+.042,r+.043,.035,.063,'mineral',shade,seg=20)
            return
        self.chaine(x,-.054,z+h-.009,w+.414,.156,.147,shade)
        if style in ('pilastre','table','haut'):
            self.course(x,-.038,z+h+.143,w+.377,[(.079,.054,.78),(.114,.077,.96),(.153,.058,1.)])
        if style=='haut' and not self.low:
            self.fleur(x,-.058,z+h+.076,.111,7)

    def pane(self,x,z,w,h,kind,r,col,trim):
        closed=kind in ('persienne','clos')
        dark=kind in ('barreau','noir')
        if not closed:
            frame=FONTE if dark else NACRE
            t=self.rng.choice([0x3e4b54,0x444441,0x31424e,0x4d565a,0x526167])
            self.vitrage(x,.16,z,w,h,r,1 if w<.781 else 2,1 if dark or kind=='balcon' else 3,t,frame,.058)
            if not self.low:
                if kind not in ('noir','ouvert','balcon'):
                    f=self.rng.choice([0.,.07,.43,.65])
                    if f:
                        for i in range(2):
                            u=x+w*(i-.5)*.49
                            self.slab(u,.177,z+h*f*.5,.431*w,h*f,0x9f9e96,'matte',.96)
                            for j in range(6):
                                self.slab(u+(j-2.5)*.071*w,.174,z+h*f*.5,.016,f*h,0x86867e)
                for s in (-1,1):
                    self.block(x+s*(w*.5-.041),.108,z+h*.5,.09,.16,h-.019,'paint',frame)
                if kind in ('ouvert','balcon'):
                    self.slab(x-w*.215,.146,z+h*.5,w*.399,h-.092,0x1e2426)
        if kind in ('volets','persienne','clos','battant'):
            self.volet((x,z,w-.025,h-.021),.017,col,not closed,kind!='clos' and kind!='battant')
            if closed and not self.low:
                for s in (-1,1):
                    a=x+s*w*.25
                    self.slab(a,.016,z+h*.5,.026,h-.019,mod(col,.7))
                    for dz in (.153,h*.482,h-.153):
                        self.slab(a,.014,z+dz,w*.412,.034,mod(col,.846))
                        for dx in (-.166,.166):
                            self.slab(a+dx*w,.011,z+dz,.017,.024,0x555453)
        if kind in ('garde','barreau','balcon'):
            self.grille(x,-.133,z,w+.161,.88 if kind!='balcon' else .5,col,kind=='balcon')
        self.voussure(x,z,w,h,r,trim,.987)
        self.course(x,-.002,z-.152,w+.24,[(.072,.053,.717),(.162,.099,.96)])

    def portail(self,x,z,w,h,r,col,kind):
        y=.134
        self.slab(x,y+.056,z+h*.5,w,h+.025,OMBRE)
        if r:self.arc(x,y,z+h,w*.5,r,.027,.039,'paint',col)
        lo=kind=='imposte'
        n=round(w/.139)
        for i in range(1 if self.low else n):
            t=x if self.low else x+w*((i+.5)/n-.5)
            k=r*sqrt(max(0,1-(2*(t-x)/w)**2))
            self.block(t,y,z+(h+k)*.5,w if self.low else w/n-.005,.077,h+k,'paint',mod(col,.985+.015*sin(i*1.6)))
        if self.low:return
        if lo:
            for j in range(5):
                a=x+w*(j-2)*.191
                self.panel(a,.086,z+h-.29,w*.195,.546,col)
                self.slab(a,.05,z+h-.29,w*.167,.451,0x5e6057,'glass',.73)
        for a in range(1 if kind=='panneau' else 3):
            t=x+w*(a-1)*.25
            self.block(t,.087,z+(h+r)*.5,.023,.032,h+r*.69,'paint',mod(col,.754))
        self.block(x-w*.392,.071,z+.929,.071,.045,.169,'iron',FONTE)
        self.block(x-w*.392+.066,.053,z+.988,.177,.058,.032,'iron',OMBRE)

    def huis(self,x,z,w,h,r,col,kind,numero):
        oak=kind in ('bois','verre')
        mat='oak' if oak else 'paint'
        c=0xe0b28f if oak else col
        if kind=='respect':
            self.vitrage(x,.145,z,w,h,r,2,2,0x4d5a5d,col,.087)
            return
        t=h-(.414 if h>2.42 else .28)
        self.block(x,.215,z+t*.5,w,.094,t,mat,c)
        self.vitrage(x,.154,z+t,w,h-t,r,2 if kind=='bois' else 1,1,0x283335,col,.06)
        if not self.low:
            for s in (-1,1):
                self.block(x+s*(w*.5-.04),.13,z+t*.5,.092,.12,t,'paint',col,ch=.007)
            for k in (.036,t*.417,t-.043):
                self.block(x,.142,z+k,w-.088,.091,.087,'paint',mod(col,.89))
            glass=kind in ('verre','fer')
            if glass:
                self.slab(x,.14,z+t*.704,w-.187,t*.487,0x2d3536,'glass',.66)
                self.grille(x,.095,z+t*.462,w-.237,t*.471,FONTE,True)
            else:
                self.panel(x,.123,z+t*.701,w-.184,t*.479,col)
            for s in (-1,1):
                self.panel(x+s*(w*.5-.084)*.5,.122,z+t*.209,w*.498-.104,t*.313,col)
            self.block(x,.099,z+.96,w*.39,.046,.078,'iron',0xada08a,ch=.009)
            self.slab(x,.072,z+.966,w*.341,.027,0x242522)
            self.beam((x-.372*w,.113,z+.99),(x-.372*w,.009,z+.99),.047,'iron',DORE,sides=8)
            self.block(x-.372*w+.055,.017,z+.99,.158,.035,.033,'iron',0x544736)
            self.block(x+w*.5+.068,-.07,z+1.317,.076,.069,.156,'paint',0xb7af9a,ch=.012)
            self.slab(x+w*.5+.068,-.109,z+1.325,.044,.059,OMBRE)
            if numero:
                self.numero(str(numero),x,z+h+r+.279)

    def numero(self,n,x,z,y=-.112):
        self.block(x,y,z,.196,.025,.129,'paint',0x244268,ch=.009,axis=1)
        self.lettering(str(n),x,y-.014,z,.061*len(str(n)),.079,IVOIRE)

    def epi(self,x,y,z):
        self.lathe(x,y,[(z-.067,.123),(z+.083,.136),(z+.184,.08),(z+.269,.143),
                     (z+.341,.114),(z+.387,.033),(z+.934,.012)],'iron',TOLE,6 if self.low else 12)
        if not self.low:
            self.lathe(x,y,[(z+.506,.023),(z+.529,.066),(z+.582,.072),(z+.629,.024)],'iron',0x535550,10)

    def souche(self,x,y,z,w=.572,d=.786,h=2.14,brick=False,n=2):
        c=.786 if brick else .852
        self.block(x,y,z-h/2,w,d,h,'brick' if brick else 'stone',c)
        self.block(x,y,z-.062,w+.092,d+.104,.137,'brick' if brick else 'mineral',.838)
        if self.low:return
        for t in (z-.313,z-.18):
            self.block(x,y,t,w+.061,d+.064,.052,'brick' if brick else 'mineral',.873)
        for i in range(n):
            v=y+d*((i+.5)/n-.5)
            self.lathe(x,v,[(z,.117),(z+.137,.109),(z+.258,.087),(z+.336,.098)],'matte',TUILE,10)
            self.lathe(x,v,[(z+.333,.077),(z+.34,.079)],'matte',0x353330,10)

    @contextmanager
    def lot(self,stock,n,group,caption,wall=.978,tile=.866,side='stone',sides=()):
        d=stock[n];x,z,y=d['origin']
        with self.house([n],x,z,y,d['rotation']):
            self.section(group,caption+' · Toits et retours')
            self.shell(d,wall,tile,side,sides)
            self.section(group,caption+' · Façade sur rue')
            f=Elevation(self,d['walls'][0],wall)
            yield f
            f.make()

class Elevation:
    """An individual wall. Openings are explicitly placed, never inferred."""
    def __init__(self,S,path,wall=1.):
        self.S=S
        self.w=math.dist(path[0][:2],path[-1][:2])
        self.profile=[(math.dist(p[:2],path[0][:2]),p[2]) for p in path]
        self.top=min(y for x,y in self.profile)
        self.wall=wall
        self.mat='stone'
        self.dentils=True
        self.cap=.515
        self.bands=[]
        self.bays=[]
        self.ashlar=.86
        self.pipe=True
        self.zinc=TOLE
        self.base=min(self.ground(0),self.ground(self.w))-1.15
        self.dado=self.ground(self.w*.5)+.57

    def ground(self,x):return self.S.terrain(x,-.273)

    def window(self,x,z,w=1.156,h=1.976,kind='croisee',col=NACRE,trim='table',r=0.):
        self.bays.append((x,z,w,h,r,'window',kind,col,trim,None))

    def door(self,x,w=1.08,h=2.636,kind='bois',col=NOYER,num=None,r=0.,step=.104,z=None,trim='cadre'):
        if z is None:z=self.ground(x)+step
        self.bays.append((x,z,w,h,r,'door',kind,col,trim,num))
        return z

    def garage(self,x,w,h=2.564,col=NACRE,kind='lames',r=0.,trim='simple'):
        self.bays.append((x,self.ground(x)+.038,w,h,r,'garage',kind,col,trim,None))

    def gap(self,x,z,w,h,r=0.):
        self.bays.append((x,z,w,h,r,'other','','','',None))

    def rangee(self,centres,z,kinds='v',w=1.186,h=2.168,col=NACRE,trim='table'):
        legend={'v':'croisee','p':'persienne','f':'clos','b':'barreau','o':'ouvert',
                'l':'volets','r':'garde','h':'balcon','n':'noir','t':'battant'}
        if len(kinds)==1:kinds*=len(centres)
        assert len(kinds)==len(centres)
        for x,k in zip(centres,kinds):
            self.window(x,z,w,h,legend[k],col,trim)

    def make(self):
        S=self.S;top=self.top;w=self.w
        cuts=[(x,z,b,h+r) for x,z,b,h,r,*_ in self.bays]
        S.envelope(0,w,0,self.base,top,cuts,self.mat,self.wall,.269)
        for (x,a),(y,b) in zip(self.profile,self.profile[1:]):
            if y-x<.001:continue  # vertical discontinuity along a party wall
            if max(a,b)-top>.001:
                p=[(x,top),(y,top)]
                if b>top+.001:p.append((y,b))
                if a>top+.001:p.append((x,a))
                S.prism(p,0,.151,self.mat,self.wall,1)
            if not self.cap:S.beam((x,-.027,a),(y,-.027,b),.122,'iron',TOLE)
        if self.ashlar and not S.low:
            S.bossage(.008,w-.008,-.001,self.dado,top-.128,[b[:5] for b in self.bays],
                      .363,.009,.738,self.ashlar if self.ashlar>0 else 0)
        if self.cap:
            if self.cap>=.5:
                S.corniche(w/2,0,top-.595,w-.105,.393,.963,self.dentils)
            else:
                S.course(w/2,0,top-.208,w-.099,[(.076,.046,.73),(.136,.071,.895),(.232,.105,.961)])
            S.gutter(.024,w-.024,-.366 if self.cap>=.5 else -.2,top+.033)
        if self.pipe:S.pipe(w-.093,-.035,self.ground(w)-.124,top,.326 if self.cap>=.5 else .169,self.zinc)
        if self.dado>self.base+.16:
            lo=self.base+.05
            S.envelope(0,w,-.03,lo,self.dado,
                  [(x,max(z,lo),b,min(h,self.dado-max(z,lo))) for x,z,b,h in cuts if z<self.dado-.005],
                  'damp',.996,.072)
        for z in self.bands:
            S.course(w*.5,-.001,z,w-.117,[(.039,.042,.717),(.071,.164,.96),(.129,.049,.76),(.174,.057,.944)])
        for x,z,b,h,r,category,kind,col,trim,num in self.bays:
            if r:S.arche(x,0,z+h,b,r,.258,self.wall,24)
            if category=='window':
                S.pane(x,z,b,h,kind,r,col,trim)
            elif category=='door':
                S.voussure(x,z,b,h,r,trim)
                S.huis(x,z,b,h,r,col,kind,num)
                S.threshold(x,z,b)
            elif category=='garage':
                S.voussure(x,z,b,h,r,trim)
                S.portail(x,z,b,h,r,col,kind)
                S.threshold(x,z,b)
