"""Street life at the foot of the château.

All code describes original metric meshes. Flower baskets, tables, litter
bins and parasols follow the June 2026 visual inventory. The placement
helpers produce the physics boundaries and seated character transforms
from the very same Blender coordinate frames as the visible models.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from faubourg import *
D=Path(__file__).parent
PLAN=json.loads((D/'terrasse.json').read_bytes())
PAVEMENT=np.fromfile(D/'terrasse.h16','<i2').reshape(PLAN['shape']).astype(float)*.001+41.
BUILDINGS=json.loads((D/'gambetta_site.json').read_bytes())
ORIGIN=BUILDINGS['origin']
VINE=0x284932
MOSS=0x52632d
LAQUE=0x852d32
GREEN=0x2e4d3e
SMOKE=0x514d47
CAFE=0x4e3a32
ZINCB=0x978775
CERISE=0xb72d31
PARASOL=0xf5eddf
RED=0xbe3136
PINK=0xd73d7d
SHERRY=0x8c2454
STALK=0x54722f
SAFRAN=0xe99126
LILAC=0xb03894
FORGE=0x3e3938

def level(x,n):
    x=(x-PLAN['x0'])/PLAN['step'];z=(-n-PLAN['z0'])/PLAN['step']
    i=int(x);j=int(z);p=PAVEMENT[j:j+2,i:i+2]
    assert p.shape==(2,2),(x,n)
    return lin(lin(p[0,0],p[0,1],x-i),lin(p[1,0],p[1,1],x-i),z-j)
class Terrasse(Rue):
    def __init__(self,low):
        super().__init__('terrasses',low)
        self.solids=[]
        self.seats=[]
        self.bulbs=[]
    def xyz(self,x=0,y=0,z=0):
        return [v+o for v,o in zip(self.world(x,y,z),ORIGIN)]
    @contextmanager
    def ground(self,x=0,y=0,ang=0):
        X,N,Z=self.xyz(x,y,0)
        with self.local(x,y,level(X,N)-Z,ang):
            yield
    @contextmanager
    def wall(self,k):
        p=BUILDINGS['facades'][k]
        x,n,h=p['origin']
        with self.local(x-ORIGIN[0],n-ORIGIN[1],h-ORIGIN[2],p['angle']):
            yield
    @contextmanager
    def section_EN(self,label,p,q):
        self.section('05 · Jardins et cours',label)
        x,n=p;u,v=q
        with self.ground(x-ORIGIN[0],n-ORIGIN[1],math.atan2(v-n,u-x)):
            yield math.dist(p,q)
    def contact(self,name,x,y,w,d,h,base=-.083):
        ring=[]
        for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            X,N,E=self.xyz(x+i*w*.5,y+j*d*.5,0)
            ring.append([round(X,3),round(-N,3)])
        self.solids.append(dict(name=name,ring=ring,base=round(E+base,3),top=round(E+h,3)))
    def person(self,seed):
        x,n,h=self.xyz()
        self.seats.append(dict(x=round(x,3),z=round(-n,3),y=round(h,3),yaw=round(self.angle,5),seed=int(seed)))
    def spray(self,p,w,h,ang,index,lean=.12,tone=1.):
        # Curled leaf sprays use the original, painted botanical atlas from
        # landmarks_plantings.py. Vertex shade varies from inside to leaf tip.
        if self.low:return
        x,y,z=p
        u,v=w*.5*cos(ang),w*.5*sin(ang)
        a,b=-sin(ang)*lean,cos(ang)*lean
        x0=.5*(index%2)+.002;y0=(index//2)*.5+.002
        points=[(x-u,y-v,z),(x+u,y+v,z),(x+u+a,y+v+b,z+h),(x-u+a,y-v+b,z+h)]
        tex=[(x0,y0),(x0+.496,y0),(x0+.496,y0+.496),(x0,y0+.496)]
        self.put(points,[(0,1,2,3)],'leaf',[mod(tone,.53),mod(tone,.53),tint(tone),tint(tone)],[tex])
    def bush(self,x,y,z,r,h,scale=1.,dense=False):
        if r<.06:return
        # A clipped core, ragged envelope and outlying shoots give an actual
        # silhouette from the car as well as under a walking camera.
        self.lathe(x,y,[(z,r*.41,.61),(z+h*.21,r*.79,.79),(z+h*.52,r*.926,.89),
                         (z+h*.802,r*.756,.93),(z+h*.928,r*.359)],'hedge',scale,n=8)
        if self.low:return
        count=round((52 if dense else 27)*max(.48,min(1.7,r*2)))
        for k in range(count):
            u=k*2.399963;t=R.uniform(-.75,.93)
            c=sqrt(1-t*t)
            a=r*R.uniform(.845,1.016)
            b=min(.64,max(.164,r*.76))*R.uniform(.831,1.411)
            p=(x+cos(u)*a*c,y+sin(u)*a*c,z+h*(.48+.384*t)-b*.386)
            self.spray(p,b*1.21,b*R.uniform(.73,1.16),u-pi*.5+R.uniform(-.61,.61),R.randint(0,1),R.uniform(.057,.148),mod(scale,.62+.361*R.random()))
    def blossom(self,x,y,z,r,c,t):
        # Two uneven pentagonal whorls, pulled towards the light.
        pts=[];faces=[];shades=[]
        a=R.random()*tau
        tip=.23+.70*R.random();angle=R.uniform(.45,1.46)
        d=cos(t)*cos(angle);e=sin(t)*cos(angle)
        def local(dx,dy,h):
            return (x+dx*sin(t)+dy*d+h*cos(t)*sin(angle),
                    y-dx*cos(t)+dy*e+h*sin(t)*sin(angle),z+dy*sin(angle)+h*cos(angle))
        pts.append(local(0,0,.0));shades.append(color(0xe4ae44))
        for i in range(10):
            u=a+tau*i/10
            amp=r*(1. if i%2 else .65)
            pts.append(local(amp*cos(u),amp*sin(u),amp*(.31+.3*(i%2))))
            shades.append(mod(c,R.uniform(.621,1.22)))
            faces.append((0,i+1,(i+1)%10+1))
        self.put(pts,faces,'tissu',shades)
    def bouquet(self,x,y,z,w,d,palette=(PINK,0xf5cab9,LILAC),scale=1.,density=1.):
        if self.low:
            self.block(x,y,z+.124,w*1.09,d*1.19,.25,'hedge',.89,ch=.088)
            for i in [-1,0,1]:self.block(x+i*w*.326,y,z+.266,.17,.19,.12,'matte',palette[i])
            return
        n=round(density*31*w/.74)
        for k in range(n):
            angle=k*2.39996;u=cos(angle);v=sin(angle);b=R.random()**.43
            a=x+u*w*.5*b;c=y+v*d*.56*b
            h=R.uniform(.278,.529)*scale;span=R.uniform(.21,.596)*scale
            lean=R.uniform(.17,.295)*scale
            self.spray((a,c,z-.105),span,h,angle-1.57,2 if k%4==0 else R.randrange(2),lean,R.uniform(.69,1.))
            if k%3==0:
                self.spray((a,c,z+.14),span*.69,-h,angle-1.57,0,lean*1.088,.8)
            stem=(a+u*lean*.859,c+v*lean*.859,z+h*R.uniform(.5,.91))
            self.beam((a,c,z),stem,.008,'matte',STALK,caps=False)
            tint=R.choice(palette)
            for j in range(R.randrange(2,5)):
                dp=R.uniform(-.052,.052);dq=R.uniform(-.048,.051)
                self.blossom(stem[0]+dp,stem[1]+dq,stem[2]+R.random()*.071,R.uniform(.022,.048)*scale,tint,angle)
        for k in range(5):
            self.spray((x,y,z-.041),.34*scale,R.uniform(.319,.531)*scale,k*2.39,3,.064,.88)

    def umbrella(self,x,y,r,col=PARASOL,h=2.237,skirt=False,mast=0xd6c6a9):
        # The fabric drops between the eight spars. Each gore has a raised seam
        # and a bias bound hem, so the shadow scallops across the tabletops.
        with self.ground(x,y,R.random()*.61):
            self.contact('Pied de parasol',0,0,.117,.117,h)
            self.lathe(0,0,[(-.036,.23),(.057,.23),(.076,.199),(.084,.073)],'matte',SMOKE,10)
            crown=h+.335*r
            if self.low:
                self.lathe(0,0,[(.067,.03),(crown,.025)],'iron',mast,n=8)
                self.lathe(0,0,[(h-.02,r),(crown,.03)],'tissu',col,n=16,soft=False)
                return
            self.lathe(0,0,[(.078,.047),(.286,.048),(.31,.032),(h+.051,.024),
                     (h+.087,.053),(h+.169,.05),(h+.175,.024),(crown+.083,.021)],'iron',mast,n=8)
            self.lathe(0,0,[(crown,.074),(crown+.052,.055),(crown+.093,.014)],'paint',ZINC,n=9)
            tip=.151 if skirt else .021
            for i in range(8):
                a=tau*i/8;b=a+pi*.25
                def cloth(t,sag):
                    x=r*lin(cos(a),cos(b),t);y=r*lin(sin(a),sin(b),t)
                    ht=h+r*(.335*(1-sag)-.025*sin(t*pi)*sag+.051*sin(sag*pi))
                    return (sag*x,sag*y,ht)
                end=cloth(0,1.);mid=cloth(0,.565)
                self.beam((0,0,crown-.039),mid,.022,'iron',mast)
                self.beam(mid,end,.021,'iron',mast)
                self.beam((0,0,h+.072),mid,.017,'iron',mast)
                pts=[];faces=[];c=[]
                for l in range(5):
                    t=l/4
                    for j,v in enumerate([.027,.357,.679,1.,1.]):
                        X,Y,Z=cloth(t,v)
                        pts.append((X,Y,Z-(tip+(.036 if skirt else .008)*sin(t*pi) if j==4 else .0)))
                        c.append(mod(col,(.85+.149*sin(pi*t))*(.86 if j==4 else 1.)))
                        if l and j:
                            p=len(pts)-1
                            faces.append((p-6,p-5,p,p-1))
                self.put(pts,faces,'tissu',c)
            # Round ventilation cap over the gathered gore corners.
            self.lathe(0,0,[(crown-.049,r*.238),(crown+.039,.063)],'tissu',col,8,soft=False)
    def chair(self,col,style=0):
        # Seats look towards local north. Red woven bistro back, cane rim
        # and leg braces, or two folded slats on narrow scissor legs.
        rim=(0xb18653 if style==0 else FER if style==1 else 0xd8c79e)
        if self.low:
            self.block(0,0,.427,.416,.403,.076,'tissu',col)
            self.block(0,-.209,.679,.41,.033,.419,'tissu',col)
            return
        if style==1:
            for i in range(5):self.block(0,(i-2)*.079,.449,.404,.071,.021,'paint',col,ch=.009)
            for i in range(3):self.block(0,-.213-i*.016,.649+.077*i,.417,.027,.063,'paint',col,ch=.009)
            for side in (-1,1):
                self.beam((side*.191,.222,-.021),(side*.191,-.222,.69),.022,'paint',col,depth=.014)
                self.beam((side*.191,-.222,.69),(side*.191,-.266,.846),.022,'paint',col,depth=.014)
                self.beam((side*.177,-.219,-.024),(side*.177,.163,.436),.027,'paint',col,depth=.014)
                self.beam((side*.18,-.204,.432),(side*.18,.201,.432),.023,'paint',col)
                self.beam((side*.17,-.021,.312),(side*.20,-.021,.312),.022,'iron',ZINC,sides=7)
            self.beam((-.18,-.101,.152),(.18,-.101,.152),.016,'paint',col)
            return
        self.lathe(0,0,[(.411,.191,.47),(.423,.211),(.447,.213),(.46,.19)],'tissu',col,n=14,aspect=.947)
        self.lathe(0,0,[(.394,.206),(.417,.207)],'paint',rim,n=14,aspect=.945)
        pts=[];faces=[];edge=[]
        for i in range(13):
            t=pi*i/12
            x=.201*cos(t);y=-.12-.099*sin(t)
            p=(x,y,.598-.023*sin(t))
            q=(x,y-.053,.745+.126*sin(t)**.707)
            pts.extend([p,q])
            if i:
                j=2*i
                faces.append((j-2,j,j+1,j-1))
                self.beam(edge[-1],q,.019,'paint',rim,caps=False)
                self.beam(pts[j-2],p,.014,'paint',rim,caps=False)
            edge.append(q)
        self.put(pts,faces,'tissu',mod(col,.96))
        for s in (-1,1):
            for t in (-1,1):
                self.beam((.19*s,.171*t,-.03),(.133*s,.124*t,.418),.027,'paint',rim,sides=6)
                self.beam((.169*s,.158*t,.126),(-.143*s,.134*t,.392),.013,'paint',rim,caps=False)
            self.beam((.16*s,-.113,.396),(.201*s,-.12,.599),.024,'paint',rim,sides=6)
            self.beam((.201*s,-.12,.597),(.201*s,-.175,.747),.021,'paint',rim,sides=6)
            self.beam((.181*s,.061,.421),(.226*s,.038,.617),.025,'paint',rim,sides=5)
            self.beam((.226*s,.038,.617),(.2*s,-.147,.636),.024,'paint',rim,sides=5)
        for k in range(3):
            p=[]
            for j in range(9):
                t=j*pi/8
                p.append((.201*cos(t),-.13-.099*sin(t)-.018*k,.63+k*(.045+.038*sin(t))))
            for u,v in zip(p,p[1:]):self.beam(u,v,.004,'tissu',mod(col,.571),caps=False)
    def cup(self,x,y,h):
        self.lathe(x,y,[(h,.059),(h+.004,.08),(h+.012,.08),(h+.006,.041)],'paint',BLANC,n=11)
        self.lathe(x,y,[(h+.005,.029),(h+.058,.044),(h+.064,.043),(h+.062,.038)],'paint',BLANC,n=11)
        self.lathe(x,y,[(h+.058,.038),(h+.064,.037)],'matte',0x542a13,n=11)
        for side in (0,1):
            self.beam((x+.036,y,h+.028+.024*side),(x+.057,y,h+.04+.013*side),.008,'paint',BLANC)
        self.beam((x+.057,y,h+.04),(x+.057,y,h+.053),.008,'paint',BLANC)
        self.beam((x-.093,y+.017,h+.01),(x-.036,y+.063,h+.011),.008,'iron',ZINC)
    def table(self,x,y,c=LAQUE,style=0,top=CAFE,occupied=0,ang=0,square=False):
        with self.ground(x,y,ang):
            self.contact('Guéridon et chaises',0,0,1.494,.506,.815)
            if square:self.block(0,0,.715,.61,.618,.048,'paint',top,ch=.036)
            else:
                self.lathe(0,0,[(.697,.297),(.716,.314),(.74,.306)],'paint',top,n=18)
                if not self.low:self.lathe(0,0,[(.697,.304),(.708,.314),(.72,.315)],'iron',ZINCB,n=18)
            if not self.low:
                self.lathe(0,0,[(.04,.119),(.076,.091),(.089,.052),(.146,.048),(.169,.071),
                    (.199,.048),(.62,.039),(.68,.104),(.697,.149)],'iron',FER,n=9)
                for i in range(3):
                    a=tau*i/3
                    self.beam((.03*cos(a),.03*sin(a),.086),(.236*cos(a),.236*sin(a),.006),.044,'iron',FER,depth=.039)
                if occupied:
                    for side in (-1,1):
                        self.cup(side*.171,-side*.074,.742)
                        self.block(side*.108,side*.102,.743,.122,.129,.006,'tissu',BLANC)
                if R.random()>.35:
                    self.lathe(0,.149,[(.74,.043),(.796,.044),(.841,.022),(.858,.023)],'glass',0x86a8a3,n=8)
                    for i in range(3):
                        end=(.049*cos(i*2.39),.149+.047*sin(i*2.39),.899+.032*i)
                        self.beam((0,.149,.843),end,.005,'paint',STALK,caps=False)
                        self.blossom(*end,.037,R.choice((0xdb5349,BLANC,PINK)),i*2.39)
                else:
                    self.block(.026,.161,.78,.073,.082,.084,'oak',1.,ch=.006)
                    for i in range(3):
                        self.block(.026,.147+i*.018,.85-i*.009,.091,.005,.105,'tissu',CRAIE)
            for j,s in enumerate((-1,1)):
                with self.ground(s*R.uniform(.517,.55),R.uniform(-.041,.039),s*pi*.5+R.uniform(-.101,.101)):
                    self.chair(c,style)
                    if occupied and (j==0 or occupied%2):
                        self.person(occupied+37*j)
    def board(self,x,y,ang,key='menu',col=0x9a704e):
        with self.ground(x,y,ang):
            self.contact('Ardoise',0,0,.534,.466,1.07)
            if self.low:
                self.block(0,0,.576,.574,.103,.974,'matte',FER);return
            for side in (0,1):
                with self.local(ang=side*pi):
                    for i in (-1,1):
                        self.beam((i*.269,-.234,-.025),(i*.269,-.03,1.099),.047,'matte',col,depth=.049)
                        self.beam((i*.271,-.155,.393),(i*.271,.006,.374),.011,'iron',FER)
                    self.prism([(-.207,.167),(-.178,.167),(-.027,1.071),(-.053,1.071)],-.257,.257,'matte',0x292d2c,axis=0)
                    for j,k in enumerate([key,'plat','boissons','desserts']):
                        z=.942-j*.188
                        d=-.054-(1.082-z)*.177
                        self.label(k,0,d-.012,z,.415 if j==0 else .307,.089 if j==0 else .054,BLANC if j else 0xf3daa1)
                        if j:
                            for q in range(3):
                                self.slab(-.029,d-.017-q*.003,z-.048-q*.015,.285-R.uniform(.003,.101),.006,0xb7bdaf)
                    for a,b in [(-.205,.162),(-.036,1.059)]:
                        self.block(0,a,b,.536,.053,.051,'matte',col)
            self.beam((-.32,0,1.055),(.32,0,1.055),.02,'iron',LAITON,sides=7)

    def basket(self,w=1.476,c=0xa99a7c,plate=False,flowers=0):
        # Town guardrail. Doubled curved heels, four tendrils, a central
        # fleur-de-lys and the rectangular flower trough on two bent straps.
        t=w*.5
        self.contact('Barrière fleurie',0,0,w,.256,1.08)
        for k in (-1,1):
            self.block(k*t,0,.387,.037,.036,.89,'iron',FORGE)
        self.block(0,0,.914,w-.192,.039,.037,'iron',FORGE)
        self.block(0,0,.141,w,.027,.027,'iron',FORGE)
        if not self.low:
            for k in (-1,1):
                self.block(k*t,0,.01,.095,.104,.051,'iron',FER,ch=.013)
                self.curve([(k*(t-.104+.104*cos(q)),0.811+.104*sin(q)) for q in span(0,pi/2,7)],0,.037,FORGE)
                self.curve([(-k*(t-.071),.197),(k*(t-.132),.856)],-.009,.016,FORGE)
                for j in (0,1):
                    self.curve([(k*(t-.118+.07*(1-.481*q)*cos(1.861*pi*q+.712)),.243+j*.524+(-1 if j else 1)*.067*(1-.391*q)*sin(1.862*pi*q+.712)) for q in span(0,1.,11)],-.008,.015,FORGE)
                for x in (-.287,.287):
                    self.block(x,k*.115,.997,.026,.051,.223,'iron',FER)
                self.curve([(0,.399),(k*.032,.478),(k*.088,.529),(k*.094,.488),(k*.057,.518),(0,.513),(k*.028,.598),(0,.66)],-.022,.033,FER)
            if plate:
                self.block(0,-.009,.533,.741,.052,.279,'iron',FORGE,ch=.018,axis=1)
                self.label('langeais',0,-.039,.504,.524,.048,0xc0ad7b)
                self.slab(0,-.039,.58,.452,.005,0xb99864)
                self.slab(0,-.039,.457,.452,.005,0xb99864)
        self.block(0,0,1.026,.762,.243,.233,'matte',c,ch=.027)
        self.block(0,0,1.127,.799,.259,.042,'matte',mod(c,1.06),ch=.018)
        self.block(0,0,1.156,.711,.189,.019,'matte',0x493423)
        palettes=[(0xfaf0f0,PINK,0xca7595),(0xcd3d88,0xb71a67,0x972d79),(0xe85026,SAFRAN,0xb44556),(0x7d608a,BLANC,PINK)]
        self.bouquet(0,0,1.137,.739,.236,palettes[flowers%4],.886,1.01)
    def litter(self):
        self.contact('Corbeille',0,0,.4,.4,.88)
        self.lathe(0,0,[(-.051,.133),(.04,.197),(.07,.198),(.096,.169),(.702,.184),(.764,.149)],'iron',0x252324,14)
        if self.low:return
        self.lathe(0,0,[(.779,.245),(.801,.249),(.827,.186),(.777,.181)],'iron',FORGE,18)
        for k in range(16):
            with self.local(ang=tau*k/16):
                self.beam((.19,0,.055),(.22,0,.82),.068,'iron',0x48413d,depth=.016)
                self.beam((.22,0,.818),(.212,0,.909),.054,'iron',FER,depth=.017)
                self.beam((.219,0,.905),(.191,0,.921),.066,'iron',FER,depth=.018)
    def stone_post(self,r=.184,h=.465):
        self.contact('Borne de pierre',0,0,1.6*r,1.6*r,h)
        self.lathe(0,0,[(-.076,r,.67),(.051,r,.73),(.073,r*.788),(.8*h,r*.693),(.925*h,r*.698),(h,r*.524)],'damp',1.,n=10)
    def post(self,h=.413):
        self.contact('Borne en fonte',0,0,.164,.164,h)
        self.lathe(0,0,[(-.093,.115),(.05,.111),(.062,.091),(.088,.09),(.114,.077),(.54*h,.051),(.688*h,.053),(.756*h,.081),(.946*h,.079),(h,.041)],'iron',0x494340,9)
    def tree_pot(self,x,y,r=.289,h=.57,c=FER,f=1.,clipped=False):
        with self.ground(x,y,R.random()*.84):
            self.contact('Buis en bac',0,0,1.742*r,1.742*r,h+.764)
            if clipped:
                self.pot(0,0,-.03,r,h+.03,c)
                self.beam((0,0,h-.065),(0,0,h+.684),.041,'oak',.82,sides=7)
                self.bush(0,0,h+.269,r*1.467,.781,f,True)
            else:
                self.block(0,0,.421*h,r*1.771,r*1.771,.934*h,'matte',c,ch=.041)
                self.block(0,0,.934*h,r*1.92,r*1.92,.133*h,'matte',mod(c,1.2),ch=.058)
                self.bush(0,0,h-.083,r*1.194,r*2.35,f,True)
                if self.low:return
                for i in range(27):
                    t=i*2.398
                    p=(cos(t)*r*.603,sin(t)*r*.602,h+R.uniform(-.234,.135))
                    self.spray(p,.54,.471+R.random()*.239,t-pi*.5,0,.23,mod(f,R.uniform(.872,1.193)))
    def panel_post(self,mode=0,h=2.245):
        self.contact('Panneau',0,0,.1,.1,h+.245)
        self.lathe(0,0,[(-.046,.044),(.045,.044),(.053,.035),(h+.216,.034)],'iron',ZINC,n=8)
        self.beam((0,-.002,h),(0,-.064,h),.622,'iron',ZINC,sides=32)
        self.beam((0,-.063,h),(0,-.069,h),.607,'paint',0xebe4cf,sides=32)
        self.beam((0,-.068,h),(0,-.074,h),.585,'paint',0xc22231,sides=32)
        if mode==0:
            self.block(0,-.078,h,.463,.009,.12,'paint',0xfbf7ed)
            self.block(0,-.067,h-.411,1.477,.051,.152,'paint',0x574738,ch=.026,axis=1)
            self.label('office',.093,-.098,h-.413,1.028,.087)
            for s in (-1,1):
                self.beam((-.653,-.1,h-.411),(-.577,-.1,h-.411+s*.049),.013,'paint',BLANC)
        elif mode==1:
            self.beam((0,-.073,h),(0,-.078,h),.459,'paint',0x23488d,sides=32)
            self.beam((-.18,-.087,h+.182),(.18,-.087,h-.182),.013,'paint',0xc22231,depth=.063)
            self.block(0,-.066,h-.424,.641,.04,.173,'paint',BLANC,ch=.021,axis=1)
            self.label('terrasse',0,-.089,h-.424,.506,.065,FER)
    def storm(self,x,y,ang=0,w=.395,l=.645):
        # Small cast-iron gutter grate, only 7 mm proud.
        if self.low:return
        with self.ground(x,y,ang):
            self.block(0,0,-.018,w+.052,l+.053,.044,'iron',0x52463d,ch=.017)
            self.block(0,0,.006,w,l,.005,'matte',0x221f1c)
            for i in range(12):
                self.block(0,l*((i+.5)/12-.5),.012,w,.021,.009,'iron',ZINC)
            self.block(0,0,.013,.028,l,.012,'iron',0x827367)
    def crown(self,x,y,h,r,seed=306):
        with self.ground(x,y):
            self.contact('Arbre de terrasse',0,0,.282,.28,h+r)
            self.lathe(0,0,[(-.131,.173),(.196,.133),(h*.721,.109),(.914*h,.124),(h,.194)],'oak',.731,9)
            # Distinct primary forks, compacted pollard head and spreading crown.
            for k in range(6):
                a=tau*k/6+sin(seed+k)*.116
                p=(0.,0.,h-.67+.04*(k%3))
                q=(r*.31*cos(a),r*.31*sin(a),h-.239)
                v=(r*.59*cos(a),r*.59*sin(a),h+.101)
                self.beam(p,q,.117,'oak',.849,sides=7)
                self.beam(q,v,.096,'oak',.715,sides=7)
                self.bush(*v,r*.651,r*1.088,R.uniform(.75,.981),True)
            self.bush(0,0,h+.306,r*.855,1.186*r,.969,True)
            if not self.low:
                self.lathe(0,0,[(-.025,.61),(.019,.599)],'iron',FER,24)
                for k in range(16):
                    with self.local(ang=tau*k/16):
                        self.block(.395,0,.021,.395,.034,.013,'iron',ZINCB)
    def closed(self,x,y):
        with self.ground(x,y):
            self.contact('Parasol fermé',0,0,.193,.193,2.4)
            self.lathe(0,0,[(-.113,.153),(.071,.151),(.088,.036),(2.776,.023)],'iron',ZINC,8)
            self.lathe(0,0,[(1.049,.239),(1.577,.109),(1.646,.093),(2.701,.16),(2.896,.028)],'tissu',0xe8a434,n=12,soft=False)
            self.lathe(0,0,[(1.581,.113),(1.652,.107)],'tissu',0xe7d2a3,10)
            for i in range(9):
                a=tau*i/9
                self.beam((.11*cos(a),.11*sin(a),1.647),(.218*cos(a),.218*sin(a),.933+.084*sin(4*a)),.031,'tissu',0xf7ba4d)

    def ivy(self,x,y,z,w,h,top=1.,density=2.):
        self.block(x,y,z+h*.5,w,.235,h,'hedge',.761,ch=.085,axis=1)
        if self.low:return
        for k in range(round(6.7*w*h*density)):
            a=R.uniform(-.521,.518)
            b=R.random()**.845
            t=R.uniform(-.236,.237)
            d=R.uniform(.343,.817)
            tone=R.uniform(.739,1.091)*(.504+.473*b)
            self.spray((x+a*w,y-R.uniform(.129,.322),z+b*h-.111),d,d*.856,t,R.randrange(2),R.uniform(-.125,.062),mod(top,tone))
        for i in range(round(w/.226)):
            k=R.uniform(-.52,.47)
            self.bush(x+k*w,y,z+h-.261,.318,R.uniform(.381,.773),mod(top,.926))
    def hedge(self,x,y,w,d,h):
        self.block(x,y,h*.461,w,d,h*1.092,'hedge',.837,ch=.112)
        self.contact('Haie taillée',x,y,w,d,h)
        n=max(1,round(w/.517))
        for i in range(n):
            self.bush(x+w*((.5+i)/n-.5),y,h*.387,d*.66,h*.694,R.uniform(.752,.978))
        if self.low:return
        for i in range(round(w/.125)):
            u=x+w*R.uniform(-.5,.5)
            self.spray((u,y-d*.496,.074+h*R.random()*.61),.651,.459,R.uniform(-.39,.372),R.randrange(2),-.129,.812)
    def terrace_light(self,x,y,z):
        self.lantern(x,y,z,.666,.554)
        e,n,h=self.xyz(x,y,z)
        self.bulbs.append(dict(x=round(e,3),z=round(-n,3),y=round(h,3),radius=6.2,intensity=1.))

def place(S):
    with S.wall('patisserie'):
        S.section('01 · Place Pierre de Brosse','Maison de Rabelais · salon de thé')
        for i,x in enumerate((.798,2.528,4.249,6.108,7.99,9.534)):
            S.table(x,-2.61,0x443630,2,0x645044,occupied=[0,591,0,124,0,0][i],ang=R.uniform(-.139,.137),square=True)
        for i,x in enumerate((1.706,4.991,8.241)):
            S.umbrella(x,-3.082,1.534,0x9d94a4,2.204,i==0)
        for x in (-.175,3.713,6.956,10.024):
            S.tree_pot(x,-3.674,.346,.697,0x434344,(1.396,1.488,.94))
        S.board(8.677,-3.697,.546,'desserts',FER)
        S.board(2.744,-3.666,-.625,'ardoise',FER)
    S.section('01 · Place Pierre de Brosse','Pavage et bornes du parvis')
    with S.ground(-60.541,-1.619,ang=-pi*.432):
        for i in range(5):
            with S.ground(i*1.911,-.079*i):
                S.stone_post(.193,.341)
    with S.wall('pignon'):
        S.section('01 · Place Pierre de Brosse','Jardinières du pignon')
        for i in range(3):
            with S.ground(.03+i*1.705,-3.577,-.052):S.basket(1.562,plate=i==0,flowers=2-i)
        S.storm(4.786,-3.803,-.044)
        with S.ground(4.824,-3.059):S.litter()
    with S.wall('fromagerie'):
        S.section('01 · Place Pierre de Brosse','Fleurs à la fromagerie · entrée du secteur piéton')
        for i in range(3):
            with S.ground(3.936+1.743*i,-3.239-.376*i,-.202):
                S.basket(1.597,plate=i==1,flowers=i)
        with S.ground(2.317,-2.836):
            S.litter()
        with S.ground(1.101,-2.551,-pi*.447):
            S.panel_post(0,2.431)
        S.storm(2.963,-3.51,-.22)
    with S.wall('vins'):
        S.section('02 · Commerces','Maison des Vins · dégustation')
        S.board(7.21,-.981,.724,'degustation',FER)
        S.tree_pot(2.726,-.534,.261,.526,0x624433,.72,True)
        S.storm(1.38,-1.876,-.088)
        with S.ground(8.814,-.466):
            S.lathe(0,0,[(-.025,.254),(.046,.278),(.366,.315),(.753,.268)],'oak',.828,n=18,soft=False)
            S.contact('Tonneau',0,0,.517,.518,.771)
            for z,r in [(.102,.286),(.228,.306),(.564,.294),(.719,.28)]:
                S.lathe(0,0,[(z,r),(z+.026,r)],'iron',FER,n=18)
    with S.wall('apostrophe'):
        S.section('02 · Commerces','Apostrophe · devanture')
        with S.ground(1.128,-2.556,.009):
            S.basket(1.463,flowers=2)
        S.storm(2.429,-2.976,.012)
    with S.wall('halles'):
        S.section('02 · Commerces','Au Coin des Halles · buis sur tige')
        for q in (5.733,8.295):S.tree_pot(q,-.451,.279,.532,0x454239,.738,True)
        S.board(9.144,-.687,-.699,'ardoise',FER)
    with S.wall('balcon'):
        S.section('02 · Commerces','Garde-corps fleuri')
        with S.ground(2.879,-2.189,.028):S.basket(1.473,flowers=0)
        S.storm(4.554,-2.569,.027)
    with S.wall('galerie'):
        S.section('02 · Commerces','Galerie du Château · chevalet')
        S.board(3.493,-.949,-.476,'atelier',0xad8564)
        S.tree_pot(.764,-.638,.358,.588,0x676463,(1.427,1.374,.893))
    with S.wall('robes'):
        S.section('02 · Commerces','Lulu · bouquets')
        for x in [2.364,7.639]:
            with S.ground(x,-2.164):
                S.basket(1.481,flowers=1 if x>4 else 2)
        S.storm(4.412,-2.523,.0)
    with S.wall('pause'):
        S.section('03 · Terrasses','Pause Gourmande · rue Gambetta')
        S.table(4.189,-.762,0xa83138,1,0x63524b,0,square=True)
        S.board(6.836,-.813,-.627,'desserts',LAQUE)
        with S.ground(.571,-.623):S.litter()
    with S.wall('retour'):
        S.section('03 · Terrasses','Pause Gourmande · place du Marché')
        for i,x in enumerate((1.553,3.549,5.46,7.39,9.329,11.38)):
            S.table(x,-1.975,CERISE,1,0x57443d,222 if i==3 else 0,square=True)
        for i,x in enumerate((3.41,6.656,9.941)):
            S.umbrella(x,-2.38,1.529,0xc32934,2.163,True)
        S.board(11.957,-2.925,-.733,'menu')
        with S.ground(.062,-1.376,1.173):
            S.basket(1.562,flowers=0)
        for i in range(4):
            with S.ground(3.884+i*2.557,-3.594-i*.202):S.post()
    with S.wall('cafe'):
        S.section('03 · Terrasses','Café du Château · terrasse des parasols')
        for i,x in enumerate((.815,2.688,4.661,6.569,8.486,10.328)):
            S.table(x,-.951,0xaa2b32,0,0xb7af9e,occupied=[0,313,0,0,401,0][i],ang=R.uniform(-.145,.136),square=i%2==0)
        for i,x in enumerate((.47,3.02,5.692,8.361,10.902)):
            S.umbrella(x,-1.45,1.245,PARASOL,2.203+.043*(i%2),False)
        S.board(-.446,-1.433,-.848,'plat',FER)
        for i,x in enumerate((.959,5.993,9.467,11.163)):
            with S.ground(x,-1.959,.044 if i<2 else .207):S.basket(1.465,flowers=3 if not i%2 else 1)
        S.storm(-2.379,-1.827,pi/2)
        S.storm(3.993,-1.886,pi/2)
    with S.wall('porche'):
        S.tree_pot(2.31,-.478,.287,.478,FER,.722,True)
    with S.wall('concierge'):
        S.section('03 · Terrasses','La Conciergerie · sous les arbres')
        for j in range(2):
            for i in range(4):
                x=1.001+i*2.588
                y=-2.561-3.572*j
                S.table(x,y,0x645c54 if j else 0x44576b,2,0x776b5e,occupied=405+j*22+i if (j,i) in ((0,3),(1,1)) else 0,ang=R.uniform(-.21,.183),square=True)
        for j in range(2):
            for i in range(3):
                x=1.157+i*3.514
                y=-2.04-j*3.532
                S.umbrella(x,y,1.683,0x374586 if i==2 and j==0 else 0xf0f0e2,2.211+.05*j,True)
        S.board(10.084,-5.452,pi*.576,'ardoise',0x945333)
        S.board(.187,-7.471,.345,'menu',0x975e35)
        for i,(x,y) in enumerate(((.121,-4.366),(5.148,-4.157),(9.783,-3.998),(2.14,-8.156),(7.603,-8.491))):
            S.crown(x,y,2.384+i*.063,1.644+.177*(i%2))
        S.hedge(4.183,-9.613,6.532,.742,.672)
        for i in range(5):
            with S.ground(1.236+i*1.954,-10.405):S.post(.572)
        S.storm(10.768,-6.812)

def jardins(S):
    with S.section_EN("Passerelle sur la Roumer · clôture",(135.3,40.505),(144.486,39.321)) as W:
        # The water runs 2 m below the street. Rail follows the culvert lip.
        S.block(W/2,0,-.294,W,.379,.639,'damp',.83)
        S.contact('La Roumer',W/2,0,W,.257,1.045,-1.706)
        S.block(W/2,0,.032,W+.036,.404,.116,'mineral',1.,ch=.029,axis=0)
        S.rail(W/2,0,.084,W,1.011,FER)
        with S.ground(1.05,-.318):
            S.basket(1.507,flowers=1)
        for i in range(13):
            x=2.301+i*.51
            S.bush(x,.44,-.432,R.uniform(.3,.566),R.uniform(1.479,2.284),R.uniform(.91,1.21))
            for j in range(4):
                t=i*2.39+j*1.52
                S.spray((x+.132*cos(t),.133+.158*sin(t),.24),.83,.788,t,1,.28,.97)
        with S.ground(8.832,-1.276):S.post()
    with S.section_EN("Murette de la Roumer · rive est",(141.027,39.926),(143.436,22.103)) as W:
        S.contact('La Roumer · rive est',W*.5,0,W,.166,.821,-1.93)
        S.rail(W*.5,0,-.23,W,1.153,GREEN,False)
        for i in range(14):
            S.bush(i*W/14,-.48,-.64,.961,1.892+R.random()*.637,1.)
    with S.section_EN("Hôtel · piliers, grille de cour et glycine",(134.1,47.905),(144.995,51.356)) as W:
        a=W*.499
        for sign in (-1,1):
            x=a+sign*1.734
            S.block(x,0,1.377,.63,.625,3.012,'stone',.916,ch=.038)
            S.contact('Pilier',x,0,.626,.625,2.93)
            for i in range(8):
                S.block(x,0,.296+.338*i,.645,.647,.312,'stone',R.uniform(.79,.981),ch=.018)
            for z,w,h in [(.133,.738,.442),(.393,.691,.082),(2.678,.709,.139),(2.782,.786,.094),(2.861,.702,.061)]:
                S.block(x,0,z,w,w,h,'mineral',1.,ch=.016)
            S.lathe(x,0,[(2.863,.471),(3.069,.131),(3.109,.071)],'slate',1.,n=4,phase=pi/4,soft=False)
            k=a+sign*.712
            S.block(k,0,.394,1.397,.088,.735,'paint',GREEN)
            S.panel(k,-.051,.419,1.294,.554,GREEN)
            S.contact('Grille de la cour',k,0,1.419,.121,2.49)
            top=[]
            for j in range(11):
                u=sign*(j+.5)*.127
                h=2.162+.377*cos(u*pi*.336)
                S.block(a+u,0,(h+.738)*.5,.034,.036,h-.737,'iron',GREEN)
                if not S.low:
                    S.lathe(a+u,0,[(h-.02,.022),(h+.036,.048),(h+.131,.011)],'iron',GREEN,n=4)
                    for z in (.864,1.898,h-.148):
                        S.block(a+u,0,z,.049,.043,.036,'iron',GREEN)
                top.append((a+u,h-.051))
            for z in (.718,.898,1.93):S.block(k,0,z,1.398,.05,.04,'iron',GREEN)
            S.curve(top,-.032,.044,GREEN)
            S.block(a+sign*.039,0,1.281,.061,.092,2.469,'iron',GREEN)
            l=a-2.046
            w=a+sign*(2.046+l*.5)
            S.block(w,0,.39,l,.488,1.126,'damp',.877)
            S.block(w,0,.957,l,.587,.189,'stone',.922,ch=.03,axis=0)
            S.contact('Muret de la cour',w,0,l,.486,1.741)
            S.rail(w,0,1.007,l,.821,GREEN)
            for i in range(7):
                k=2.15+(l-.115)*i/7
                S.bush(a+sign*k,.709,1.122,.841,1.474+R.random()*.62,1.,True)
            S.beam((w,.742,.425),(w,.373,2.941),.147,'oak',.536,sides=8)
            S.beam((w,.373,2.941),(a+sign*.256,.328,3.431),.099,'oak',.748,sides=8)
        for j in range(16):
            u=(j+.37)*W/16
            h=2.593+.413*cos((u-a)*.698)
            S.bush(u,.478,h-.272,.836,1.011+.318*sin(u*3.79),1.133,True)
            if S.low:continue
            for k in range(13):
                t=R.uniform(-.305,.309)
                S.spray((u+t,-.438+R.random()*.326,h+.282),.861,-.271-R.random()*.732,t,0,-.111,R.uniform(.821,1.061))
        S.terrace_light(.476,-.463,2.618)
        with S.ground(W-.058,-.554,-.353):
            S.panel_post(1,2.313)
    with S.section_EN("Hôtel · terrasse et salon",(144.995,51.356),(165.386,58.625)) as W:
        S.block(3.229,0,.43,6.449,.514,1.092,'wash',1.112)
        S.contact('Hôtel',3.229,0,6.449,.512,1.013)
        S.block(3.229,0,1.014,6.507,.598,.093,'stone',1.07,ch=.021,axis=0)
        S.block(2.044,-.277,.547,3.353,.055,.666,'matte',0xe8dfce,ch=.03,axis=1)
        S.label('hotel',2.052,-.312,.706,1.071,.153,FER)
        S.label('resto',2.052,-.312,.438,2.126,.169,FER)
        S.bouquet(3.619,0,1.05,5.365,.355,(PINK,0xdf6568,LAQUE),.823,.591)
        S.block(5.086,5.3,1.646,8.739,.214,3.386,'wash',.763)
        S.contact('Verrière du salon',5.086,5.29,8.73,.272,3.41)
        for i in range(7):
            x=1.433+1.23*i
            S.block(x,5.179,1.718,1.226,.19,2.65,'paint',0x663e35)
            for j in range(3):
                for l in range(5):S.slab(x+(j-1)*.369,5.066,.764+l*.493,.327,.416,0x646764,'glass',.54)
        S.block(5.06,5.522,3.299,9.068,1.436,.277,'slate',.842)
        S.hedge(8.336,-.343,3.825,.834,1.101)
        S.hedge(15.215,-.263,4.891,1.,1.488)
        for i in range(3):
            S.closed(7.009+2.644*i,1.819)
            S.table(7.083+2.649*i,2.359,0x716964,1,0x918675)
        S.ivy(6.946,5.057,3.437,5.421,1.861)
        for i in (0,1):S.terrace_light(10.49+2.035*i,.692,2.413)
        for x in (10.49,12.525):
            S.block(x,1.188,1.308,.342,.335,2.739,'stone',.98,ch=.022)
            S.contact('Entrée du jardin',x,1.188,.342,.335,2.69)
            S.block(x,1.188,2.71,.416,.415,.165,'mineral',1.,ch=.023)
        for a,b in [(13.648,5.184),(16.76,3.089),(17.96,2.143)]:
            S.bush(a,b,.105,1.371,3.64,.829,True)
    with S.section_EN("Hôtel · feuillage du pignon",(158.785,61.029),(166.069,67.287)) as W:
        # The end wall is already present in the IGN building solid.
        S.ivy(W*.223,-.19,0,W*.455,4.961,density=1.107)
        S.ivy(W*.701,-.113,3.979,W*.536,.773,density=1.044)
        S.bush(.051,-.213,-.01,1.067,4.395,.81,True)
    with S.section_EN("Place du 14 Juillet · bornes",(148.881,43.014),(155.648,44.139)) as W:
        for i in range(4):
            with S.ground(i*W/3,0):S.post()
        S.storm(W*.39,-.491)
def build(low):
    S=Terrasse(low)
    R.seed(732161)
    place(S)
    jardins(S)
    if not low:
        (D/'terrasses_objects.json').write_text(json.dumps(dict(solids=S.solids,seats=S.seats,lights=S.bulbs),ensure_ascii=False,indent=2),encoding='utf8')
    S.write({'localENU':ORIGIN,'survey':'Panoramax • atchisson • juin 2026 / IGN BD ORTHO. Implantation approximative du mobilier.',
        'terraces':4,'seats':S.seats,'lights':S.bulbs})
if __name__=='__main__':
    build(False);build(True)
