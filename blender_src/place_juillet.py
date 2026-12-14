"""Furniture of the civic square from the Clos de la Fourche to the kiosk."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from place_boyer import Mobilier
from avenue import marronnier
from pierre import *
from juillet_site import J,BASE,TILLEULS

IRON=0x34433e
RUST=0x8e452c
ZINC_BRUN=0x685748
VERT=0x4c5c51
DORE=0xd6ac60

class Place(Mobilier,Pierre):
    def jardin(self,points,edge=True):
        self.surface(*points,'pelouse',(.894,.961,.733),delta=.095,dist=.736)
        if edge:
            for a,b in zip(points,points[1:]+points[:1]):
                n=max(1,round(math.dist(a,b)/.93))
                for i in range(n):
                    p=[lin(a[k],b[k],i/n) for k in range(2)]
                    q=[lin(a[k],b[k],(i+1)/n) for k in range(2)]
                    self.beam((*p,self.terrain(*p)+.049),(*q,self.terrain(*q)+.049),.122,'beton',.845,.179)

    def plots(self,x,y,n=7,c=.839):
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.137,.739),(z+.086,.739),(z+.081,.638),(z+.018,.638)],'mineral',c,n,soft=False)
        self.lathe(x,y,[(z+.023,.636),(z+.047,.636)],'matte',0x635042,12)
        if not self.low:
            for i in range(n):
                b=i*tau/n
                self.beam((x+.715*cos(b),y+.715*sin(b),z+.083),(x+.648*cos(b),y+.648*sin(b),z+.083),
                          .011,'matte',0x676355)

    def reverb(self,x,y,flag=False):
        z=self.terrain(x,y)
        profile=[(-.237,.118),(.11,.119),(.142,.088),(.239,.081),(.267,.069),(.905,.053),
                 (.984,.063),(1.026,.061),(1.064,.05),(3.748,.049),(3.831,.091),(4.031,.066)]
        self.lathe(x,y,[(z+t,r) for t,r in profile],'iron',IRON,7 if self.low else 12)
        self.lantern(x,y,z+4.398,.836,0)
        self.obstacle(x-.078,x+.078,y-.078,y+.078,z-.1,z+4.25,'Réverbère')
        if self.low:return
        if flag:
            for t in (2.103,2.528):self.block(x,y-.05,z+t,.439,.061,.419,'paint',0x194484)
            self.lettering('P',x,y-.091,z+2.54,.211,.326,IVOIRE)
            self.lettering('ZONE',x,y-.093,z+2.149,.312,.072,IVOIRE)
            self.lettering('BLEUE',x,y-.094,z+2.051,.34,.077,IVOIRE)

    def repos(self,x,y,t=0):
        with self.local(x,y,self.terrain(x,y),t):
            self.obstacle(-.957,.957,-.228,.31,-.164,.904,'Banc')
            for i in range(4):self.block(0,.134*i-.203,.451,1.971,.118,.049,'paint',0xdfd7bd,ch=.008,axis=0)
            for i in range(5):self.block(0,.242+i*.016,.662+i*.059,1.968,.039,.049,'paint',0xe8e0cb)
            for k in (-1,1):
                u=.651*k
                for j in (-1,1):
                    self.beam((u,j*.194,-.118),(u,j*.131,.437),.059,'iron',IRON)
                self.beam((u,.316,.937),(u,.179,.374),.046,'iron',IRON)
                self.block(u,0,.393,.063,.527,.065,'iron',IRON)
                if self.low:continue
                for j in (-1,1):
                    self.beam((u,.172*j,.037),(u,0,.326),.041,'iron',IRON,sides=7)

    def monument(self,x,y):
        self.section('02 · Parterres','Monument aux morts et grille')
        z=self.terrain(x,y)
        with self.local(x,y,z):
            self.parterre(0,0,-.071,4.355,4.421,.218,0x575032)
            self.obstacle(-2.154,2.154,-2.185,2.185,-.248,1.69,'Monument aux morts')
            for u in (-2.133,2.133):
                for v in (-2.117,2.117):
                    self.block(u,v,.531,.226,.221,1.08,'mineral',.975,ch=.016)
                    self.block(u,v,1.069,.263,.287,.089,'mineral',1.,ch=.012)
            for i in range(4):
                with self.local(ang=i*pi*.5):
                    for height in (.41,.888):
                        self.block(0,-2.134,height,4.283,.042,.042,'iron',IRON)
                    if self.low:continue
                    for j in range(9):
                        a=(j-4)*.459
                        self.block(a,-2.125,.636,.019,.027,.449,'iron',IRON)
                        self.curve([(a-.186,.613),(a,.859),(a+.186,.613),(a,.436),(a-.186,.613)],-2.153,.019,IRON)
                    for j in range(14):
                        t=(j-6.5)*.274
                        self.foliage(t,-1.827,.134,.577,.391,.17,.191,1.,2 if j%2 else 1)
                        self.foliage(t,-1.917,.141,.432,.354,-1.161,-.138,.893,2)
            for lo,hi,w,mat,c in [(.084,.247,2.128,'damp',.778),(.247,.48,1.756,'damp',.843),
                   (.476,.89,1.44,'damp',.786),(.89,1.029,1.511,'mineral',.81),
                   (1.016,2.671,1.28,'stone',.839),(2.652,2.821,1.318,'mineral',.876)]:
                self.block(0,.241,(lo+hi)/2,w,w,hi-lo,mat,c,ch=.045)
            self.prism([(-.577,2.772),(.577,2.772),(.594,3.224),(.392,3.313),(-.388,3.313),(-.587,3.222)],
                        -.289,.783,'mineral',.924,1)
            for s in (-1,1):
                self.chaine(s*.488,-.466,1.031,.228,1.635,.245,.744)
            self.fleur(0,-.307,3.05,.176,12)
            self.beam((0,-.319,3.051),(0,-.376,3.051),.181,'bronze',0xbf9a56,sides=12)
            if self.low:return
            for i,t in enumerate(['LANGEAIS','À SES','ENFANTS','1914 - 1918','1939 - 1945']):
                self.lettering(t,0,-.408,2.292-.218*i,.572 if i!=1 else .371,.107,0x645c4d)
            self.panel(0,-.517,1.199,.586,.324,0x343834)
            self.slab(0,-.563,1.222,.461,.015,DORE)
            self.block(0,-1.646,.496,.603,.089,.51,'paint',IRON)
            self.slab(0,-1.692,.489,.51,.369,IVOIRE)
            for k in range(6):self.slab(0,-1.695,.611-.046*k,.395,.013,0x57534c)

    def musicien(self,x,y):
        self.section('02 · Parterres','Silhouette en métal et violoncelle')
        with self.local(x,y,self.terrain(x,y)+.118,-.508):
            self.lathe(0,0,[(-.126,.704),(.038,.707),(.069,.643)],'beton',.951,14)
            self.obstacle(-.5,.614,-.543,.422,-.31,1.548,'Sculpture')
            # Corten sheet outline, separated bow, neck, pegs and strings.
            for s in (-1,1):
                self.beam((s*.519,-.139,.083),(s*.47,-.058,.598),.124,'matte',0x6a301f)
                self.beam((s*.47,-.058,.598),(.064,.221,1.092),.157,'matte',0x713619)
                self.block(s*.511,-.205,.097,.154,.231,.068,'matte',0x653123)
            self.prism([(-.271,.732),(.273,.762),(.371,1.603),(-.294,1.56)],.063,.298,'matte',0x84472c,1)
            self.lathe(.139,.19,[(1.52,.083),(1.634,.166),(1.799,.156),(1.897,.102)],'matte',0x733a22,10)
            # Radiused bouts and concave C cuts.
            edge=[(.029,-.613),(.212,-.54),(.33,-.385),(.31,-.208),(.192,-.102),(.161,.031),(.254,.184),
                  (.223,.375),(.147,.468),(.052,.51)]
            def q(a,b,c=-.288):return (.164+a*.925+b*.378,c,1.076+b*.925-a*.378)
            self.prism([(q(i,j)[0],q(i,j)[2]) for i,j in edge+[(-u,v) for u,v in reversed(edge)]],
                       -.321,-.155,'matte',0xac5b32,1)
            self.beam(q(0,-1.069),q(0,-.487),.029,'iron',0x472d21)
            self.beam(q(0,.077),q(0,1.026),.089,'matte',0x542a1a)
            for j in range(4):
                self.beam(q((j-1.5)*.019,-.369,-.358),q((j-1.5)*.012,.994,-.369),.008,'iron',0xbd9775)
                self.beam(q(-.079,.801+j*.059),q(.074,.801+j*.059),.026,'iron',0x5f3b2e,sides=6)
            for s in (-1,1):
                self.beam(q(s*.119,-.017,-.325),q(s*.112,-.233,-.325),.017,'matte',0x4b2c1f)
            self.beam((-.211,.221,1.516),(-.486,-.16,1.453),.092,'iron',RUST)
            self.beam((-.486,-.16,1.453),(-.233,-.442,1.223),.093,'iron',RUST)
            self.beam((.318,.186,1.51),(.552,-.204,1.829),.097,'iron',RUST)
            self.beam((-.312,-.443,1.254),(.896,-.468,.87),.026,'oak',0xc48e71)

    def clos(self):
        self.section('01 · Clos de la Fourche','Verrière et mur de jardin')
        self.zone([(-97.6,1.485),(-89.359,1.642),(-89.653,12.5),(-97.04,11.688)])
        with self.edge((-89.753,2.273),(-89.899,11.659)) as L:
            z=self.terrain(.805,-.039)
            self.block(.118,1.623,z+.233,.377,3.257,1.083,'muret',.875)
            self.obstacle(-.075,.311,.148,3.185,z-.267,z+1.179,'Mur du jardin')
            self.block(.129,1.647,z+.928,.39,3.302,.316,'terra',.861)
            for x0,x1 in ((0.,6.087),(7.412,L)):
                self.wall(x0,x1,.116,z-.327,z+.769,.322,'muret',1.,False)
                self.block((x0+x1)/2,.11,z+.94,x1-x0,.341,.351,'terra',.92)
                self.block((x0+x1)/2,.11,z+1.117,x1-x0,.371,.038,'beton',.811)
                for i in range(round((x1-x0)/1.21)):
                    x=x0+.992+1.167*i
                    self.slab(x,-.049,z+.417,.576,.457,0x443f3c)
                    for j in range(2):
                        for k in range(2):
                            self.slab(x+(j-.5)*.251,-.054,z+.414+(k-.5)*.204,.23,.184,0x608480,'glass')
                if self.low:continue
                for j in range(4):
                    self.block((x0+x1)/2,-.062,z+.847+j*.085,x1-x0,.026,.008,'matte',0xb69b77)
                    for x in np.arange(x0+.137+.121*(j%2),x1,.251):
                        self.block(x,-.066,z+.806+j*.085,.011,.021,.078,'matte',0xb5946e)
            self.gate(6.068,.011,z,1.354,1.992,c=0x5b625b)
            for x in (6.087,7.413):self.block(x,.058,z+1.17,.102,.136,2.376,'iron',0x584c41)
            # Slate-green cast urn on the brick pier facing the square.
            self.block(.351,.276,z+1.199,.656,.625,.135,'mineral',.849,ch=.017)
            self.lathe(.351,.275,[(z+t,r) for t,r in [(1.26,.261),(1.337,.257),(1.379,.123),
                       (1.624,.113),(1.661,.239),(1.717,.315),(1.837,.367),(1.872,.365),(1.894,.226),
                       (2.135,.268),(2.36,.391),(2.409,.472),(2.457,.473),(2.455,.421),(2.229,.271)]],
                       'paint',0x829581,20)
            # Narrow glazed roof. Bay centres extend to the pedestrian gate.
            for j in range(9):
                x=.726+j*.789
                for a,b in [((.228,2.018),(1.495,2.395)),((1.495,2.395),(2.721,2.007))]:
                    self.beam((x,a[0],z+a[1]),(x,b[0],z+b[1]),.044,'iron',ZINC_BRUN)
                    if j==8:continue
                    p=(x,a[0],z+a[1]);q=(x,b[0],z+b[1])
                    self.quad(p,(x+.789,*p[1:]),(x+.789,*q[1:]),q,'glass',0x869895)
                for w in (.236,2.723):
                    if j==8 or x<6.12:self.beam((x,w,z+1.074),(x,w,z+2.023),.036,'iron',ZINC_BRUN)
            for w,h in ((.236,2.021),(1.494,2.395),(2.717,2.019)):
                self.block(3.88,w,z+h,6.531,.062,.032,'iron',ZINC_BRUN)
            self.block(3.847,2.782,z+1.006,6.594,.136,1.997,'muret',.477)
            self.tree(2.837,5.041,z,10.473,4.675,1)
            self.tree(8.15,5.337,z,11.23,4.22,0)
            for i in range(6):self.shrub(.913+1.651*i,3.879,z,1.449,3.557,.779,1,False,.68)

    def buis(self,x,y,h):
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.142,.133),(z+.182,.109),(z+.686,.079)],'oak',.63,9)
        self.obstacle(x-.217,x+.217,y-.224,y+.225,z-.052,z+.8*h,'Charme')
        self.shrub(x,y,z+.314,.852*h/2.721,h-.184,(.865,.913,.614),1,False,1.485)

    def cardon(self,x,y,h):
        z=self.terrain(x,y)+.095
        rng=self.rng
        for i in range(8 if self.low else 32):
            a=2.403*i
            r=.34+.658*i/32
            dh=h*(1.279-r*.767)
            n=5 if self.low else 11
            pts=[];f=[];sh=[]
            for j in range(n):
                t=j/(n-1)
                u=(t**1.59)*r
                v=dh*t*(1+.472*(1-t))-.337*r*t**4
                w=.01+.128*sin(pi*t)**.674*(.509 if j%2 else 1.164)
                for k in (-1,0,1):
                    pts.append((x+u*cos(a)+k*w*sin(a),y+u*sin(a)-k*w*cos(a),z+v+abs(k)*w*.36))
                    sh.append(mod(0x849b81,(.61+.56*t)*(1.345 if k==0 else .886)*rng.uniform(.884,1.126)))
                if j:
                    i0=j*3
                    for p in (i0,i0+1):f.extend([(p-3,p-2,p+1),(p-3,p+1,p)])
            self.put(pts,f,'matte',sh)

    def mairie(self):
        self.section('03 · Parvis de la mairie','Écharpe de pavés et parterres')
        self.zone(rectangle(-103.21,-75.654,-32.62,-15.217))
        self.jardin([(-86.665,-21.509),(-81.066,-20.879),(-81.061,-15.919),(-88.059,-17.953)])
        self.jardin([(-100.776,-27.539),(-98.6,-28.267),(-89.431,-20.96),(-91.168,-19.066)])
        self.jardin([(-77.406,-20.41),(-76.548,-20.431),(-76.584,-16.248),(-77.854,-16.176)])
        self.buis(-82.316,-20.029,2.587)
        self.buis(-98.584,-26.317,2.478)
        self.cardon(-84.597,-19.598,1.647)
        self.shrub(-83.945,-19.783,self.terrain(-83.945,-19.783)+.068,.706,.929,.941,3)
        self.reverb(-92.167,-21.199)
        for i in range(2):
            u=-90.787+i*10.847
            self.jardin(rectangle(u-2.067,u+1.877,-31.237,-28.859))
            for j in range(4):
                t=u-1.355+j*.779
                self.shrub(t,-30.173,self.terrain(t,-30.173)+.081,.491,.398,.964,1,False,.682)
        for x,y in [(-96.891,-24.648),(-96.113,-24.092),(-95.287,-23.549),(-94.492,-22.906)]:
            self.shrub(x,y,self.terrain(x,y)+.093,.575,.401,(1.115,.317,.289),1,False,.531)
        self.repos(-101.969,-32.035,pi)
        # Municipal notice at the fork to the reception pavilion.
        x,y=-89.683,-27.931
        with self.local(x,y,self.terrain(x,y),2.85):
            self.block(0,.039,.873,.113,.089,1.977,'iron',IRON)
            self.block(0,0,1.364,.647,.036,1.063,'paint',0xe8e5d8,ch=.026,axis=1)
            self.slab(0,-.021,1.622,.584,.469,0xac651a)
            for j,t in enumerate(('MAIRIE','ACCUEIL')):
                self.lettering(t,0,-.025,1.718-j*.164,.526,.126,IVOIRE)
            self.slab(0,-.027,1.178,.481,.072,0x314360)
            for s in (-1,1):self.beam((-.119,-.033,1.178+s*.115),(-.273,-.033,1.178),.048,'paint',0x314360)
            self.obstacle(-.142,.142,-.063,.073,-.16,1.931,'Accueil')

    def arbustes(self):
        for a,b,y in ((-72.898,-58.179,1.836),(-38.782,-19.888,2.185)):
            self.jardin(rectangle(a-.399,b+.395,y-1.534,y+1.472))
            if self.low:continue
            for i in range(72):
                x=self.rng.uniform(a,b)
                v=y+self.rng.uniform(-1.28,1.259)
                self.foliage(x,v,self.terrain(x,v)+.082,.718,.431,i*2.39,.087,.886,1 if i%4 else 2)
            for i in range(4):
                x=self.rng.uniform(a,b)
                v=y+.574*sin(i)
                self.rose(x,v,self.terrain(x,v)+.081,.587,[0xaf2631,0xe29b49,0xe2ce95,0xc65866][i])
        for x in (-30.31,-22.082):
            with self.local(x,2.631,self.terrain(x,2.631)):
                self.block(0,.134,.582,1.62,1.268,1.181,'muret',.912,ch=.138)
                self.block(0,.126,1.148,1.729,1.346,.122,'beton',.97,ch=.029)
                self.panel(0,-.515,.741,.781,.494,0xe0d5bc)
                if not self.low:
                    for j in range(6):self.slab(0,-.542,.864-j*.05,.48-.014*j,.013,0x676056)
                self.obstacle(-.766,.766,-.513,.736,-.211,1.179,'Stèle')
        x,y=-27.336,2.047
        z=self.terrain(x,y)+.062
        for i in range(6):
            a=2.399*i
            u,v=x+.918*cos(a),y+.815*sin(a)
            h=1.473+.49*cos(i*.92)
            self.beam((x,y,z-.098),(u,v,z+h),.115,'oak',.953,sides=7)
            self.shrub(u,v,z+h-.279,.981,1.295,(1.249,1.221,1.469),3,False,.821)
        self.obstacle(x-.216,x+.216,y-.203,y+.203,z-.126,z+1.146,'Olivier')

    def service(self):
        self.section('04 · Promenade','Mobilier de la place')
        for x,y in [(-66.445,4.846),(-54.111,4.778),(-34.735,4.922),(-16.273,5.141)]:
            self.repos(x,y)
            self.corbeille(x+1.319,y+.112)
        for x,y in [(-63.984,-23.683),(-48.324,-23.712),(-34.557,-23.447),(-24.728,-23.27)]:
            self.repos(x,y,pi)
        for x,y in [(-61.747,-1.905),(-39.011,-1.67),(-23.045,-1.262),(-57.736,-23.305),(-34.051,-22.023),(-7.448,3.349)]:
            self.reverb(x,y,-4<y<-.5)
        for u in (-6.198,-3.527,.548,3.36):self.borne(u,-5.284)
        for u in (3.027,6.123):self.borne(u,4.316)
        for x,y in [(-52.813,-18.151),(-69.838,-18.379)]:
            # Bicycle hoops run in the same direction as the bay lines.
            with self.local(x,y,self.terrain(x,y),.458):
                for i in range(4):
                    v=(i-1.5)*.833
                    self.block(0,v,.787,.881,.047,.049,'iron',VERT)
                    for t in (-.422,.422):self.block(t,v,.367,.046,.048,.869,'iron',VERT)
                self.obstacle(-.439,.439,-1.275,1.275,-.164,.824,'Arceaux vélo')
        x,y=-78.149,.472
        with self.local(x,y,self.terrain(x,y),-.631):
            self.block(0,0,.864,.062,.059,1.921,'iron',IRON)
            self.lathe(0,-.088,[(.155,.162),(.352,.18),(.742,.204),(.799,.21),(.912,.151)],'paint',0x284237,12)
            self.slab(0,-.295,.708,.243,.104,0x212723)
            self.block(0,-.013,1.337,.292,.135,.57,'paint',0x253f36)
            self.lettering('SACS',0,-.087,1.429,.216,.062,IVOIRE)
            self.slab(0,-.085,1.194,.164,.03,IVOIRE)
        x,y=-32.636,8.936
        with self.local(x,y,self.terrain(x,y)):
            self.block(0,0,.502,.123,.114,1.21,'iron',IRON)
            self.block(0,0,1.286,.713,.446,.72,'paint',0xe8b719,ch=.072)
            self.obstacle(-.348,.348,-.215,.215,-.251,1.67,'Poste')
            for t in (-.156,.156):
                self.slab(t,-.224,1.423,.267,.059,0x393631)
                self.slab(t,-.226,1.238,.131,.131,0xf6ebdf)
        self.interdit(2.694,5.805,1.389,2.18,'entry',sauf='SAUF SERVICE')
        x,y=2.084,6.288
        with self.local(x,y,self.terrain(x,y)):
            self.block(0,0,.56,.236,.396,1.247,'paint',0xe0e0cb,ch=.019)
            self.block(0,1.916,1.045,.094,3.832,.132,'paint',0xb94226)
            for i in range(6):self.block(0,.388+i*.588,1.045,.104,.333,.137,'paint',IVOIRE)
            self.obstacle(-.096,.096,-.219,3.806,.875,1.181,'Barrière de service')

    def assemble(self):
        self.clos()
        self.zone(rectangle(-81.131,6.113,-9.214,13.07))
        self.zone(rectangle(-71.712,-16.613,-25.695,-14.971))
        self.mairie()
        self.monument(-46.38,3.862)
        self.musicien(-71.657,1.58)
        self.arbustes()
        self.section('04 · Promenade','Trois files de tilleuls taillés')
        for x,v in TILLEULS:
            self.plots(x,-v,14)
            if x<-75:continue
            marronnier(self,x,-v,4.603+.429*sin(x),2.262 if v<14 else 2.162,.937,2.465)
        self.service()

def build(low):
    S=Place('juillet',[232.,BASE,5.],183,low)
    with S.house([327594],J.x,J.z,BASE,-53.28):S.assemble()
    S.finish('Verrière du Clos, jardins, monument, silhouette de musicien et alignements de la place. Relevés IGN et vues de rue. Sculpture, fleurs, mobilier et inscriptions interprétés.')

if __name__=='__main__':
    build(False)
    build(True)
