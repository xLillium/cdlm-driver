"""Les Halles and the square facing the bibliothèque, Place de l'Europe.

Run from the project root
blender --background --factory-startup --threads 4 --python-exit-code 1 --python blender_src/halles.py

The frame of the roof is a fit to the four hips and the raised cap in the
IGN returns. The pavement uses the bourg's ground grid. See docs/halles.md.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from pierre import *

ORIGIN=[132.5,40.5,26.1]
A,B=13.938,7.926          # half extents at the zinc drip
P,Q=6.56,7.32             # centre distances of piers
EAVE,SLOPE=6.347,.4716
VENT,LIFT=5.08,.594
SPRING=4.26
ZINC_TOIT=0x535960
OSSATURE=0x545754
SERRURERIE=0x303335
CRAIE_CHAUDE=(1.,.992,.985)
NORD=(.136,.0142,0.)
EST=(.64,-.023,0.)
SUD=(.244,.006,0.)


class Halles(Pierre):
    def piles(self):
        self.section('01 · Les Halles','Douze piles · soubassements et impostes')
        for x in (-2*P,-P,0,P,2*P):
            for y in (-Q,0,Q):
                if not y and abs(x)<2*P:
                    continue
                corner=abs(x)==2*P and y!=0
                w=.824 if corner else .675
                self.obstacle(x-w/2,x+w/2,y-w/2,y+w/2,-.37,SPRING,'Pile des Halles')
                if self.low:
                    self.block(x,y,1.95,w,w,4.62,'mineral',1.)
                    continue
                stone=self.rng.uniform(.945,1.)
                courses=[(-.37,.39,.86),(.39,1.01,.935),(1.01,2.067,1.),
                         (2.067,3.126,.985),(3.126,4.098,1.)]
                for i,(a,b,c) in enumerate(courses):
                    k=.02 if i<2 else 0
                    self.block(x,y,(a+b)/2,w+k,w+k,b-a,'mineral',c*stone,ch=.012,
                               vary=lambda u,v,h: .59 if h<.2 else (.925 if h<.7 else 1.))
                # Flush, thin lime joints and the two-step oversailing impost.
                for z in (.39,1.01,2.067,3.126):
                    t=w+(.022 if z<1.02 else .002)
                    self.block(x,y,z,t,t,.008,'mineral',.55)
                for z,over,h,c in [(4.112,.036,.048,.87),(4.17,.094,.084,.962),(4.239,.138,.054,1.)]:
                    self.block(x,y,z,w+over,w+over,h,'mineral',c,ch=.013)

    def archivolt(self,length):
        """Segmental stone archivolt. Keep the red brick on both faces,
        all the way up to the entablature, and the reveals open to the sky."""
        clear=length/2-.333
        rise=.965
        radius=(clear**2+rise**2)/(2*rise)
        def arc(x):
            return SPRING+rise-radius+sqrt(radius**2-(x-length/2)**2)
        n=8 if self.low else 22
        # The brick panel runs slightly into the recessed shoulder of the arch.
        xs=span(0,length,n)
        voussoirs=[(x,arc(x)) for x in xs]
        face=voussoirs+[(x,z+.419) for x,z in reversed(voussoirs)]
        self.prism(face,-.321,.321,'mineral',CRAIE_CHAUDE,1)
        panel=[(x,z+.414) for x,z in voussoirs]+[(length,5.984),(0,5.984)]
        # Thin, long bricks. The outer edges are buried in the pilasters
        # and cornices. The two leaves do not need any hidden caps.
        for side in (-1,1):
            line=panel if side<0 else panel[::-1]
            self.panel3([(x,side*.26,z) for x,z in line],'brick',(.853,.696,.672),
                        [(x/3.123,z/2.446) for x,z in line])
        self.block(length/2,0,6.072,length,.666,.186,'mineral',1.)
        if self.low:
            return
        for sign in (-1,1):
            # Two narrow arrises catch the grazing light across the soffit.
            for lift in (.002,.394):
                strip=[(x,z+lift) for x,z in voussoirs]+[(x,z+lift+.027) for x,z in reversed(voussoirs)]
                self.panel3([(x,sign*.327,z) for x,z in strip],'mineral',.913)
            for x in xs[2:-1:2]:
                lean=(x-length*.5)*.064
                self.panel3([(x,sign*.322,arc(x)+.034),(x+.008,sign*.322,arc(x)+.034),
                             (x+lean+.008,sign*.322,arc(x+lean)+.393),
                             (x+lean,sign*.322,arc(x+lean)+.393)],'mineral',.719)
        # Recessed string across the head of the brick infill.
        self.block(length/2,0,5.952,length,.59,.071,'mineral',.921)

    def lanterne(self,x,y,placard=False):
        if self.low:
            return
        # The arms stand proud of the wall, curving in the YZ plane.
        with self.local(x,y,0,-pi/2):
            self.block(.019,0,3.82,.052,.116,.679,'iron',SERRURERIE,ch=.013)
            self.block(.42,0,4.009,.901,.047,.044,'iron',SERRURERIE)
            self.block(.41,0,4.082,.854,.036,.03,'iron',SERRURERIE)
            self.beam((.028,0,3.533),(.568,0,4.008),.035,'iron',SERRURERIE)
            for i in range(6):
                sx=.062+i*.146
                self.block(sx,0,4.046,.018,.035,.092,'iron',SERRURERIE)
            for scale,ox,oz,sign in [(.094,.289,3.687,-1),(.153,.581,3.867,1)]:
                spiral=[]
                for a in span(0,2.3*pi,22):
                    r=scale*(1-a*.112)
                    spiral.append((ox+sign*r*sin(a),oz+r*cos(a)))
                self.curve(spiral,0,.022,SERRURERIE)
            hub=.837
            self.lathe(hub,0,[(3.888,.036),(3.988,.071),(4.031,.057),(4.082,.1)],'iron',SERRURERIE,8)
            self.lathe(hub,0,[(4.08,.105),(4.385,.181)],'lampes',0xffe6bc,6,soft=False)
            for t in span(0,tau,6,False):
                self.beam((hub+.105*cos(t),.105*sin(t),4.081),(hub+.183*cos(t),.183*sin(t),4.39),
                          .019,'iron',SERRURERIE)
            self.lathe(hub,0,[(4.373,.18),(4.412,.207),(4.43,.194),(4.539,.048),
                            (4.554,.045),(4.626,.011)],'iron',SERRURERIE,6,soft=False)
        if placard:
            # Small enamel 'stationnement interdit' plate, painted from primitives.
            with self.local(x,y-.018,1.71):
                self.block(0,0,0,.343,.024,.274,'paint',0xb23b34)
                self.slab(0,-.013,0,.305,.236,IVOIRE,'paint')
                for r,z,c in [(.091,-.016,0xb52e29),(.070,-.018,0x354971)]:
                    self.panel3([(-.049+r*cos(a),z,r*sin(a)) for a in span(0,tau,20,False)],'paint',c)
                self.beam((-.107,-.024,.055),(.009,-.024,-.056),.018,'paint',0xbc3730,depth=.009)
                for h in (.06,.018,-.024,-.066):
                    self.slab(.09,-.016,h,.077,.016,0x333944,'paint')

    def arcade(self,count,step,long_side):
        length=count*step
        self.section('01 · Les Halles','Arcs surbaissés · briques et chaînages')
        for i in range(count):
            with self.local(i*step,0):
                self.archivolt(step)
        for i in range(count+1):
            corner=i==0 or i==count
            x=i*step
            if corner and not long_side:
                continue
            w=.801 if corner else .309
            self.block(x,0,5.199,w,.79 if corner else .635,1.902,'mineral',1.,ch=.008)
            self.lanterne(x,-(.411 if corner else .3375),i%2==1 or i==0)
            if corner:
                with self.local(x,0,0,-pi/2 if i==0 else pi/2):
                    self.lanterne(0,-.412)
                self.pipe(x+(.315 if i==0 else -.315),-.411,-.185,EAVE,.144,0x767671)
        t=.4 if long_side else .405
        self.block(length/2,0,6.188,length+2*t,.943,.131,'mineral',.973)
        self.block(length/2,-.458,6.281,length+2*t,.243,.134,'paint',0x474742)
        if not self.low:
            self.block(length/2,-.576,6.322,length+2*t,.042,.034,'iron',0x90918a)
            for x in span(.117,length-.117,round(length/.904)):
                self.block(x,-.554,6.272,.031,.083,.101,'iron',0x525653)

    def hip(self,d0,d1,lift):
        """One four-sided tier. Each standing seam stops exactly at its hip."""
        width=A-d0
        depth=B-d0
        run=d1-d0
        lo=EAVE+SLOPE*d0+lift
        hi=EAVE+SLOPE*d1+lift
        ring=rectangle(-width,width,-depth,depth)
        for i,p in enumerate(ring):
            with self.edge(p,ring[(i+1)%4]) as span_x:
                y=span_x-run
                outline=[(0,0,lo),(span_x,0,lo),(y,run,hi)]
                if y>run+.001:
                    outline.append((run,run,hi))
                self.panel3(outline,'paint',ZINC_TOIT)
                # Timber boarding seen from the market floor with a rolled metal fascia.
                self.panel3([(x,d,z-.117) for x,d,z in reversed(outline)],'oak',(1.,.823,.714))
                self.slab(span_x*.5,0,lo-.0585,span_x,.117,0x3c4041,'paint')
                self.beam((0,0,lo+.021),(run,run,hi+.021),.093,'iron',0x646869,depth=.076)
                if self.low:
                    continue
                count=round(span_x/.563)
                for x in span(0,span_x,count)[1:-1]:
                    distance=min(x,span_x-x,run)
                    self.beam((x,-.011,lo+.015),(x,distance,lo+SLOPE*distance+.015),
                              .025,'paint',0x36393f,depth=.041)
                # Horizontal roof timbers sit just below the boarding.
                for d in np.arange(.5,run-.02,.72):
                    h=lo+SLOPE*d-.175
                    self.block(span_x/2,d,h,span_x-2*d,.082,.14,'oak',.63)
                for x in span(.49,span_x-.49,max(1,round(span_x/1.53))):
                    b=min(x,span_x-x,run)
                    self.beam((x,.181,lo-.192),(x,b,lo+SLOPE*b-.276),.096,'iron',OSSATURE,depth=.095)

    def structure(self):
        self.section('01 · Les Halles','Couverture zinc · ressaut et ventelles')
        self.hip(0,VENT,0.)
        # The upper roof projects slightly beyond the louvred box.
        self.hip(VENT-.177,B,LIFT)
        self.block(0,0,EAVE+B*SLOPE+LIFT+.011,2*(A-B)+.092,.131,.083,'iron',0x797a77,ch=.022,axis=0)
        u,v=A-VENT-.039,B-VENT-.039
        top=EAVE+VENT*SLOPE
        ring=rectangle(-u,u,-v,v)
        for i,p in enumerate(ring):
            with self.edge(p,ring[(i+1)%4]) as length:
                self.block(length/2,0,top+.248,length+.112,.12,.554,'paint',0x262925)
                if self.low:
                    continue
                for j in range(5):
                    self.block(length/2,-.091,top+.021+.094*j,length+.147,.097,.042,'paint',0x727168)
                for x in span(0,length,round(length/1.8)):
                    self.block(x,-.063,top+.238,.065,.183,.515,'iron',0x545450)
        self.section('01 · Les Halles','Charpente métallique · fermes et tirants')
        z0=5.864
        for x in (-P,0,P):
            self.block(x,0,z0,.139,Q*2,.115,'iron',OSSATURE)
            if self.low:
                continue
            # Open steel lattice, seated over the impost line on each long face.
            for s in (-1,1):
                self.block(x,.5*s*Q,6.214,.11,Q,.084,'iron',OSSATURE)
                for i in range(16):
                    a,b=s*Q*i/16,s*Q*(i+1)/16
                    h,k=(z0,6.214) if i%2 else (6.214,z0)
                    self.beam((x,a,h),(x,b,k),.034,'iron',OSSATURE)
                self.beam((x,s*Q,6.104),(x,s*v,top-.24),.135,'iron',OSSATURE,depth=.198)
                self.beam((x,s*v,top-.284),(x,0,EAVE+B*SLOPE+LIFT-.292),.148,'iron',OSSATURE)
                for d in (v,4.84):
                    peak=EAVE+SLOPE*(B-d)-.308
                    self.block(x,s*d,(6.214+peak)/2,.058,.068,peak-6.214,'iron',OSSATURE)
                    self.beam((x,s*d,peak),(x,s*(d+2.059),6.214),.047,'iron',OSSATURE)
                self.beam((x,s*v,top-.28),(x,0,6.214),.056,'iron',OSSATURE)
                self.block(x,s*v,6.214,.131,.26,.211,'paint',0x444846,ch=.018,axis=0)
                self.block(x,s*Q,6.154,.285,.427,.401,'iron',0x46493f)
            self.block(x,0,8.274,.079,.095,4.16,'iron',OSSATURE)
        for sign in (-1,1):
            self.block(0,sign*v,top-.269,2*u,.154,.156,'iron',OSSATURE)
            self.block(sign*u,0,top-.269,.154,2*v,.156,'iron',OSSATURE)
            if not self.low:
                for s in (-1,1):
                    self.beam((2*s*P,sign*Q,6.185),(s*u,sign*v,top-.237),
                              .137,'iron',OSSATURE,depth=.187)
        self.block(0,0,EAVE+B*SLOPE+LIFT-.231,2*(A-B)+.364,.16,.238,'iron',OSSATURE)

    def fountain(self):
        # The OSM tap is near the service wall. The stone basin apron and
        # articulated cast-iron spindle are derived from the north view.
        self.section('02 · Le service','Borne-fontaine et grille')
        k=self.terrain(0,.27)+.062
        self.obstacle(-.277,.277,-.046,.505,k-.27,k+.873,'Borne-fontaine')
        self.block(0,.28,k-.113,.695,.82,.238,'mineral',.513,ch=.034)
        self.lathe(0,.132,[(k,.261),(k+.133,.235),(k+.18,.178),(k+.655,.147),
                           (k+.711,.194),(k+.781,.203),(k+.853,.15),(k+.898,.036)],
                   'iron',0x303935,16)
        self.lathe(0,.38,[(k+.084,.112),(k+.21,.229),(k+.239,.245),(k+.263,.219),
                          (k+.161,.117)],'iron',0x465147,20,aspect=.837)
        if self.low:
            return
        for x in span(-.134,.134,7):
            self.block(x,.387,k+.236,.018,.213,.019,'iron',0x272d26)
        for a in span(0,pi,9):
            self.beam((.167*cos(a),.132+.167*sin(a),k+.195),(.145*cos(a),.132+.145*sin(a),k+.63),
                      .019,'iron',0x50594a)
        self.beam((0,.24,k+.638),(0,.398,k+.638),.056,'iron',0xb7a075,sides=8)
        self.beam((0,.398,k+.652),(0,.398,k+.563),.048,'iron',0xb7a075,sides=8)
        self.lathe(0,.143,[(k+.85,.099),(k+.886,.094),(k+.951,.041)],'iron',0xa5956c,12)
        self.flat(-.21,.21,.691,.983,k+.009,'iron',0x30322d)
        for t in span(-.192,.192,9):
            self.flat(t-.009,t+.009,.698,.98,k+.012,'iron',0x78796b)

    def frieze(self):
        """A new hand-drawn composition. The reference shows painted faces,
        calligraphic figures and waves, rather than a sign carrying text."""
        w,h=9.91,1.744
        self.block(0,0,0,w,.087,h,'oak',.497,ch=.024,axis=1)
        self.slab(0,-.046,0,w-.113,h-.11,1.,'mineral')
        black,red,ochre,azure=0x302a2b,0xb64433,0xe29b55,0x317c82
        warm,paper,clay=0xd68859,0xffebc8,0x8c4336
        def depth(i):
            return -.049-.00138*i
        def poly(c,i,p):
            self.panel3([(x,depth(i),z) for x,z in p],'mineral',c)
        def oval(c,i,x,z,a,b,n=17):
            poly(c,i,[(x+a*cos(t),z+b*sin(t)) for t in span(0,tau,n,False)])
        def ink(c,i,p,width):
            v=[]
            for j,(x,z) in enumerate(p):
                a,b=p[max(0,j-1)]
                u,t=p[min(len(p)-1,j+1)]
                r=width*(.19 if j in (0,len(p)-1) else .52)/hypot(u-a,t-b)
                for s in (-1,1):
                    v.append((x+s*r*(t-b),depth(i),z-s*r*(u-a)))
            self.put(v,[(i,i+1,i+3,i+2) for i in range(0,len(v)-2,2)],'mineral',c)
        # River, ochre moon and the red curve of the banks.
        oval(ochre,0,-.81,.283,.444,.451)
        for i in range(3):
            ink((azure,black,clay)[i],1+i,[(x,-.441+.122*sin(2.4*x)+.112*i)
                                          for x in span(-4.84,4.84,48)],.136 if i==0 else .031)
        # Three different silhouettes. All coordinates in the cartouches are
        # drawn here in metres. No photograph or existing graphic is embedded.
        def face(x,z,k,flip,hair,flesh):
            def points(p):
                return [(x+u*k*flip,z+v*k) for u,v in p]
            def stroke(c,i,p,w):
                ink(c,i,points(p),w*k)
            def area(c,i,p):
                poly(c,i,points(p))
            area(hair,5,[(-.86,-.73),(-.98,.12),(-.704,.417),(-.519,.779),(.408,.762),
                         (.744,.532),(.921,-.123),(.643,-.733)])
            area(flesh,6,[(-.702,.548),(.301,.643),(.559,.333),(.48,-.265),(.18,-.647),
                          (-.179,-.591),(-.59,-.289)])
            area(clay,7,[(-.702,.548),(-.247,.596),(-.371,.265),(-.281,-.152),(-.091,-.592),
                         (-.35,-.469),(-.592,-.282)])
            area(black,8,[(-.758,.761),(.535,.751),(.671,.355),(.276,.459),(-.274,.383),(-.635,.198)])
            for u in (-.299,.282):
                if hair==red:
                    stroke(black,11,[(u-.169,.177),(u-.016,.117),(u+.156,.124)],.06)
                else:
                    area(paper,9,[(u-.176,.133),(u+.014,.239),(u+.152,.197),(u+.083,.106),(u-.08,.074)])
                    oval(black,10,x+flip*k*u,z+.15*k,.069*k,.084*k)
                    stroke(black,11,[(u-.229,.154),(u-.026,.258),(u+.181,.192)],.057)
                stroke(black,12,[(u-.211,.287),(u-.062,.344),(u+.162,.331)],.039)
            stroke(black,13,[(-.062,.319),(-.004,-.043),(.073,-.123),(-.116,-.127)],.069)
            if hair==azure:
                oval(black,14,x,z-.348*k,.165*k,.191*k)
                stroke(red,15,[(-.157,-.412),(-.014,-.515),(.175,-.467)],.055)
                stroke(ochre,15,[(-.901,.586),(-.368,.687),(.272,.656),(.743,.49)],.093)
                area(azure,19,[(.86,.573),(.746,-.233),(.462,-.706),(1.043,-.386)])
            else:
                area(black,14,[(-.246,-.251),(-.114,-.208),(.026,-.241),(.161,-.192),
                               (.238,-.269),(.082,-.415),(-.066,-.379)])
                stroke(red,15,[(-.228,-.293),(-.031,-.331),(.183,-.277)],.066)
            stroke(paper,16,[(-.009,.054),(.133,-.061),(.249,-.081)],.043)
            stroke(black,17,[(-.73,.441),(-.62,-.139),(-.394,-.456),(-.091,-.644),
                             (.206,-.682),(.419,-.464)],.036)
            if hair!=azure:
                for s in (-1,1):
                    oval(ochre,18,x+flip*k*s*.702,z-k*.13,.083*k,.143*k)
        face(-3.79,.019,.976,1,black,warm)
        face(-1.967,.052,.728,-1,red,ochre)
        face(3.683,-.023,1.,-1,azure,warm)
        if self.low:
            return
        # Market-day musicians and a loose ink rhythm across the central panel.
        for j,(x,c,s) in enumerate([(-.724,clay,1),(.41,black,-1),(1.602,azure,1)]):
            oval(c,6,x,.463,.167,.191)
            poly(c,7,[(x-.174,.253),(x+.174,.224),(x+.294,-.309),(x-.283,-.324)])
            for a in (-1,1):
                ink(black,8,[(x+.144*a,-.249),(x+.153*a,-.536),(x+.224*a+.088*s,-.745)],.078)
                ink(c,9,[(x+.121*a,.132),(x+.383*a,.127),(x+.534*a,.223+.177*a*s)],.103)
            if j==1:
                oval(ochre,10,x+.211,-.094,.235,.311)
                ink(clay,11,[(x+.091,-.293),(x+.691,.532)],.097)
                oval(black,12,x+.24,-.084,.078,.075)
        for j in range(7):
            x=-3.03+.865*j
            ink(red,20,[(x+(.317+.052*sin(j*2.7))*(1-t*.124)*sin(t),-.599+.181*(1-t*.117)*cos(t+j*.315))
                        for t in span(-1,6.91,19)],.064)
        for i,x in enumerate((-2.901,-1.132,-.369,.946,2.273,2.583)):
            z=.595+.128*sin(i*2.88)
            ink(black,21,[(x-.158,z+.057),(x-.025,z-.056),(x+.202,z+.083)],.046)

    def service(self):
        self.section('02 · Le service','Annexe enduite · locaux du marché')
        x0,x1=-12.217,-1.522
        rear,front=-11.612,-6.929
        mid=.5*(x0+x1)
        left,right=x0+.15,x1-.211
        self.zone(rectangle(x0,x1,rear,front))
        self.obstacle(x0,x1,rear,front,-.43,5.955,'Annexe des Halles')
        # A second fit through the returns behind the screen wall gives a
        # transverse gable, with a shorter (landward) east slope.
        ridge=-6.311
        peak=5.813
        e0=peak-(ridge-x0)*.586
        e1=peak-(x1-ridge)*.57
        self.prism([(x0,-.415),(x1,-.415),(x1,e1-.055),(ridge,peak-.055),(x0,e0-.055)],
                   rear,front-.069,'mineral',.919,axis=1)
        self.block(mid,front-.173,2.788,x1-x0,.346,6.369,'mineral',.914)
        for x in (left,right):
            self.block(x,front-.118,2.86,.322,.283,6.126,'mineral',.986)
        for x,e,s in [(x0-.282,e0-.165,-1),(x1+.282,e1-.161,1)]:
            p,q=rear-.218,front-.195
            self.quad((x,p,e),(x,q,e),(ridge,q,peak),(ridge,p,peak),
                      'slate',.964,[(p/4,0),(q/4,0),(q/4,abs(x-ridge)*.29),(p/4,abs(x-ridge)*.29)])
            self.beam((x,p,e-.036),(ridge,p,peak-.034),.132,'iron',0x626662,depth=.141)
            self.block(x,.5*(p+q),e-.074,.128,q-p,.139,'iron',0x585956)
            if not self.low:
                self.lathe(x-.15*s,rear+.167,[(-.126,.061),(e-.113,.051)],'iron',0x898c8b,9)
        self.beam((ridge,rear-.232,peak),(ridge,front-.164,peak),.104,'iron',0x817871,sides=8)
        self.cover(rectangle(x0,x1,rear,front),2.24)
        for x,y,a in [(-9.387,front,pi),(-7.261,rear,0)]:
            with self.local(x,y,0,a):
                k=max(.088,self.terrain(0,-.2)+.052)
                self.block(0,-.019,k+1.094,1.326,.054,2.19,'iron',0x393e3e)
                self.slab(0,-.052,k+1.068,1.195,2.124,0x505556,'paint',.81)
                if not self.low:
                    self.frame(0,-.065,k,1.298,2.177,.045,.068,0x303637)
                    self.block(.449,-.094,k+.998,.057,.044,.208,'iron',0xbbbdbb)
                    self.block(.392,-.137,k+1.058,.169,.034,.028,'iron',0xc6c6bd)
                    self.slab(0,-.061,k+1.674,.179,.063,0xdedbc3)
        with self.local(-3.625,front):
            self.fountain()
        with self.local(mid,front+.066,4.797,pi):
            self.section('02 · Le service','Frise du marché · motif original')
            self.frieze()

    def rayonnages(self,w,z,h,bay):
        """One short, recessed shelf return. Panes share the existing Vitrine pass."""
        self.slab(0,.886,z+h/2,w+.091,h+.08,0x443f38,'matte',.55)
        self.flat(-w/2,w/2,.132,.892,z,'oak',.536)
        self.flat(-w/2,w/2,.132,.892,z+h,'matte',0x604e40)
        for s in (-1,1):
            self.block(s*w*.5,.549,z+h/2,.056,.669,h,'matte',0x70685a)
        if bay%3==2:
            # One drawn blind, with the opposite leaf left visible.
            self.slab(-w*.244,.249,z+h*.5,w*.487,h,0xcac1ab,'matte',.62)
            for k in range(13):
                self.slab(-w*.467+w*.036*k,.237,z+h*.5,.023,h,0xa39989,'matte',.67)
        bindings=(0x8c4c39,0x966437,0xb7af89,0x968577,0x686655,0x453e37,0x3e5557,
                  0x7f847a,0x674747,0x514d52,0xc0ad83,0x7e8670)
        s=-1 if bay%2==0 else 1
        x0=min(.408*s*w,.064*s*w)
        x1=max(.408*s*w,.064*s*w)
        for j in range(4):
            k=z+.146+j*.367
            self.block((x0+x1)/2,.667,k,x1-x0+.089,.34,.036,'oak',.462)
            a=x0
            while a<x1-.041:
                u=self.rng.uniform(.034,.12)
                r=self.rng.uniform(.168,.313)
                c=self.rng.choice(bindings)
                self.slab(a+u/2,.521,k+.012+r*.5,u-.007,r,c,'matte',.72)
                if self.rng.random()<.36:
                    self.slab(a+u/2,.517,k+r*.8,u-.014,.014,0xc0a177)
                a+=u
        if bay%4==0:
            self.slab(0,.736,z+h*.79,w-.026,.11,0xf7debb,'piece',.77)

    def baie(self,bay,index,doors=False):
        x,z,w,h=bay
        with self.local(x):
            sash=0xe6e5de
            if self.low:
                self.vitrage(0,.091,z,w,h,cols=2,rows=3,c=0x516063,f=sash,t=.104)
                return
            # A pale cut-stone surround. The two casements sit behind it.
            self.frame(0,-.021,z-.14,w+.294,h+.288,.141,.15,1.,'mineral')
            if not doors:
                self.block(0,-.091,z-.06,w+.318,.384,.118,'mineral',.926,ch=.021)
                self.block(0,-.043,z-.167,w+.139,.172,.095,'mineral',.863,ch=.014)
                self.rayonnages(w,z,h,index)
            else:
                self.slab(0,.311,z+.5*h,w+.09,h+.08,0x353d40,'matte',.58)
            self.slab(0,.12,z+.5*h,w+.009,h+.024,0xb1c3c0,'vitrine',.656)
            self.frame(0,.087,z,w,h,.086,.092,sash)
            cross=z+h-.848
            self.block(0,.065,z+.5*h,.179,.137,h,'paint',sash,ch=.014)
            for a in (-1,1):
                u=a*(w+.085)*.25
                span_x=w*.5-.155
                self.frame(u,.079,z+.064,span_x,h-.128,.053,.08,sash)
                self.block(u,.051,cross,span_x,.086,.097,'paint',sash)
                if doors and index==2 and a>0:
                    # The secondary opening has a single door beside a raised sill.
                    self.block(u,-.047,.88,span_x,.223,.907,'mineral',.856)
                    self.block(u,-.084,1.323,span_x+.069,.312,.093,'mineral',.963,ch=.011)
                    self.block(u,.05,2.284,span_x,.089,.036,'paint',sash)
                elif doors:
                    self.block(u,.064,z+.161,span_x,.085,.244,'paint',0x8d9594)
                    self.block(a*.194,-.011,z+1.079,.036,.043,.561,'iron',0xc2bbb0)
                    for d in (-1,1):
                        self.block(a*.194,.024,z+1.079+d*.21,.031,.087,.033,'iron',0xa3a69e)
                else:
                    self.block(u,.064,z+(cross-z)*.5,span_x,.079,.032,'paint',sash)
                    self.block(a*.18,.036,z+1.01,.026,.057,.127,'iron',0x787566)
                if not doors or index==2:
                    self.block(u,.074,cross+.407,.029,.054,.786,'paint',sash)

    def portail(self,x):
        self.section('03 · Bibliothèque','Marquise cintrée · entrée nord-est')
        # Barrel hood over the original entrance. The two posts are solid,
        # the pavement and the space between them remain traversable.
        with self.local(x):
            w=2.04
            y0=-2.785
            self.cover(rectangle(-w,w,y0,.012),3.49)
            self.zone(rectangle(-w,w,y0,.1))
            self.surface(*rectangle(-1.977,1.977,y0,.146),'mineral',.852,.059,dist=.37)
            self.block(0,y0+.009,.302,3.951,.079,.227,'mineral',.86,ch=.012,axis=0)
            for u in (-1.985,1.985):
                self.block(u,y0*.5,.356,.048,-y0,.13,'mineral',.797)
            for s in (-1,1):
                u=s*(w-.094)
                self.block(u,y0+.145,1.946,.104,.116,3.349,'iron',0x5b3931)
                self.obstacle(u-.063,u+.063,y0+.071,y0+.217,-.18,3.653,'Poteau de marquise')
                self.block(u,y0+.145,.539,.199,.19,.413,'iron',0x593b35,ch=.012)
                self.block(u,y0*.5,3.592,.124,-y0+.174,.113,'iron',0x604437)
            n=6 if self.low else 22
            xs=span(-w,w,n)
            arch=[(u,3.57+sqrt(2.78**2-u**2)-1.882) for u in xs]
            shell=arch+[(u,z-.087) for u,z in reversed(arch)]
            self.prism(shell,y0,.032,'paint',0x464649,1)
            if self.low:
                return
            for (a,b),(c,d) in zip(arch,arch[1:]):
                self.quad((a,y0,b-.092),(a,0,b-.092),(c,0,d-.092),(c,y0,d-.092),'paint',0x652f2f)
                self.beam((a,y0-.017,b-.042),(c,y0-.017,d-.042),.061,'iron',0x794139,depth=.114)
            for u in span(-1.86,1.86,11):
                h0=3.351+sqrt(2.78**2-u**2)-1.882
                self.curve([(u+.147*cos(t)*(1.-.094*t),h0+.143*sin(t)*(1.-.094*t))
                            for t in span(1.47,7.916,17)],y0-.027,.02,0x603d35)
            for u,z in arch[2:-1:2]:
                self.block(u,.5*y0,z,.027,-y0,.04,'iron',0x292c2e)
            self.block(0,-.756,3.641,3.61,.12,.527,'paint',0x353941,ch=.052,axis=1)
            self.lettering('BIBLIOTHÈQUE',0,-.821,3.655,2.978,.28,IVOIRE)
            for s in (-1,1):
                self.block(s*1.319,-.756,4.006,.032,.032,.392,'iron',0x43403d)
                self.beam((s*(w-.092),y0+.171,3.033),(s*(w-.092),y0+.623,3.58),
                          .055,'iron',0x68473e)

    def annonces(self):
        # A shallow notice case beside the entry, under the curved canopy.
        # Blank sheets and a graphic of books avoid publishing fictitious hours.
        with self.local(30.173,9.528,0,pi):
            self.block(0,.008,2.04,.924,.157,1.333,'iron',0x363933,ch=.038,axis=1)
            self.slab(0,-.076,2.04,.848,1.242,0x423e34)
            if self.low:
                return
            self.slab(0,-.081,2.309,.772,.626,0xdedbc3)
            self.slab(0,-.082,2.517,.772,.213,0x294246)
            self.lettering('LANGEAIS',0,-.086,2.518,.623,.096,IVOIRE)
            for i,c in enumerate((0x8c4a31,0xcb9b4a,0x884237,0x285765,0xb7a052,0x763e36)):
                a=-.315+i*.118
                h=.212+.084*cos(2*i)
                self.slab(a,-.087,2.065+h/2,.095,h,c)
                self.slab(a,-.089,2.101,.066,.013,IVOIRE)
            for i in (-1,1):
                self.slab(i*.187,-.082,1.719,.334,.437,0xe8e5d7)
                self.slab(i*.187,-.085,1.881,.284,.037,0x5d3731)
                for j in range(6):
                    self.slab(i*.187,-.085,1.81-j*.04,.238-.073*(j%3==2),.011,0x6a6b63)
            self.slab(0,-.094,2.04,.82,1.217,0xa9bbc0,'vitrine')
            self.frame(0,-.096,1.402,.91,1.287,.038,.047,0x6c6561,'iron')

    def fronton(self,x):
        self.section('03 · Bibliothèque','Avant-corps central · fronton et modénature')
        with self.local(x):
            w=3.958
            base=5.117
            peak=7.562
            self.prism([(-w,base-.197),(w,base-.197),(0,peak)],-.245,.483,'mineral',.969,1)
            self.course(0,-.193,4.798,2*w,[(.128,.128,.922),(.189,.14,1.),(.235,.083,.977)])
            for s in (-1,1):
                u=s*(w-.194)
                self.block(u,-.084,2.52,.392,.216,4.801,'mineral',.982,ch=.009)
                self.course(u,-.18,.349,.388,[(.093,.218,.863),(.071,.109,.933),(.053,.081,.988)])
                self.course(u,-.18,4.506,.388,[(.097,.193,.933),(.117,.081,.991),(.145,.065,.978)])
                self.beam((s*w,-.227,base-.06),(0,-.227,peak-.043),.253,'mineral',.983,depth=.173)
                self.beam((s*w,-.278,base-.157),(0,-.278,peak-.14),.131,'mineral',.929,depth=.058)
                # Cross-gable intersects the north roof, terminating under its ridge.
                self.quad((0,-.325,peak),(s*w,-.325,base),(s*w,.32,base),
                          (0,3.793,peak),'slate',1.,[(0,1.05),(0,0),(.16,0),(1.05,1.05)])
            self.beam((0,-.35,peak+.013),(0,3.793,peak+.013),.075,'iron',0x6a6b69,sides=7)
            if not self.low:
                self.slab(0,-.265,7.004,.323,.382,.919,'mineral')
                for i in (-1,1):
                    self.block(i*3.727,-.221,4.645,.127,.097,.192,'mineral',.879,ch=.029)
                    self.fleur(i*3.727,-.272,4.645,.079,6)

    def bibliotheque(self):
        self.section('03 · Bibliothèque','Corps de bâtiment et baies profondes')
        x0,x1=-.426,31.027
        width=x1-x0
        y0,y1=.348,9.451
        peak,ridge,pitch=8.357,4.899,.6556
        self.zone(rectangle(x0,x1,y0,y1))
        self.obstacle(x0,x1,y0,y1,-.46,5.197,'Bibliothèque municipale')
        self.block((x0+x1)/2,(y0+y1)/2,2.392,width-.786,y1-y0-2.139,5.729,'mineral',.723)
        eave=peak-(ridge-y0)*pitch
        self.prism([(y0,5.138),(y1,5.138),(y1,eave-.024),(ridge,peak-.029),(y0,eave-.024)],
                   x0,x1,'mineral',.977,0)
        for u in (x0+.142,x1-.142):
            self.block(u,(y0+y1)/2,2.385,.284,y1-y0-.384,5.506,'mineral',.991)
        for entrance in (False,True):
            # The pediment and two canopy ridges locate the entrance on the
            # north-east side, facing the car park. The hall faces its rear.
            with self.local(x1 if entrance else x0,y1 if entrance else y0,0,pi if entrance else 0):
                self.section('03 · Bibliothèque','Menuiseries · '+('parking' if entrance else 'Halles'))
                middle=15.67
                centres=[middle+3.711*(i-3.5) for i in range(8)]
                doors=(0,2) if entrance else ()
                holes=[]
                for i,x in enumerate(centres):
                    z=.455 if i in doors else 1.316
                    w=2.53 if i==0 and entrance else 2.22
                    holes.append((x,z,w,4.076-z))
                # The same masonry forms both the reveal and the frontage.
                a=0
                for x,z,w,h in holes:
                    l,r=x-w*.5,x+w*.5
                    for j,k,b,t in ((a,l,-.527,5.138),(l,r,-.527,z),(l,r,z+h,5.138)):
                        self.stripwall(j,k,0,b,t,'mineral',.991,.275)
                    a=r
                self.stripwall(a,width,0,-.527,5.138,'mineral',.991,.275)
                self.bossage(0,width,0,.604,4.883,[(*h,0.) for h in holes],pas=.46,lit=.007,ton=.93,large=1.187)
                cut=[0]+[v for i in doors for v in (centres[i]-1.219,centres[i]+1.219)]+[width]
                for a,b in zip(cut[::2],cut[1::2]):
                    self.block((a+b)/2,-.019,.182,b-a,.074,.901,'mineral',.738)
                    self.block((a+b)/2,-.047,.653,b-a,.115,.071,'mineral',.872)
                self.course(width/2,0,4.803,width,[(.091,.108,.912),(.146,.073,.96),(.211,.111,1.)])
                for i,h in enumerate(holes):
                    self.baie(h,i,i in doors)
                for x in (.189,width-.192):
                    self.block(x,-.027,2.369,.374,.121,4.994,'mineral',.957)
                for x in (4.356,11.419,19.951,27.133):
                    self.pipe(x,0,-.054,5.105,.316)
                if entrance:
                    self.portail(centres[0])
                    self.fronton(middle)
        self.section('03 · Bibliothèque','Ardoises, lucarne et descentes')
        self.saddle(x0,x1,y0,ridge,y1,peak,pitch,.977,'slate',edge=.234,over=.341,end=False)
        with self.local(x1-6.427,y1-.927,0,pi):
            a=.844
            base=5.889
            self.prism([(-a,base-.199),(a,base-.199),(0,base+.626)],-.047,1.048,'iron',0x454541,1)
            self.panel3([(-.668,-.054,base),(.668,-.054,base),(0,-.054,base+.518)],'glass',0x26373e)
            for s in (-1,1):
                self.beam((s*a,-.09,base-.037),(0,-.09,base+.656),.118,'mineral',1.,depth=.109)
                self.quad((0,-.114,base+.703),(s*a,-.114,base-.028),
                          (s*a,.33,base-.028),(0,1.441,base+.703),'slate',.86)
        self.annexe()
        self.annonces()

    def annexe(self):
        self.section('03 · Bibliothèque','Aile basse et appentis')
        x0,x1=30.993,37.507
        y0,y1=-1.426,8.981
        self.zone(rectangle(x0,x1,y0,y1))
        self.obstacle(x0,x1,y0,y1,-.379,3.04,'Aile basse de la bibliothèque')
        self.prism([(y0,-.43),(y1,-.43),(y1,3.792),(4.719,6.415),(y0,2.642)],x0,x1,'mineral',.927,0)
        self.saddle(x0,x1,y0,4.719,y1,6.45,.616,.945,'slate',edge=.172,over=.291,end=False)
        self.prism([(35.231,.012),(37.525,.012),(37.525,3.482),(36.378,4.261),(35.231,3.482)],
                   8.895,11.545,'mineral',.948,1)
        self.obstacle(35.231,37.525,8.895,11.545,-.127,3.516,'Retour de l’aile basse')
        self.zone(rectangle(35.231,37.525,8.895,11.545))
        with self.local(36.378,11.553,0,pi/2):
            self.saddle(-3.39,.118,-1.147,0,1.147,4.288,.667,.932,'slate',edge=.089,over=.152,end=False)
        for x,y,a in [(32.531,y0,0),(34.29,y0,0),(36.077,y0,0),(36.37,11.545,pi),
                      (32.032,y1,pi),(33.929,y1,pi)]:
            with self.local(x,y,0,a):
                k=max(.312,self.terrain(0,-.194)+.064)
                self.block(0,-.007,k+1.009,1.235,.066,2.024,'paint',0x626864)
                # Leave a gap between the backing panel and both glazing levels.
                self.vitrage(0,-.099,k+.212,.976,1.671,cols=2,rows=3,c=0x39464d,f=PERLE,t=.046)
                self.frame(0,-.08,k,1.311,2.101,.103,.124,1.,'mineral')
        self.pipe(x1-.159,y0,-.041,2.525,.309)
        with self.local(x1,(y0+y1)/2,0,pi*.5):
            for x in (-2.47,0,2.47):
                self.vitrage(x,-.062,.889,1.26,1.586,cols=2,rows=3,c=0x4f5657,f=LAVIS)
                self.frame(x,-.03,.733,1.472,1.82,.122,.141,1.,'mineral')

    def apron(self,p,asphalt,grade=None,spacing=.769):
        # Respect the pre-existing road TIN. The steep corner at the bike
        # racks needs a finer sampling interval than the flat market floor.
        (x0,y0),(x1,_),(_,y1),_=p
        if self.low:
            spacing=1.678
        n=max(1,math.ceil((x1-x0)/spacing))
        m=max(1,math.ceil((y1-y0)/spacing))
        verts=[]
        faces=[]
        colors=[]
        for j,y in enumerate(span(y0,y1,m)):
            for i,x in enumerate(span(x0,x1,n)):
                delta=.04 if x< -19.1 and -.6<y<5.2 else .029
                if x>32.52 and -2.63<y<5.245:
                    # Feather the edge where the square meets the asphalt.
                    d=max(0.,33.535-x,y-4.235,-1.62-y)
                    delta=lin(.009,delta,min(1.,d))
                h=self.terrain(x,y)+(.062 if self.low else delta)
                if grade:
                    h=max(h,grade(x,y))
                verts.append((x,y,h))
                # Broad wear at grade changes, the stone wall and the eaves.
                proximity=min(abs(35.43-x),abs(25.61-.036*x-y),abs(y+18.2))
                if asphalt:
                    proximity=min(proximity,abs(y-35.84+.035*x) if y>32 else 6.)
                tone=.934+.036*sin(x*.979+sin(y*1.067))+.023*sin(y*.615)
                tone*=1.-.255*max(0.,1.-proximity/.841)
                colors.append(mod((.372,.389,.464) if asphalt else (.989,1.,1.),tone))
                if i*j:
                    k=j*(n+1)+i
                    faces.extend([(k-n-2,k-n-1,k),(k-n-2,k,k-1)])
        self.put(verts,faces,'sport' if asphalt else 'sand',colors)

    def paving(self):
        self.section('04 · Place de l’Europe','Enrobé et placette en stabilisé')
        # One apron falls gently towards the car park. Three pale courts
        # meet it from the library, the side street and the south wall.
        market=(.08,.004,-.012)
        ramp=(-.948,.09425,0.)
        x0,x1=-1.42,13.54
        y0,y1=-6.94,8.96
        a,b=-.85,4.85
        def deck(l,r,f,t,plane=None,asphalt=False,style='Place de l’Europe'):
            p=rectangle(l,r,f,t)
            if plane:
                self.floor(p,*plane,name=style)
            fn=(lambda x,y:plane[0]+x*plane[1]+y*plane[2]) if plane else None
            tight=l< -17 and f<4.2 and t>-.8
            self.apron(p,asphalt,fn,.491 if tight else .909)
        # Match the orthophoto's hard surface break at the north-west car park.
        deck(-24.71,x0,y1,26.29,asphalt=True)
        deck(-24.71,-20.3,3.54,y1,asphalt=True)
        deck(-24.71,-20.3,-16.13,3.54)
        deck(-20.3,x0,-16.13,y0)
        deck(-20.3,-17.35,y0,y1,market,True,'Sol des Halles')
        deck(-17.35,11.377,y0,y1,market,True,'Sol des Halles')
        deck(11.377,x1,y0,a,market,True,'Sol des Halles')
        deck(11.377,x1,a,b,ramp,True,'Rampe des Halles')
        deck(11.377,x1,b,y1,market,True,'Sol des Halles')
        deck(x0,x1,y1,26.04,NORD)
        deck(x0,x1,-18.28,y0,SUD)
        # Stop just short of the rounded end of the service road, including
        # the drivable collision width. Keep its asphalt and elevation intact.
        deck(x1,33.535,-18.28,24.374,EST)
        deck(33.535,35.27,-18.28,-1.62,EST)
        deck(33.535,35.27,4.235,24.374,EST)
        deck(x1,30.119,24.374,25.755,EST)
        # Measured gap in the south wall and a clipped hedge at the service yard.
        self.zone(rectangle(-27.7,35.28,-16.109,26.248))
        # Preserve these two surveyed trunks and their existing crown sizes
        # while clearing undergrowth across the otherwise paved square.
        self.trees.extend([[138.5,4.5,40.3,9.6,2.96,0],[146.5,41.5,40.67,6.52,2.85,0]])
        self.zone(rectangle(5.1,29.178,-19.05,-17.451))
        for p,q,plane in [((x0,y1),(x1,y1),NORD),((x0,y1),(x0,25.67),NORD),
                          ((x1,y0),(x0,y0),SUD),((x1,y0),(x1,a),EST),((x1,b),(x1,y1),EST)]:
            self.kerbstones(p,q,plane)
        # The cheeks taper into the asphalt at the foot of the ramp.
        for y in (a,b):
            self.kerbstones((11.377,y),(x1,y),ramp)

    def kerbstones(self,a,b,plane):
        with self.edge(a,b) as length:
            n=max(1,round(length/(3.52 if self.low else .906)))
            def h(x):
                u=lin(a[0],b[0],x/length)
                v=lin(a[1],b[1],x/length)
                return max(plane[0]+plane[1]*u+plane[2]*v,self.terrain(x,0)+.033)+.012
            for i in range(n):
                u,v=length*i/n,length*(i+1)/n
                k,m=h(u),h(v)
                self.prism([(u,k-.291),(v,m-.291),(v,m),(u,k)],-.067,.067,
                           'mineral',self.rng.uniform(.822,.974),1)
                if i and not self.low:
                    self.block(u,0,k-.039,.008,.137,.084,'mineral',.471)

    def wall(self,a,b,h,w,weathered=False):
        with self.edge(a,b) as length:
            self.obstacle(0,length,-w*.5,w*.5,-.35,h,'Mur du jardin' if weathered else 'Muret de la place')
            self.block(.5*length,0,.5*h-.205,length,w,h+.168,'mineral',.941,
                       vary=lambda x,y,z:.422 if z<.173 else .991)
            self.block(.5*length,0,h-.158,length+.031,w+.089,.151,'mineral',.78)
            if self.low:
                self.block(.5*length,0,h-.055,length+.093,w+.14,.119,'mineral',.752)
                return
            n=round(length/.883)
            for i in range(n):
                k=length/n
                self.block((i+.5)*k,0,h-.061,k-.004,w+.142,.122,'mineral',self.rng.uniform(.594,.788),
                           ch=.016,axis=1)
            for x,theta in ((0.,0),(length,pi)):
                with self.local(x,0,0,theta):
                    self.bossage(0,length,-w*.5,.204,h-.184,pas=.283,lit=.009,ton=.789,large=.712)
                    if weathered:
                        for j in range(round(length*2.88)):
                            k=self.rng.uniform(.1,.45)
                            d=self.rng.uniform(.043,.312)
                            u=self.rng.uniform(.22,length-.22)
                            self.panel3([(u-d*.5,-w*.5-.006,h-.199),(u+d*.5,-w*.5-.006,h-.199),
                                         (u+d*.175,-w*.5-.006,h-.211-k)],
                                        'mineral',[tint(.564),tint(.576),tint(.866)])

    def dalles(self):
        if self.low:
            return
        self.section('04 · Place de l’Europe','Bandes en pierre et avaloirs')
        # Pale inlaid stone courses visible in the perpendicular IGN view.
        # They follow the surface and terminate at the asphalt or kerb.
        def height(x,y):
            grade=NORD if x<13.54 and y>8.96 else SUD if x<13.54 else EST
            return max(self.terrain(x,y)+.029,grade[0]+x*grade[1])+.014
        def strip(a,b):
            length=math.dist(a,b)
            u=.093*(b[1]-a[1])/length
            v=.093*(a[0]-b[0])/length
            n=max(1,round(length/.526))
            def pair(t):
                x,y=lin(a[0],b[0],t),lin(a[1],b[1],t)
                return (x+u,y+v,height(x+u,y+v)),(x-u,y-v,height(x-u,y-v))
            for i in range(n):
                p,q=pair((i+.014)/n)
                r,s=pair((i+.986)/n)
                self.quad(p,r,s,q,'mineral',self.rng.uniform(.822,.996))
        for x in (14.917,24.941):
            strip((x,-17.976),(x,24.479))
        strip((4.847,-17.596),(4.847,-7.11))
        strip((4.847,9.087),(4.847,25.391))
        for y in (-13.435,-3.473,6.548,16.527):
            stop=33.49 if y<0 else 35.17
            for u,v in [(13.61,14.817),(15.016,24.842),(25.042,stop)]:
                strip((u,y),(v,y))
            if y<-7. or y>9.:
                strip((-1.371,y),(4.748,y))
                strip((4.951,y),(13.484,y))
        # Small cast drains at the street-side courses.
        for x,y in [(14.917,-13.435),(24.941,-3.473),(24.941,16.527)]:
            k=height(x,y)+.006
            self.block(x,y,k-.046,.501,.491,.096,'iron',0x51534d,ch=.016)
            self.flat(x-.204,x+.204,y-.197,y+.197,k+.005,'matte',0x262b29)
            for u in span(-.183,.183,8):
                self.flat(x+u-.009,x+u+.009,y-.19,y+.19,k+.009,'iron',0x636661)
            self.flat(x-.196,x+.196,y-.011,y+.011,k+.012,'iron',0x695e52)

    def haie(self,a,b,z,h,w,col,amplitude):
        """A clipped shrub mass with small ridges and sparse leaf silhouettes."""
        with self.edge(a,b) as length, self.local(z=z):
            if self.low:
                self.block(length/2,0,h*.5,length,w,h,'hedge',col)
                return
            rng=self.rng
            xs=span(0,length,round(length/.817))
            rings=[(-.421,0.),(.419,0.),(.493,.208),(.497,.817),(.35,.967),
                   (0.,1.),(-.314,.965),(-.483,.81),(-.489,.206)]
            n=len(rings)
            verts=[]
            tones=[]
            faces=[tuple(range(n-1,-1,-1))]
            for i,x in enumerate(xs):
                top=h+amplitude*rng.uniform(-.635,.798)
                for u,v in rings:
                    verts.append((x,w*u*rng.uniform(.923,1.079),v*top))
                    tones.append(mod(col,rng.uniform(.725,1.)*(.532+.468*v)))
                if i:
                    for m in range(1,n):  # the base is buried
                        j=i*n+m
                        q=i*n+(m+1)%n
                        faces.append((j-n,q-n,q,j))
            faces.append(tuple(range(len(verts)-n,len(verts))))
            self.put(verts,faces,'hedge',tones)
            for s in (-1,1):
                for i in range(round(length*2.206)):
                    x=i/2.206+.119
                    self.foliage(x,s*.366*w,h-.284+rng.uniform(-.11,.077),.652,.427,
                                 rng.uniform(-.374,.397),s*.089,mod(col,rng.uniform(.716,1.)),i%4)
                for i in range(round(length*h*1.63)):
                    x=rng.uniform(.1,length-.1)
                    t=rng.uniform(.081,.815)
                    self.foliage(x,s*.468*w,h*t,.7,.574,
                                 rng.uniform(-.185,.222),s*.093,mod(col,.417+.42*t),i%4)

    def planters(self):
        self.section('04 · Place de l’Europe','Murets de tuffeau et jardin clos')
        self.wall((-1.726,14.682),(5.569,14.682),.803,.468)
        self.wall((-1.726,14.93),(-1.726,22.932),.803,.468)
        self.wall((5.292,-17.938),(28.932,-18.469),1.793,.493,True)
        for a,b,z,h,w,c,m,name in [
                ((8.281,-21.95),(29.551,-22.52),.009,3.24,1.906,.838,.312,'Haie du jardin'),
                ((-17.421,-12.762),(-2.404,-12.923),-.052,2.858,1.302,.894,.08,'Haie des locaux de service'),
                ((35.856,-15.31),(35.793,-3.304),-.167,1.227,.812,.956,.064,'Haie de la place')]:
            self.haie(a,b,z,h,w,c,m)
            with self.edge(a,b) as length:
                self.obstacle(.05,length-.05,-w*.466,w*.466,z-.09,z+h,name)
        # Small pruned trees along the edge of the service road, at the
        # measured class 4/5 clusters. Keep the two existing mature trees.
        for x,y,h,r in [(35.91,4.93,2.766,.673),(36.03,9.739,2.217,.559),(36.371,14.627,2.522,.612),
                        (36.21,19.564,2.433,.662),(35.824,-4.18,3.913,.687),(35.956,-8.029,2.474,.638)]:
            k=self.terrain(x,y)
            self.tree(x,y,k,h-k,r,1)

    def grille(self,x,y,size):
        # The street-tree centre is the retained trunk in world['trees'].
        with self.local(x,y):
            k=self.terrain(0,0)+.047
            self.block(0,0,k-.058,size,size,.116,'iron',0x44463b,ch=.064)
            self.lathe(0,0,[(k,.267),(k+.01,.267)],'matte',0x514636,12)
            if self.low:
                return
            for i in (-1,1):
                for u in span(-.435,.435,13):
                    x0=.271 if abs(u*size)<.268 else .021
                    self.flat(*sorted((x0*i,.461*size*i)),u*size-.018,u*size+.018,k+.005,'iron',0x262925)
                self.block(.48*size*i,0,k,.057,size,.044,'iron',0x666554)
                self.block(0,.48*size*i,k,size-.051,.057,.044,'iron',0x666554)

    def abords(self):
        self.section('04 · Place de l’Europe','Parvis de la bibliothèque et stationnement')
        # The library faces a sandy apron with a short row of spaces. Keep
        # the established tree group at its west end and the lane beyond.
        self.zone(rectangle(-.169,9.693,34.041,37.19))
        self.zone(rectangle(9.693,35.873,33.306,42.058))
        self.apron(rectangle(-.084,10.03,34.36,37.236),False)
        self.apron(rectangle(10.03,35.718,33.226,42.025),False,spacing=.609)
        self.haie((34.652,37.682),(34.984,42.097),.13,3.966,1.15,.843,.215)
        with self.edge((34.652,37.682),(34.984,42.097)) as length:
            self.obstacle(0,length,-.499,.499,-.14,4.096,'Haie du parvis')
        # A pencil cypress rises above the far end of the low wing.
        self.tree(37.952,23.784,self.terrain(37.952,23.784),12.975,1.171,1)
        self.apron(rectangle(-27.642,-24.71,3.54,26.29),False,spacing=.421)
        self.zone(rectangle(35.242,42.394,4.161,20.054))
        self.zone(rectangle(35.242,42.394,-15.862,-1.601))
        self.apron(rectangle(35.27,36.57,4.235,20.452),False)
        self.apron(rectangle(35.27,36.57,-16.105,-1.62),False)
        self.section('04 · Place de l’Europe','Bordures, liserés et emplacement adapté')
        # The native traffic mesh already has the dark parking surface.
        # Avoid adding a second sheet underneath the parked vehicles.
        def line(a,b,h=.015,w=.082,c=0xdbd9ca):
            with self.edge(a,b) as length:
                self.surface(*rectangle(0,length,-w*.5,w*.5),'matte',c,h,dist=.376)
        for a,b in [(-15.666,-1.596),(4.113,19.614)]:
            line((36.62,a),(36.62,b),.039,.176)
            line((41.533,a),(41.533,b))
        for y in (-15.665,-13.165,-10.665,-8.165,-5.665,-3.165,4.113,7.353,9.818,12.284,
                  14.749,17.214,19.679):
            line((36.59,y),(41.551,y))
        # Narrow rows of inlaid stone, parallel to the façade.
        for i in range(6):
            x=11.089+i*2.78
            v=38.41-.0467*x
            line((x-.11,v-2.313),(x+.11,v+2.291),.044,.086,0xdfd7bd)
        line((10.98,35.58),(24.872,34.928),.044,.134)
        line((11.192,40.196),(25.1,39.547),.044,.117)
        # OSM node 11423391903 marks the first bay as accessible.
        if not self.low:
            with self.local(39.55,5.67,0,pi/2):
                # Project the paint onto the camber instead of leaving a
                # horizontal board over the sloping parking bay.
                self.panel3([(x,y,self.terrain(x,y)+.0065) for x,y in rectangle(-.751,.751,-.746,.746)],
                            'matte',0x375681)
                self.fauteuil(0,0,.011,.981)
            with self.local(41.123,5.673,0,pi/2):
                self.fauteuil(0,0,.009,.46)
        self.section('04 · Place de l’Europe','Vélos et signalétique')
        x,y=35.544,6.859
        k=self.terrain(x,y)
        self.obstacle(x-.059,x+.059,y-.061,y+.061,k-.107,k+2.544,'Stationnement réservé')
        with self.local(x,y,k,pi*.5):
            self.block(0,0,1.31,.062,.053,2.749,'iron',0x85877f)
            self.block(0,0,2.448,.532,.11,.524,'iron',0x6a6d66,ch=.032,axis=1)
            self.slab(0,-.061,2.448,.498,.487,0xe5e2dd)
            self.slab(0,-.066,2.448,.458,.444,0x304f76)
            self.lettering('P',0,-.072,2.448,.216,.329,0xf1efdc)
            self.block(0,-.054,2.013,.456,.042,.331,'paint',0x325485,ch=.021,axis=1)
            if not self.low:
                self.fauteuil(0,-.084,2.013,.245,True)
        # One parked town bike against the second of the four bicycle hoops.
        self.obstacle(-21.61,-19.719,-3.574,-3.157,.053,1.333,'Vélo stationné')
        self.velo()

    def velo(self):
        # A step-through vélo de ville. Spokes and stays are narrow two-sided
        # strips rather than individually tessellated tubes.
        with self.local(-20.669,-3.321):
            z=self.terrain(0,0)+.036
            paint=0x516e72
            dark=0x292b29
            metal=0x89887c
            def bar(a,b,width,c=metal,m='iron'):
                self.beam(a,b,width,m,c,caps=False)
            def wheel(x):
                k=z+.339
                n=14 if self.low else 32
                outer=[(x+.329*cos(t),0,k+.329*sin(t)) for t in span(0,tau,n)]
                for a,b in zip(outer,outer[1:]):
                    bar(a,b,.054,dark,'matte')
                if self.low:
                    return
                for s in (-1,1):
                    edge=[(x+.297*cos(t),s*.013,k+.297*sin(t)) for t in span(0,tau,n)]
                    for a,b in zip(edge,edge[1:]):
                        bar(a,b,.014,metal)
                    for t in span(0,tau,12,False):
                        q=t+s*.081
                        self.quad((x-.004,s*.019,k),(x+.004,s*.019,k+.006),
                                  (x+.298*cos(q),s*.013,k+.298*sin(q)),
                                  (x+.298*cos(q+.021),s*.013,k+.298*sin(q+.021)),'iron',metal)
                self.beam((x,-.087,k),(x,.087,k),.067,'iron',metal,sides=8)
                for a,b in zip(outer[:15],outer[1:16]):
                    bar((x+1.106*(a[0]-x),0,k+1.106*(a[2]-k)),
                        (x+1.106*(b[0]-x),0,k+1.106*(b[2]-k)),.051,paint,'paint')
            for x in (-.556,.556):
                wheel(x)
            for s in (-1,1):
                bar((-.556,.056*s,z+.348),(-.222,.026*s,z+.743),.024,paint,'paint')
                bar((-.556,.056*s,z+.348),(-.081,.027*s,z+.322),.027,paint,'paint')
                bar((.556,.056*s,z+.348),(.431,.015*s,z+.749),.032,paint,'paint')
                bar((-.667,.061*s,z+.76),(-.536,.062*s,z+.332),.022)
                bar((-.769,.08*s,z+.74),(-.256,.08*s,z+.74),.026)
            bar((-.083,0,z+.31),(-.235,0,z+.835),.057,paint,'paint')
            bar((-.223,0,z+.834),(-.264,0,z+.966),.037)
            bar((-.11,0,z+.34),(.443,0,z+.753),.061,paint,'paint')
            bar((-.167,0,z+.568),(.395,0,z+.826),.036,paint,'paint')
            bar((.455,0,z+.683),(.383,0,z+.954),.062,paint,'paint')
            bar((.386,0,z+.938),(.338,0,z+1.129),.036)
            bar((.338,-.217,z+1.125),(.338,.217,z+1.125),.023)
            for s in (-1,1):
                bar((.339,s*.208,z+1.125),(.196,s*.246,z+1.145),.047,dark,'matte')
            self.block(-.23,0,z+.988,.263,.173,.077,'matte',0x56372b,ch=.064)
            self.block(-.549,0,z+.752,.522,.176,.024,'iron',0x454947)
            if self.low:
                return
            self.beam((-.097,-.076,z+.324),(-.097,-.104,z+.324),.188,'iron',metal,sides=12)
            bar((-.097,-.086,z+.35),(-.56,-.086,z+.382),.081,paint,'paint')
            for s in (-1,1):
                bar((-.097,s*.113,z+.324),(-.097+s*.136,.118*s,z+.403),.024)
                self.block(-.097+s*.136,.155*s,z+.403,.081,.106,.026,'matte',dark)
            # Wicker shopping basket with an open rim and steel supports.
            self.block(.669,0,z+.834,.245,.313,.033,'oak',.73)
            for i in range(5):
                h=z+.859+i*.046
                u=.119+i*.014
                v=u+.045
                for sign in (-1,1):
                    self.block(.669+u*sign,0,h,.02,v*2,.031,'oak',.813)
                    self.block(.669,v*sign,h,u*2,.02,.031,'oak',.88)
            for s in (-1,1):
                for a in (-1,1):
                    bar((.669+.118*a,s*.164,z+.84),(.669+.175*a,s*.221,z+1.061),.018,0x765741,'matte')
                bar((.556,s*.067,z+.335),(.708,s*.154,z+.84),.014)
            self.block(-.786,0,z+.736,.026,.067,.042,'paint',0xb22d2a)
            self.beam((.722,0,z+.758),(.81,0,z+.758),.083,'iron',0xadad9f,sides=8)
            self.beam((.81,0,z+.758),(.818,0,z+.758),.068,'glass',0xebddc3,sides=8)


    def fauteuil(self,x,y,z,size,upright=False):
        def p(a,b):
            if upright:
                return (x+size*a,y,z+size*b)
            u,v=x+size*a,y+size*b
            return (u,v,self.terrain(u,v)+z)
        def band(line,w):
            verts=[]
            for m,(x0,y0) in enumerate(line):
                u,v=line[max(0,m-1)]
                i,j=line[min(len(line)-1,m+1)]
                k=.5*w/hypot(i-u,j-v)
                dx,dy=(v-j)*k,(i-u)*k
                verts.extend([p(x0+dx,y0+dy),p(x0-dx,y0-dy)])
            self.put(verts,[(k,k+1,k+3,k+2) for k in range(0,len(verts)-2,2)],'matte',IVOIRE)
        a=[(-.166+.379*cos(t),-.163+.374*sin(t)) for t in span(1.944,6.49,15)]
        band(a,.082)
        a=[(-.218,.351),(-.137,-.029),(.257,-.029),(.447,-.35),(.609,-.296)]
        band(a,.103)
        band([(-.182,.184),(.199,.184)],.081)
        self.panel3([p(-.247+.126*cos(t),.518+.125*sin(t)) for t in span(0,tau,13,False)],'matte',IVOIRE)

    def stationnement(self):
        self.section('04 · Place de l’Europe','Îlot pavé, stationnement et arceaux vélos')
        # The painted rectangle surrounds four spaces beside the plane tree.
        def line(a,b,w,tone,stone=False):
            with self.edge(a,b) as length:
                self.surface(*rectangle(0,length,-w/2,w/2),
                             'mineral' if stone else 'matte',tone,.043,dist=.369)
                if self.low or not stone:
                    return
                for d in np.arange(.281,length-.079,.289):
                    self.flat(d-.007,d+.007,-w/2,w/2,self.terrain(d,0)+.047,'matte',0x716d5f)
        island=rectangle(-19.061,-9.458,13.926,24.172)
        for i,p in enumerate(island):
            line(p,island[(i+1)%4],.264,.821,True)
        for y in (16.441,19.041,21.616):
            line((-19.031,y),(-9.48,y),.085,0xd5d3c3)
        line((-14.413,13.93),(-14.413,24.169),.078,0xe0dece)
        self.grille(-12.71,18.47,1.568)
        self.grille(20.8,.84,1.815)
        for i in range(4):
            x=-20.707
            y=-3.021+.939*(i-1.5)
            k=self.terrain(x,y)+.036
            self.obstacle(x-.491,x+.491,y-.036,y+.036,k-.064,k+.805,'Arceau vélo')
            for s in (-1,1):
                self.beam((x+s*.467,y,k-.094),(x+s*.467,y,k+.707),.063,'iron',0x494e4e,sides=8)
                if not self.low:
                    self.lathe(x+s*.467,y,[(k-.03,.091),(k+.051,.091),(k+.062,.058)],'iron',0x676758,10)
                    bend=[(x+s*(.346+.121*cos(t)),y,k+.706+.121*sin(t)) for t in span(0,pi/2,4)]
                    for a,b in zip(bend,bend[1:]):
                        self.beam(a,b,.063,'iron',0x535554,sides=8)
            self.block(x,y,k+(.707 if self.low else .827),.934 if self.low else .711,
                       .063,.063,'iron',0x525857,ch=.018,axis=0)
            self.block(x,y,k+.321,.934,.043,.045,'iron',0x474b48)


def build(low):
    s=Halles('halles',ORIGIN,200,low)
    with s.local(ang=math.radians(-50.05)):
        s.paving()
        s.planters()
        s.stationnement()
        s.abords()
        s.dalles()
    with s.house([327760,327761],132.798,25.104,40.5,-49.74):
        s.zone(rectangle(-A,A,-B,B))
        s.cover(rectangle(-A,A,-B,B),5.727)
        s.piles()
        r=rectangle(-2*P,2*P,-Q,Q)
        for i,a in enumerate(r):
            with s.edge(a,r[(i+1)%4]):
                s.arcade(2 if i%2 else 4,Q if i%2 else P,i%2==0)
        s.structure()
        s.service()
    with s.house([327675],151.547,8.972,40.5,-52.05):
        s.bibliotheque()
    s.finish('Place de l’Europe, halles à arcs surbaissés et bibliothèque. Profils de toiture '
             'relevés dans le LiDAR IGN. Détails et élévations interprétés, frise originale. '
             'État permanent hors marché et travaux, voir docs/halles.md.')


if __name__=='__main__':
    build(False)
    build(True)
