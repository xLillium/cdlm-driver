"""Place Joseph Martin, from the kiosk to the station bicycle park.

R follows the ticket office. All objects are built in metric local frames
on the same TIN that the car and walker use. Station functions and temporary
displays are represented by invented graphics, not imported imagery.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from place_juillet import Place,IRON
from pierre import *
from landmark_arch import pitched,wall
from martin_site import R,DATUM,ANNEXE,ARBRES,JEUNES

METAL=0x303b3c
TOLE=0x7b837b
GALET=0xf2eee3
COBALT=0x2764a5
BLEU=0x233d5b
CREME=0xd6cdbb
PINS=0x41593d
STATION='02 · Bâtiment voyageurs'
ACCUEIL='01 · Kiosque et pavillon'
PLACES='03 · Dépose et stationnement'

class Parvis(Place):
    def annexe(self):
        self.section(ACCUEIL,'Pavillon ouest et sanitaires')
        with self.local(-68.089,-1.961,0.,pi-.029):
            a=3.568;b=3.409
            self.obstacle(-a,a,-b,b,-1.,6.115,'Pavillon de la gare')
            self.obstacle(-a,a,-6.038,-b,-1.,2.347,'Sanitaires')
            pitched(self,0,0,6.108,7.743,7.458,1.324,3.669,'slate',.683,.082)
            for i in range(4):
                with self.local(ang=i*pi*.5):
                    w,d=(a,b) if i%2==0 else (b,a)
                    cuts=[]
                    if i%2:
                        cuts=[(-.112,.889,.977,1.816)]
                    elif i==0:cuts=[(-.103,3.676,1.455,1.441)]
                    wall(self,-w,w,-d,-1.066,6.061,.252,cuts,'stone',.973)
                    for z,h,th,c in [(5.976,.219,.409,.931),(5.809,.081,.319,.918),(3.277,.112,.321,.925),
                                    (3.191,.046,.263,.842),(-.084,.658,.338,.798)]:
                        self.block(0,.082-d,z,w*2+th-.145,th,h,'mineral',c,ch=.008,axis=0)
                    if i%2:
                        self.arche(-.112,-d,2.214,.977,.491,.252)
                        self.vitrage(-.112,.095-d,.89,.977,1.322,.49,1,1,0x405558,PERLE,.047)
                        self.block(-.112,-d,.865,1.249,.381,.137,'damp',.867,ch=.012)
                        self.arc(-.112,-d-.084,2.214,.492,.492,.174,.113,'mineral',.976,15,True)
                    if i==0:
                        self.vitrage(-.103,.061-d,3.676,1.455,1.441,0,2,1,0x374555,PERLE,.069)
                        self.chaine(-.113,-d-.067,5.062,2.775,.195,.339,.97)
                        for x in (-.11,-1.388,.711):
                            self.chaine(x,-d-.066,3.507,.131,1.673,.164,.96)
                        self.block(-1.029,-d-.02,4.355,.654,.117,1.468,'mineral',.966)
                        self.block(-.108,-d-.072,3.574,2.815,.329,.123,'mineral',.873)
                        self.block(0,-2.324,6.624,1.38,.702,.129,'leaded',.93)
                        self.slab(0,-2.693,6.622,1.206,.092,0x37424b)
                    if self.low:continue
                    self.block(-w+.142,-d-.057,3.157,.081,.096,5.751,'iron',TOLE)
                    for h in (.616,2.58,4.828):self.block(-w+.142,-d-.071,h,.114,.135,.043,'iron',METAL)
            self.lathe(0,0,[(7.328,.149),(7.54,.129),(7.621,.072),(7.71,.105),(7.812,.061),(8.023,.018)],'iron',TOLE,12)
            y=-6.107
            wall(self,-a,a,y,-.883,2.079,.226,[(-1.940,1.17,1.077,.556),(1.302,-.336,1.235,2.369)],'crepi',.925)
            self.vitrage(-1.94,y+.081,1.17,1.077,.556,0.,2,1,0x4c5a5a,PERLE,.045)
            self.block(-1.94,y-.095,1.102,1.282,.214,.112,'damp',.743)
            self.block(1.302,y+.11,.843,1.258,.075,2.388,'paint',0xb7b8ad)
            self.panneau(1.302,y+.033,1.568,.341,.202,BLEU,PERLE,.016)
            self.lettering('WC',1.302,y-.007,1.566,.202,.135,GALET)
            self.block(.79,y,.821,.037,.081,.177,'iron',METAL)
            for s in (-1,1):
                self.prism([(y,-.94),(-b,-.94),(-b,3.005),(y,2.039)],s*3.464-.109,s*3.464+.109,'crepi',.903,0)
                if s<0:
                    self.block(-a-.036,-4.731,.812,.089,1.119,2.211,'paint',0x979b92)
                    self.block(-a-.096,-4.117,.821,.038,.051,.157,'iron',METAL)
                self.beam((s*3.571,y+.113,-.324),(s*3.571,y+.113,2.096),.105,'iron',TOLE,sides=8)
            self.prism([(y-.131,1.963),(-b+.044,2.871),(-b+.044,3.018),(y-.131,2.097)],
                       -3.711,3.711,'slate',.701,0)
            self.block(0,y-.136,2.001,7.536,.142,.114,'iron',0x525652)
            self.prism([(.38,2.014),(1.306,3.088),(2.228,2.014)],y-.174,y+1.267,'crepi',.911,1)
            for x in (.384,2.224):
                self.beam((x,y-.251,2.021),(1.302,y-.251,3.158),.106,'paint',METAL,.15)
                self.quad((x,y-.263,2.054),(x,y+.055,2.123),(1.302,-b+.032,3.19),
                          (1.302,y-.263,3.19),'slate',.708)
            self.beam((1.302,y-.163,2.521),(1.302,y-.259,2.521),.271,'lampes',0xf3dc92,sides=12)
            if not self.low:
                for x in np.arange(.756,1.928,.109):self.slab(x,y+.068,.859,.009,2.299,0x848782)
                self.block(3.192,y-.154,.448,.502,.396,1.521,'muret',.978,ch=.011)

    def acces(self):
        self.section(STATION,'Rampe, mains courantes et potelets')
        # Slot between the side steps and handrail. Rise meets the existing
        # accessible landing of the main model at 44.199 m NGF.
        x0,x1=-15.685,-5.211
        y0,y1=4.748,6.236
        z0,z1=self.terrain(x0,5.51)+.038,.349
        self.prism([(x0,z0-.628),(x1,z0-.628),(x1,z1),(x0,z0)],y0,y1,'damp',.882,1)
        slope=(z1-z0)/(x1-x0)
        self.floor(rectangle(x0,x1,y0,y1),z0-slope*x0,slope,0,'Rampe de la gare')
        self.surface((x0,y0),(x1,y0),(x1,y1),(x0,y1),'beton',.784,.004,lambda u,v:z0+(u-x0)*slope+.006)
        for t in (y0,y1):
            self.beam((x0,t,z0+.96),(x1,t,z1+.96),.052,'iron',0x9ca19e,sides=8)
            self.beam((x0,t,z0+.176),(x1,t,z1+.176),.039,'iron',0x888f89)
            self.obstacle(x0,x1,t-.024,t+.023,z0-.173,z1+.967,'Main courante')
            n=6 if self.low else 72
            for i in range(n+1):
                x=lin(x0,x1,i/n);z=lin(z0,z1,i/n);main=i%12==0 or self.low
                self.block(x,t,z+(.479 if main else .565),.051 if main else .018,.037 if main else .018,
                           .972 if main else .786,'iron',0x848d88)
        for u,v in [(16.761,7.892),(25.283,7.76),(27.994,7.677),(29.351,6.865),(29.488,2.142),(31.359,1.706)]:
            self.borne(u,v,.938)
            self.lathe(u,v,[(self.terrain(u,v)+.888,.053),(self.terrain(u,v)+.933,.053)],'paint',0xe8e5cb,8)
        self.reverb(18.671,6.586)
        self.reverb(47.775,7.583)

    def horloge(self,x,y):
        self.section(STATION,'Totem bleu, enseigne et horloge double face')
        with self.local(x,y,self.terrain(x,y),-pi/2):
            self.obstacle(-.118,.126,-.118,.127,-.222,4.717,'Horloge')
            self.lathe(0,0,[(-.16,.145),(.082,.201),(.138,.142),(.474,.102),(.601,.092),(4.824,.08),
                            (4.883,.107),(4.951,.083)],'paint',0x397abd,14)
            if not self.low:
                p=(.132,0,.032)
                for t in range(1,63):
                    a=t*.355
                    q=(.149*cos(a),.149*sin(a),.042+t*.00763)
                    self.beam(p,q,.042,'iron',0x55544d,sides=6)
                    p=q
            self.block(-.347,0,3.892,.648,.089,.092,'iron',METAL)
            self.block(.916,0,4.393,1.96,.237,.099,'iron',METAL,ch=.024)
            self.block(.924,0,4.328,1.607,.192,.063,'lampes',0xffe6bb)
            self.block(.946,0,3.908,1.749,.129,.589,'paint',BLEU,ch=.021,axis=1)
            self.beam((-.596,-.151,3.928),(-.596,.149,3.928),.849,'iron',0x172b32,sides=32)
            if self.low:return
            for s in (0,1):
                with self.local(ang=pi*s):
                    k=1-2*s
                    self.slab(k*.945,-.066,4.036,1.673,.251,GALET)
                    self.lettering('Rémi',k*.944-.216,-.069,4.038,.546,.156,0x297297)
                    self.slab(k*.943+.524,-.07,4.039,.393,.181,0x9c2047)
                    self.lettering('SNCF',k*.943+.524,-.073,4.039,.328,.099,GALET)
                    self.lettering('LANGEAIS',k*.949,-.073,3.758,1.347,.162,GALET)
                    cx=k*-.596;cz=3.928
                    self.disk(cx,-.154,cz,.391,0x334646)
                    self.disk(cx,-.155,cz,.366,0x17272b)
                    for i in range(60):
                        t=tau*i/60
                        r=.281 if i%5==0 else .326
                        self.beam((cx+cos(t)*r,-.161,cz+sin(t)*r),(cx+cos(t)*.355,-.161,cz+sin(t)*.355),
                                  .022 if i%5==0 else .009,'paint',0xf3eace)
                    for i,(l,a,c) in enumerate(((.211,1.998,GALET),(.311,.536,GALET),(.316,-1.892,0xcf704a))):
                        d=-.17-.016*i
                        self.beam((cx-.056*cos(a),d,cz-.056*sin(a)),(cx+l*cos(a),d,cz+l*sin(a)),
                                  [.042,.022,.012][i],'paint',c)
                    self.disk(cx,-.224,cz,.033,GALET)

    def plan(self,x,y,ang):
        with self.local(x,y,self.terrain(x,y),ang):
            self.obstacle(-.537,.537,-.125,.125,-.171,2.489,'Plan des lignes')
            for k in (-1,1):
                self.block(k*.523,0,1.189,.071,.103,2.639,'paint',COBALT)
            self.block(0,.026,1.388,1.02,.089,2.216,'paint',BLEU)
            self.prism([(-.553,2.46),(.553,2.46),(.337,2.548),(0,2.572),(-.318,2.561)],-.05,.071,'paint',COBALT,1)
            if self.low:return
            self.slab(0,-.021,1.103,.921,1.419,0xebece9)
            self.slab(0,-.024,2.169,.949,.394,GALET)
            self.lettering('Rémi',-.218,-.027,2.17,.302,.109,0x1f6b8f)
            self.slab(.223,-.027,2.173,.291,.146,0xab2854)
            self.lettering('SNCF',.222,-.031,2.173,.216,.075,GALET)
            self.lettering('TOURAINE',0,-.028,1.893,.662,.069,GALET)
            # Original schematic graphics. No fabricated departure times.
            for j,c in enumerate([0x557987,0x697f42,0x9d7159,0xc3894e]):
                path=[(-.354,1.04-.119*j),(-.227+.081*j,1.077-.074*j),(-.013,1.161),
                      (.128,1.138+.086*j),(.379,1.632-.074*j)]
                self.curve(path,-.032-j*.001,.013,c)
            self.disk(-.013,-.04,1.161,.031,0x942838)
            self.lettering('LANGEAIS',.07,-.044,1.081,.162,.026,BLEU)
        with self.local(x-1.511,y-.113,self.terrain(x-1.511,y-.113),pi):
            self.block(0,0,.984,.997,.223,2.062,'iron',TOLE,ch=.058,axis=1)
            self.slab(0,-.116,1.11,.962,1.787,0x1c3455)
            self.slab(0,-.119,1.178,.796,1.382,0xe8e5d6)
            self.slab(0,-.122,1.382,.744,.864,0x6694ac)
            if self.low:return
            self.lettering('TER',0,-.132,1.578,.416,.197,GALET)
            self.lettering('VAL DE LOIRE',0,-.132,1.228,.672,.092,GALET)
            for i in range(5):self.slab(0,-.123,.833-.059*i,.641,.017,BLEU)

    def arret(self):
        self.section(ACCUEIL,'Arrêt Kiosque · poteau et horaires')
        x,y=-51.949,29.476
        with self.local(x,y,self.terrain(x,y),.427):
            self.obstacle(-.244,.244,-.137,.144,-.168,2.29,'Arrêt Kiosque')
            self.block(0,0,.082,.591,.433,.237,'iron',0x475553,ch=.027)
            self.block(0,0,.691,.118,.123,1.209,'paint',COBALT)
            self.block(0,0,1.669,.331,.164,1.128,'paint',COBALT,ch=.021,axis=1)
            if not self.low:
                for s in (0,pi):
                    with self.local(ang=s):
                        self.slab(0,-.084,1.653,.276,1.007,GALET)
                        self.lettering('Kiosque',0,-.087,2.061,.235,.05,BLEU)
                        self.slab(0,-.087,1.997,.222,.026,0x3e94ae)
                        for j in range(13):
                            self.slab(0,-.088,1.908-j*.05,.217 if j%5 else .165,.01,0x586884)
            self.block(0,0,2.249,.383,.201,.041,'iron',TOLE)
        x,y=-51.112,29.236
        self.reverb(x,y)
        self.interdit(x,y,.279,2.667,'stop',False,'SAUF CAR',.336)
        self.corbeille(-55.148,31.716)
        self.reverb(-76.987,11.925)
        self.interdit(-76.987,11.925,3.068,2.584,'stop',False,'SAUF TAXIS',.336)
        for i in range(5):self.borne(-77.481+i*.112,8.846-3.177*i)
        # One continuous clipped hedge follows the northern rim. Each
        # segment of the arch is sampled on the underlying grade.
        path=[(-56.991,34.747),(-53.89,32.316),(-50.087,30.791),(-33.838,28.731),
              (-5.916,24.732),(4.411,23.983),(16.181,21.413)]
        for a,b in zip(path,path[1:]):
            with self.edge(a,b) as length:
                n=math.ceil(length/1.696)
                for i in range(n):
                    t=(i+.5)*length/n
                    z=self.terrain(t,0)
                    self.block(t,0,z+.651,length/n+.129,1.191,1.911,'hedge',.774,ch=.116,axis=0)
                    if self.low:continue
                    for j in range(13):
                        u=t+self.rng.uniform(-.863,.863)
                        self.foliage(u,-.608,z+self.rng.uniform(-.16,1.359),.943,.531,self.rng.uniform(-.47,.456),.183,.914,j%2)
                self.obstacle(0,length,-.531,.536,min(self.terrain(0,0),self.terrain(length,0))-.441,
                              max(self.terrain(0,0),self.terrain(length,0))+1.68,'Haie')

    def velo(self,x,y,z,t,c):
        if self.low:return
        with self.local(x,y,z,t):
            for cx in (-.571,.571):
                for i in range(24):
                    a=i*tau/24;b=(i+1)*tau/24
                    self.beam((cx+.348*cos(a),0,.365+.348*sin(a)),(cx+.348*cos(b),0,.365+.348*sin(b)),.039,'matte',0x232627)
                    if i%2:continue
                    self.beam((cx,0,.365),(cx+.337*cos(a),0,.365+.337*sin(a)),.008,'iron',0xadb3af)
            pts=[(-.571,0,.365),(-.082,0,.31),(-.217,0,.851),(.342,0,.818),(.401,0,.69),(.571,0,.365)]
            for a,b in [(0,1),(0,2),(1,2),(2,3),(3,4),(1,4),(4,5)]:
                self.beam(pts[a],pts[b],.029,'paint',c,sides=6)
            self.beam(pts[2],(-.242,0,.965),.033,'iron',TOLE,sides=6)
            self.block(-.211,0,.974,.251,.129,.054,'matte',0x222020,ch=.012)
            self.beam(pts[3],(.312,0,1.049),.038,'iron',TOLE)
            self.beam((.312,-.281,1.046),(.312,.276,1.046),.032,'iron',METAL,sides=7)
            self.beam((-.082,-.078,.31),(-.082,.088,.31),.167,'iron',0x797b7a,sides=10)
            for s in (-1,1):
                self.beam((-.082,s*.085,.31),(-.082+.113*s,s*.085,.31+.115*s),.029,'iron',TOLE)
                self.block(-.082+.113*s,s*.139,.31+.115*s,.08,.134,.029,'matte',METAL)

    def arceaux(self):
        self.section(PLACES,'Abri à arceaux, quai et cycles')
        # Painted rib sections turned towards the eaves. Long axis fitted
        # on the bright rectangular roof in BD ORTHO.
        with self.local(22.664,2.669,0,pi-.451):
            curve=[(.981,-.213),(.981,.447),(1.188,.964),(1.056,1.326),(.727,1.701),
                   (.124,2.121),(-.582,2.323),(-1.351,2.381)]
            for i in range(10):
                x=(i-4.5)*1.018
                z=self.terrain(x,0.)
                for j,((v,h),(w,l)) in enumerate(zip(curve,curve[1:])):
                    a=(x,v,z+h);b=(x,w,z+l)
                    self.beam(a,b,.058,'iron',METAL,.068)
                    if i<9 and j>1:
                        y=self.terrain(x+1.018,0)
                        c=(x+1.018,w,y+l);d=(x+1.018,v,y+h)
                        self.quad(a,b,c,d,'iron',0x697b7d)
                        self.quad(d,c,b,a,'iron',0x505e60)
                if i in (0,9):
                    self.block(x,-1.318,z+1.144,.063,.078,2.526,'iron',IRON)
                    for j in range(11):
                        self.block(x,-.211,z+.334+j*.129,.038,2.215,.024,'iron',IRON)
                for v in (.372,.577):
                    self.block(x,v,z+.326,.031,.029,.663,'iron',IRON)
                self.block(x,.454,z+.653,.04,.241,.041,'iron',METAL)
            for v,h in ((.979,.43),(.888,.625),(-1.341,2.367)):
                self.beam((-4.622,v,self.terrain(-4.622,0)+h),(4.622,v,self.terrain(4.622,0)+h),.071,'iron',METAL,.074)
            self.obstacle(-4.615,4.61,.874,1.184,-1.061,2.412,'Abri à vélos')
            for s in (-1,1):self.obstacle(s*4.573-.051,s*4.573+.051,-1.302,1.118,-.842,2.016,'Râtelier')
            for i,c in [(-2,0x426674),(1,0x42423d),(2,0xa23e2c)]:
                self.velo(i+.482,-.291,self.terrain(i+.482,-.291)+.019,pi*.49,c)
                self.obstacle(i+.269,i+.673,-1.058,.475,-.427,1.137,'Vélo')

    def consigne(self):
        self.section(PLACES,'Consigne à vélos bardée de bois')
        with self.local(41.378,5.232,self.terrain(41.378,5.232),pi):
            a=3.833;d=1.425
            self.obstacle(-a,a,-d,d,-.358,2.834,'Consigne vélo')
            self.block(0,0,1.225,a*2,d*2,3.019,'iron',0x3e473c)
            self.block(0,0,2.778,2*a+.13,2*d+.097,.165,'iron',METAL,ch=.022)
            for i in range(4):
                with self.local(ang=i*pi*.5):
                    w,p=(a,d) if i%2==0 else (d,a)
                    for s in (-w+.031,w-.031):self.block(s,-p,1.355,.085,.134,2.818,'iron',METAL)
                    for u,v in ([(-w+.056,-1.267),(1.257,w-.057)] if i==0 else [(-w+.093,w-.068)]):
                        if self.low:
                            self.block((u+v)/2,-p,1.354,v-u,.066,2.71,'oak',1.112)
                            continue
                        n=max(1,int((v-u)/.103))
                        for j in range(n):
                            self.block(lin(u,v,(j+.5)/n),-p-.024,1.35,.075,.075,2.714,'oak',self.rng.uniform(.868,1.474),ch=.004)
            self.panel(0,-d-.014,1.035,2.518,2.198,0x393e34)
            self.block(0,-d-.061,2.437,2.592,.059,.608,'paint',0x3b443b)
            self.lettering('Abri vélos',.015,-d-.094,2.502,1.999,.288,IVOIRE)
            self.lettering('Rémi',.746,-d-.099,2.235,.487,.117,IVOIRE)
            self.block(-.786,-d-.062,1.56,.371,.181,.537,'paint',0x645f53)
            self.slab(-.787,-d-.16,1.563,.292,.407,GALET)
            if self.low:return
            for u in (-.222,.331):
                self.curve([(u+.161*cos(t),1.239+.161*sin(t)) for t in span(0,tau,22)],-d-.089,.025,GALET)
            self.curve([(-.222,1.229),(-.029,1.239),(-.096,1.483),(.178,1.504),(.33,1.228)],-d-.093,.027,GALET)
            self.curve([(-.226,1.237),(-.097,1.481),(-.025,1.235),(.199,1.462)],-d-.097,.024,GALET)
            self.curve([(-.488,1.127),(-.488,1.673),(.056,1.952),(.597,1.673),(.597,1.127)],-d-.096,.037,GALET)
            for z in (.329,1.005,1.793):self.block(1.122,-d-.076,z,.067,.051,.157,'iron',TOLE)
        x,y=47.316,7.357
        with self.local(x,y,self.terrain(x,y)):
            self.lathe(0,0,[(-.162,.104),(.631,.088),(.757,.131),(.816,.093)],'paint',0xac342b,10)

    def pizza(self):
        self.section(PLACES,'La Fringale · distributeur et desserte')
        x,y=15.302,16.934
        with self.local(x,y,self.terrain(x,y),-.356):
            self.obstacle(-.965,.977,-.478,.476,-.183,2.274,'Distributeur')
            self.block(0,0,1.146,1.968,.998,2.352,'iron',0x2a3030,ch=.032)
            self.block(0,0,2.274,2.307,1.225,.087,'iron',0x1e2021)
            self.lettering('La Fringale',-.212,-.505,2.008,1.176,.192,GALET)
            self.lettering('24H / 24',.631,-.505,2.037,.361,.099,GALET)
            self.lettering('7J / 7',.631,-.505,1.904,.289,.085,GALET)
            self.block(-.258,-.501,1.328,.574,.071,.887,'iron',0x4c4946)
            self.slab(-.258,-.541,1.424,.485,.391,0x7d8f72,'glass')
            self.slab(-.258,-.548,1.106,.371,.128,0x222925)
            self.block(.343,-.52,1.293,.162,.076,.251,'iron',TOLE)
            self.slab(.68,-.505,1.536,.271,.267,GALET)
            with self.local(-.996,0,1.924,-pi*.5):self.lettering('PIZZAS',0,0,0,.871,.199,GALET)

    def exposition(self,x,y,i):
        z=self.terrain(x,y)
        with self.local(x,y,z):
            self.block(0,0,.033,2.035,1.56,.171,'matte',0x624f36)
            for s in (-1,1):
                self.block(s*1.022,0,.048,.057,1.609,.23,'beton',.974)
                self.block(0,s*.781,.048,2.017,.063,.217,'beton',.985)
            self.jeune(0,0,.047,3.988+.557*math.sin(i),1.191)
            if self.low:return
            for j in range(8):
                t=tau*j/8
                self.shrub(.748*cos(t),.517*sin(t),.106,.371,.523,(1.081,1.018,.81),3,j%2==1,.492)
            for t in (0,-pi*.5):
                with self.local(ang=t):
                    # Tiny original silhouettes for the open-air photo display.
                    self.block(0,-.418,1.094,.592,.023,.842,'paint',0xeee7d9)
                    for k in (-1,1):
                        z=1.168+.168*k
                        self.slab(0,-.436,z,.493,.286,0x829caf if k==1 else 0xaaa18e)
                        self.slab(0,-.441,z-.105,.492,.074,0x627360)
                        for j in range(5):
                            u=(j-2.297)*.083
                            h=.063+.095*(.5+.5*sin(j+i))
                            self.slab(u,-.447,z-.085+h*.5,.087,h,0xcac1ab)
                            self.panel3([(u-.045,-.45,z-.085+h),(u+.045,-.45,z-.085+h),
                                         (u,-.45,z-.033+h)],'paint',0x4c534a)
                    for k in range(3):self.slab(-.036,-.441,.807-.037*k,.422-.086*k,.012,0x454239)

    def jeune(self,x,y,z,h,r):
        self.lathe(x,y,[(z-.264,.073),(z+.228,.066),(z+2.406,.047),(z+h*.862,.034)],'oak',.779,8)
        self.obstacle(x-.378,x+.372,y-.385,y+.37,z-.235,z+1.785,'Tuteur')
        for s in (-1,1):
            self.block(x+s*.382,y-.374,z+.824,.068,.071,1.795,'oak',1.112)
            self.block(x+s*.382,y+.374,z+.824,.068,.071,1.795,'oak',1.169)
            self.block(x,y+.373*s,z+1.621,.868,.067,.095,'oak',1.367)
            self.block(x+s*.376,y,z+1.617,.072,.756,.097,'oak',1.323)
        self.shrub(x,y,z+2.147,r,h-1.947,(1.142,1.237,.871),2,False,.837)
        if self.low:return
        for i in range(6):
            a=2.394*i
            u=x+.622*r*cos(a);v=y+.616*r*sin(a)
            self.beam((x,y,z+1.812+i*.109),(u,v,z+2.453+i*.141),.036,'oak',.91)
            self.shrub(u,v,z+2.148+i*.132,r*.584,.973,(1.061,1.215,.805),0,False,.569)

    def cedre(self,x,y,h):
        # Distinctive drooping tiered crown above the bus stop.
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.384,.298),(z+1.881,.208),(z+6.164,.102),(z+h,.026)],'oak',.637,11)
        self.obstacle(x-.192,x+.198,y-.195,y+.19,z-.7,z+h,'Cèdre')
        rng=self.rng
        n=27 if self.low else 68
        for i in range(n):
            t=i/n
            a=i*2.39996+rng.uniform(-.234,.261)
            base=z+2.822+t*(h-2.971)
            r=(.225+3.777*(1-t**1.8))*rng.uniform(.769,1.11)
            col=(.811,.851,.932)
            def p(u,v,d=0):return (x+r*u*cos(a)-v*sin(a),y+r*u*sin(a)+v*cos(a),base+.171*u-.583*u**3+d)
            self.beam(p(0,0),p(.848,0),.078,'oak',.726)
            self.put([p(.03,.017),p(.621,-.808,-.131),p(1,0),p(.677,.816,-.372),p(.611,-.041,.175)],
                     [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],'hedge',mod(col,.648+.413*t))
            if self.low:continue
            for j in range(12):
                u=.219+.729*(j%6)/5
                dx=(-1 if j<6 else 1)*rng.uniform(.25,.687)*(1.3-.59*t)
                pos=p(u,dx,-rng.uniform(.242,.721))
                self.foliage(*pos,.934,.878,a+rng.uniform(-.363,.566),dx*.492,mod(col,rng.uniform(.485,.979)),1)

    def square(self):
        self.section(ACCUEIL,'Jardinet, photographies et haies')
        self.zone([(-93.913,32.617),(-80.263,33.841),(-59.72,39.677),(-29.867,30.023),
                   (13.112,26.398),(29.726,22.949),(54.472,22.679),(54.572,1.314),
                   (33.093,-1.154),(27.413,-4.536),(-84.133,-6.387),(-94.924,22.512)])
        self.zone(rectangle(54.582,147.963,2.844,36.98))
        self.jardin([(-64.074,-4.593),(-33.421,-4.601),(-33.867,5.511),(-64.072,5.102)],False)
        self.grille([(-82.75,-5.542),(-72.026,-5.494)],1.446,METAL,.06,2.044)
        self.grille([(-64.076,-4.611),(-32.882,-4.591)],1.446,METAL,.063,2.047)
        self.tree(-36.27,3.962,self.terrain(-36.27,3.962),11.886,5.82,1)
        self.cedre(-54.714,34.583,11.316)
        self.cedre(-51.127,34.446,9.669)
        self.tree(5.714,30.557,self.terrain(5.714,30.557),13.402,6.179,0)
        self.tree(16.198,22.066,self.terrain(16.198,22.066),10.75,5.503,0)
        self.tree(20.507,19.915,self.terrain(20.507,19.915),8.801,4.366,0)
        self.shrub(10.24,21.918,self.terrain(10.24,21.918),3.264,5.596,(1.004,.394,.687),3)
        for i,(x,v) in enumerate(ARBRES):self.exposition(x,-v,i)
        for i,(x,v) in enumerate(JEUNES):
            self.jeune(x,-v,self.terrain(x,-v),3.477+.159*i,.883)
        for x,y in [(-59.594,10.387),(-50.221,10.836)]:
            with self.local(x,y,self.terrain(x,y),pi):
                self.obstacle(-.917,.917,-.234,.267,-.217,.841,'Banc')
                for t in (-.697,.697):
                    for k in (-1,1):
                        self.beam((t,k*.229,-.187),(t,k*.173,.472),.063,'iron',METAL)
                    self.beam((t,.174,.391),(t,.294,.851),.043,'iron',METAL)
                    self.block(t,0,.406,.058,.489,.071,'iron',IRON)
                for j in range(6 if self.low else 27):
                    u=-.876+1.752*j/(5 if self.low else 26)
                    self.block(u,0,.461,.187 if self.low else .049,.471,.027,'iron',IRON)
                    self.beam((u,.185,.468),(u,.315,.862),.193 if self.low else .048,'iron',IRON,.031)
        self.reverb(-50.677,12.077)
        self.corbeille(-63.56,4.396)
        self.grille([(28.344,-2.628),(35.639,1.387),(54.49,1.414),(103.142,1.548)],1.368,0x45535b,.105,2.411)
        self.grille([(21.477,21.329),(59.773,21.308)],1.324,0x545e48,.152,2.568)
        for x,y in [(60.578,5.719),(85.667,5.928),(131.795,19.771)]:
            self.reverb(x,y)
        for i,(x,y) in enumerate([(62.607,24.241),(67.672,24.892),(67.686,32.888),(135.125,33.747)]):
            self.tree(x,y,self.terrain(x,y),8.842,3.394,0)

    def build(self):
        self.annexe()
        self.acces()
        self.horloge(-.715,12.173)
        self.plan(14.057,5.709,pi-.199)
        self.arret()
        self.arceaux()
        self.consigne()
        self.pizza()
        self.square()

def build(low):
    S=Parvis('parvis',[356,DATUM,57],225,low)
    with S.house([ANNEXE],R.x,R.z,DATUM,math.degrees(R.angle)):S.build()
    S.finish('Parvis, sanitaires et mobilier côté ville. Implantations et profils d’après IGN. Horloge fixe, petits équipements, teintes et affiches reconstitués. Occupation du parking illustrative.')

if __name__=='__main__':
    build(False)
    build(True)
