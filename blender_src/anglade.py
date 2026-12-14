"""Espace Jean-Hugues Anglade, place Léon Boyer.

Frame (189.5 E, 263.55 N, 45.0 NGF). Positive X runs along the cinema
towards rue Rabelais. Depth and height breaks were measured independently
from IGN LiDAR HD. The clock, carving and joinery are street-view studies.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from pierre import *

RESAUT=-11.119
FACADE=-10.706
AILE=-9.616
SOCLE=1.258
PALE=0xefece7
BRUN=0x453531

class Theatre(Pierre):
    def baie(self,x,y,z,w,h,haut=False,petit=False):
        self.vitrage(x,y+.189,z,w,h,cols=1 if petit else 2,rows=1,c=0x566268 if not haut else 0x7d8c97,t=.061)
        self.block(x,y+.144,z+h*.719,w,.055,.084,'paint',PALE)
        if not self.low:
            for s in (-1,1):
                self.chaine(x+s*(w/2+.065),y-.053,z-.04,.121,h+.085,.111,.99)
            self.slab(x,y+.094,z+.011,w,.044,0x443b34)
        self.course(x,y,z-.178,w+.194,[(.111,.048,.692),(.192,.082,.891),(.198,.048,.602)])
        if petit and haut:
            self.chaine(x,y-.05,z+h,w+.208,.098,.113,.91)
            return
        high=z+h
        self.course(x,y,high,w+.245,[(.095,.176,.97),(.131,.048,.809),(.22,.065,1.),(.254,.039,.84)])
        if self.low:return
        for sign in (-1,1):
            t=x+sign*(w/2+.097)
            self.prism([(y-.04,high-.37),(y-.097,high-.34),(y-.204,high+.169),(y+.02,high+.169)],
                       t-.071,t+.071,'mineral',.896,0)
            self.fleur(t,y-.193,high+.043,.098,7)
            self.block(t,y-.086,z-.227,.157,.18,.146,'mineral',.883,ch=.013)
        if haut:
            a=high+.328
            self.prism([(x-1.08,a),(x+1.08,a),(x,a+.52)],y-.195,y+.038,'stone',.868,1)
            for s in (-1,1):
                self.beam((x+s*1.083,y-.142,a+.017),(x,y-.142,a+.552),.117,'mineral',.94,.274,ref=(0,1,0))
                self.beam((x+s*.913,y-.204,a+.076),(x,y-.204,a+.5),.041,'mineral',.728,.065)
            self.fleur(x,y-.207,a+.241,.283,9,.942)
            self.chaine(x,y-.201,a-.069,.187,.246,.115,.896)
        else:
            self.prism([(x-.081,high-.123),(x+.081,high-.123),(x+.126,high+.207),(x-.126,high+.207)],
                       y-.226,y+.034,'mineral',.945,1)

    def pied(self,a,b,y):
        self.block((a+b)/2,y+.151,(SOCLE-1.31)/2,b-a,.344,SOCLE+1.31,'damp',.996)
        self.chaine((a+b)/2,y-.069,SOCLE-.185,b-a,.158,.23,.799)
        self.bossage(a,b,y-.022,-.81,1.08,pas=.454,lit=.009,ton=.495,large=1.153)

    def facade(self):
        for s in (-1,1):
            x=s*4.391
            a,b=sorted([s*2.186,s*6.615])
            self.section('01 · Face à la place','Avant-corps '+('est' if s>0 else 'ouest'))
            cuts=[(x,1.653,1.312,3.126),(x,7.502,1.213,2.847)]
            self.envelope(a,b,FACADE,SOCLE,12.129,cuts,'stone',1.,.51)
            self.bossage(a,b,FACADE,SOCLE,11.704,[(*v,0) for v in cuts],.379,.012,.807,0)
            self.pied(a,b,FACADE)
            for j,(xx,z,w,h) in enumerate(cuts):
                self.baie(xx,FACADE,z,w,h,j==1)
            self.course((a+b)/2,FACADE,5.984,b-a,[(.094,.083,.792),(.177,.083,1.),(.138,.065,.824),(.185,.074,.931)])
            self.fleur(x,FACADE-.179,6.019,.184,9)
            self.corniche((a+b)/2,FACADE,11.659,b-a)
            self.chaine(s*6.507,FACADE-.078,1.358,.18,10.48,.126,.936)
            a,b=sorted([s*6.611,s*9.992])
            x=s*8.331
            self.pied(a,b,AILE)
            cuts=[(x,3.726,.727,1.559),(x,6.357,.728,1.591)]
            self.envelope(a,b,AILE,SOCLE,8.495,cuts,'stone',.98,.51)
            self.bossage(a,b,AILE,SOCLE,8.313,[(*c,0) for c in cuts],.379,.009,.831,0)
            for j,(xx,z,w,h) in enumerate(cuts):
                self.baie(xx,AILE,z,w,h,j==1,True)
            self.course((a+b)/2,AILE,8.237,b-a,[(.134,.124,.839),(.194,.098,.972),(.259,.107,.817)])
            self.block(s*9.87,AILE-.013,4.873,.253,.124,7.12,'mineral',.93)
            self.block(s*6.498,-8.439,5.74,.244,4.511,12.02,'stone',.967)
            self.block(s*9.566,-8.133,3.743,.206,2.945,9.376,'stone',.949)
            self.block(s*7.972,-7.883,3.729,3.293,2.365,9.372,'stone',.906)
            self.block(s*4.31,-8.14,5.258,4.31,4.133,13.07,'stone',.937)
            with self.local(s*6.618,-8.678,ang=s*pi/2):
                self.corniche(0,0,11.659,4.084,dentils=False)
            self.affiche(s*8.33,AILE-.095,2.292,1.59,2.123,0 if s<0 else 1)

    def porche(self):
        self.section('01 · Face à la place','Portail et huisseries')
        y=RESAUT
        bays=[(0,.692,2.827,3.109,1.308),(0,6.311,2.943,3.841,1.014)]
        self.envelope(-2.187,2.187,y,-1.15,12.126,[(x,z,w,h+r) for x,z,w,h,r in bays],'stone',.977,.716)
        self.block(0,-8.511,5.549,4.384,4.07,12.317,'stone',.891)
        for j,(x,z,w,h,r) in enumerate(bays):
            spring=z+h
            self.arche(x,y,spring,w,r,.711)
            self.arc(0,y-.074,spring,w/2,r,.229,.143,'mineral',.96,21,True)
            for s in (-1,1):
                self.chaine(s*(w/2+.121),y-.076,z,.246,h,.182,.962)
                self.pilastre(s*1.955,y-.048,z,5.576 if not j else 5.521,.321)
                self.course(s*(w*.5+.109),y-.11,spring-.22,.211,[(.069,.069,.86),(.126,.112,.941),(.149,.067,.871)])
                self.fleur(s*(w/2+.119),y-.192,spring-.327,.164,8)
            if not self.low:
                self.arc(0,y-.103,spring,w/2+.039,r+.039,.043,.076,'mineral',.86)
                self.arc(0,y-.102,spring,w/2+.182,r+.182,.06,.062,'mineral',.951)
                self.arc(0,y-.084,spring,w/2+.271,r+.271,.036,.091,'mineral',.846)
                self.fleur(0,y-.152,spring+r+.159,.317,10)
            if j:
                self.vitrage(0,y+.298,z,w,h,r,3,3,c=0x404c59,t=.103)
            else:
                self.vitrage(0,y+.308,z,w,h,r,2,1,c=0x283038,t=.109)
                for s in (-1,1):
                    a=s*.674
                    self.chaine(s*1.826,y-.18,-.116,.722,1.006,.399,.724)
                    if self.low:continue
                    self.frame(a,y+.219,z+.052,1.323,2.897,.099,.085,PALE)
                    self.block(a,y+.194,1.264,1.268,.064,1.075,'paint',PALE)
                    self.frame(a,y+.152,.887,.964,.79,.048,.041,0xe7e4dc)
                    for i in (-1,1):
                        self.block(a+i*.211,y+.188,2.701,.081,.084,1.847,'paint',PALE)
                    self.block(s*.117,y+.139,1.671,.054,.072,.297,'iron',0x545450)
                    self.block(s*.168,y+.088,1.724,.178,.057,.044,'bronze',BRONZE)
                self.block(0,y-.099,3.925,3.555,.28,.421,'paint',0x392c2b,ch=.026,axis=1)
                self.block(0,y-.107,4.151,3.602,.331,.036,'iron',0x8c7c75)
                self.lettering('Espace Jean-Hugues Anglade',0,y-.247,3.919,3.345,.221,0xfffcf4)
                self.block(1.516,y-.127,1.767,.129,.072,.241,'iron',0x455b53,ch=.012)
                self.slab(1.516,y-.167,1.801,.083,.056,0x89b259)
        self.section('01 · Face à la place','Corbeaux et balustrade ajourée')
        self.course(0,y,5.839,4.27,[(.361,.138,.778),(.719,.115,.864),(1.083,.179,.938),(.961,.069,.699)])
        self.block(0,y-.681,6.297,4.652,1.163,.226,'mineral',.847,ch=.024)
        self.block(0,y-1.143,7.344,4.73,.344,.109,'damp',.877,ch=.022,axis=0)
        self.block(0,y-1.124,6.524,4.623,.291,.219,'stone',.953)
        openings=[(s*(.486+i*.386),6.607,.203,.584,.112) for s in (-1,1) for i in range(4)]
        self.envelope(-2.277,2.277,y-1.245,6.559,7.314,[(x,z,w,h+r) for x,z,w,h,r in openings],'mineral',.944,.267)
        for x,z,w,h,r in openings:
            self.arche(x,y-1.245,z+h,w,r,.258,steps=8)
        for s in (-1,1):
            self.chaine(s*2.141,y-1.168,6.347,.256,.954,1.289,.92)
            self.block(s*2.113,y-.551,7.342,.34,1.129,.119,'damp',.827)
            if self.low:continue
            for i in (.895,1.818):
                self.prism([(y,5.351),(y-.25,5.351),(y-.344,5.647),(y-.724,5.81),
                            (y-1.025,5.929),(y-1.025,6.144),(y,6.144)],s*i-.114,s*i+.114,'mineral',.777,0)
                self.fleur(s*i,y-1.031,5.993,.142,7)
            for j in range(8):
                a=j*.152+.171
                self.fleur(s*a,y-.22,5.473+.188*sin(a*1.95),.187-.008*j,6,.844)
        self.blason(0,y-1.293,6.959,.634)

    def blason(self,x,y,z,size):
        g=size
        if self.low:return
        self.prism([(x+a*g,z+b*g) for a,b in ((-.36,.434),(.36,.434),(.319,-.234),(0,-.469),(-.319,-.234))],
                   y-.053,y+.073,'mineral',.741,1)
        for u,v in [(-.164,.173),(.164,.173),(0,-.128)]:
            self.fleur(x+u*g,y-.064,z+v*g,g*.155,6,1.)
        for s in (-1,1):
            for i in range(3):
                self.fleur(x+g*s*(.429-i*.042),y-.01,z+(.292-i*.243)*g,g*.136,5,.861)

    def horloge(self):
        self.section('02 · Horloge','Pavillon, fronton et amortissement')
        y=-11.142
        self.block(0,-8.735,13.203,4.274,4.813,3.682,'stone',.982)
        self.corniche(0,y,11.688,4.311)
        for s in (-1,1):
            self.chaine(s*1.895,y-.103,12.242,.381,2.658,.129,.978)
            self.course(s*1.895,y-.083,14.689,.382,[(.077,.094,.779),(.173,.147,.93),(.185,.071,.844)])
        self.course(0,y,14.744,4.223,[(.074,.136,.891),(.178,.11,.867),(.226,.096,1.)])
        self.prism([(-2.234,15.051),(2.234,15.051),(0,16.889)],y-.12,y+.318,'stone',.913,1)
        for s in (-1,1):
            for d,off,sz,mat,k in [(.15,0,.197,'mineral',1.),(.218,.11,.072,'iron',0x515352),(.17,-.193,.04,'mineral',.794)]:
                self.beam((s*2.236,y-d,15.064+off),(0,y-d,16.916+off),sz,mat,k,.208,ref=(0,1,0))
            with self.local(s*2.12,-8.877,ang=s*pi/2):
                self.corniche(0,0,14.497,4.379,dentils=False)
        self.blason(0,y-.286,16.344,1.112)
        if not self.low:
            self.course(0,y-.146,16.851,.62,[(.173,.094,.77),(.242,.076,.848),(.191,.054,.794)])
            for s in (-1,1):
                for i in range(6):
                    a=.317+.176*i
                    self.fleur(s*a,y-.213,15.738-.211*sin(a*2.11),.205-.009*i,7,.902)
        # Truncated slate cap over the clock, with the thin finial clear of the ridge.
        self.hipped(0,-8.671,4.547,4.774,15.082,18.384,2.119,2.731)
        self.block(0,-8.672,18.411,2.233,2.842,.097,'iron',0x626568)
        self.lathe(0,-8.618,[(18.431,.14),(18.621,.11),(18.86,.049),(20.323,.015)],'iron',0x403d3a,8)
        self.section('02 · Horloge','Chapitre des minutes, cadran et aiguilles')
        z=13.596
        for d,r,c,m in [(.203,.832,.749,'mineral'),(.262,.687,.976,'mineral'),(.29,.531,0x3e4543,'iron'),(.312,.477,0xf5f2e6,'matte')]:
            self.beam((0,y-d+.126,z),(0,y-d,z),r*2,m,c,sides=48)
        if self.low:return
        for j in range(60):
            a=tau*j/60
            u,v=sin(a),cos(a)
            if j%5==0:
                t='XII I II III IV V VI VII VIII IX X XI'.split()[j//5]
                self.lettering(t,u*.365,y-.318,z+v*.365,.052 if len(t)==1 else .131,.108,0x333333)
            self.beam((u*.439,y-.32,z+v*.439),(u*.462,y-.32,z+v*.462),.008 if j%5 else .017,'paint',0x5e5853)
        for a,b,w in [(-.995,.275,.047),(.105,.417,.027)]:
            dx,dz=sin(a)*b,cos(a)*b
            self.beam((-.148*dx,y-.337,z-.148*dz),(dx,y-.337,z+dz),w,'iron',0x27282b)
        self.beam((0,y-.304,z),(0,y-.37,z),.088,'bronze',BRONZE,sides=12)
        for j in range(21):
            a=-.208+3.558*j/20
            self.fleur(.773*cos(a),y-.214,z+.787*sin(a),.128,7,.912)
        self.fleur(0,y-.196,z-.861,.238,8,.898)

    def hipped(self,x,y,w,d,z,ridge,l,k=0.):
        """One hip or tapered pavilion. Positive ridge length is along X."""
        bottom=[(x+s*w/2,y+t*d/2,z) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
        top=[(x+s*l/2,y+t*k/2,ridge) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
        for i in range(4):
            j=(i+1)%4
            if top[i]==top[j]:
                self.panel3([bottom[i],bottom[j],top[i]],'slate',.834)
            else:
                self.quad(bottom[i],bottom[j],top[j],top[i],'slate',.807)
            self.beam(bottom[i],top[i],.105,'iron',0x74767a,.067)
            self.beam(bottom[i],bottom[j],.103,'iron',0x505054,.115)
        self.beam(top[0],top[1],.18,'iron',0x57595b,.124)
        if k:self.flat(x-l/2,x+l/2,y-k/2,y+k/2,ridge,'slate',.778)
    def toit(self):
        self.section('03 · Toitures','Grand comble de salle et châssis')
        self.hipped(0,-1.06,23.787,11.545,12.083,16.442,12.752)
        self.hipped(0,-8.565,13.84,5.091,12.194,14.218,9.407)
        self.block(0,-8.488,11.943,13.37,4.703,.591,'stone',.861)
        for s in (-1,1):
            self.hipped(s*7.965,-8.134,4.682,3.575,8.489,10.81,1.666,.514)
            self.block(s*7.616,-8.023,8.457,4.53,3.101,.031,'mineral',.907)
        self.section('03 · Toitures','Extraction et locaux scéniques')
        self.block(0,7.867,10.407,18.436,6.237,.162,'damp',.623)
        self.block(0,7.124,11.654,4.499,5.593,2.334,'tray',.671)
        self.block(0,7.111,12.797,4.636,5.707,.113,'iron',0x787777)
        for x,y,w,d,h in [(-5.704,8.968,2.436,1.686,1.696),(4.738,8.253,3.303,3.071,1.295),(-4.121,6.905,1.644,1.353,1.876)]:
            self.block(x,y,10.424+h*.5,w,d,h,'tray',.84,ch=.059)
            if self.low:continue
            for z in np.arange(10.73,10.3+h,.117):
                self.block(x,y+d/2,z,w*.88,.119,.078,'iron',0x595d62)
        if self.low:return
        ring=rectangle(-9.01,9.01,4.776,10.661)
        for p,q in zip(ring,ring[1:]):
            with self.edge(p,q) as m:
                for h in (10.893,11.413):self.block(m/2,0,h,m,.037,.048,'iron',0x6a6b69)
                for x in span(0,m,round(m/1.76)):self.block(x,0,10.935,.038,.047,.98,'iron',0x53585a)
        for x in (-7.92,1.84,7.08):
            self.lathe(x,10.358,[(10.41,.11),(11.09,.111),(11.11,.192),(11.176,.181)],'iron',ZINC,12)

    def cote(self,s):
        self.section('04 · Salle',('Rue Rabelais' if s>0 else 'Place Léon Boyer')+' · arcades')
        # Three arched bays per side, two blind upper flanks and a blocked centre.
        with self.local(s*11.52,-1.108,ang=s*pi/2):
            h=self.terrain(0,-.8)
            bays=[]
            for j in (-1,0,1):
                bays.append((3.398*j,.724 if not j else 1.28,2.308 if not j else 1.994,3.281 if not j else 2.724,1.072))
                bays.append((3.398*j,7.061,2.282,2.476,1.124))
            self.envelope(-5.622,5.622,0,-1.26,11.935,[(x,z,w,d+r) for x,z,w,d,r in bays],'stone',.98,.674)
            self.block(0,1.137,5.41,11.175,.932,13.204,'stone',.871)
            self.bossage(-5.611,5.611,0,1.192,5.669,bays,.396,.023,.501,0.)
            self.bossage(-5.611,5.611,0,6.292,11.516,bays,.39,.01,.77,.831)
            self.corniche(0,0,11.444,11.347,.455)
            self.course(0,0,5.829,11.217,[(.081,.094,.767),(.223,.094,.907),(.146,.13,.751),(.194,.098,.934)])
            for j in (-1,1):
                self.block(j*3.395,.018,.104,4.357,.132,1.974,'damp',.866)
                self.chaine(j*3.392,-.104,1.056,4.358,.138,.222,.77)
                self.pilastre(5.278*j,0,6.122,5.411,.441)
                self.chaine(j*5.264,-.124,1.17,.679,4.689,.206,.954)
                self.bossage(j*5.264-.342,j*5.264+.342,-.124,1.196,5.805,pas=.394,lit=.023,large=0)
                self.beam((j*1.735,-.154,h-.328),(j*1.735,-.154,11.843),.102,'iron',ZINC,sides=10)
                if self.low:continue
                for z in np.arange(1.165,11.163,1.674):
                    self.block(j*1.735,-.082,z,.171,.229,.034,'iron',0x67696a)
            for x,z,w,d,r in bays:
                high=z>6
                self.arche(x,0,z+d,w,r,.588)
                self.arc(x,-.067,z+d,w/2,r,.163 if high else .235,.104,'mineral',.947,19,not high)
                if not self.low:
                    self.prism([(x-.094,z+d+r+.019),(x+.094,z+d+r+.019),(x+.126,z+d+r+.393),(x-.126,z+d+r+.393)],
                               -.131,.033,'mineral',.911,1)
                    self.chaine(x,-.172,z+d+r+.368,.31,.053,.209,.911)
                if high:
                    self.block(x,.342,z+(d+r)/2,w+.043,.205,d+r+.017,'stone',.924)
                    self.course(x,0,z-.151,w,[(.098,.089,.696),(.181,.059,.569)])
                    if not x:
                        self.arc(0,.136,z+d,.865,.861,.259,.126,'mineral',.938,17)
                        self.chaine(0,.14,z,1.671,d+.078,.087,.705)
                    for sign in (-1,1):
                        self.course(x+sign*(w/2+.18),0,z+d-.178,.326,[(.051,.045,.777),(.096,.047,.98),(.102,.063,.862)])
                elif not x:
                    self.vitrage(x,.48,z,w,d,r,2,1,0x243139,0xe2dfd3,.069)
                    self.block(0,.446,z+.368,w,.06,.71,'paint',0xd3cfc5)
                    self.stair(-1.196,1.196,-.645,.341,h+.022,.73,max(2,round((.73-h)/.159)),'damp',.988,.23)
                else:
                    self.vitrage(x,.378,z,w,d,r,1,2,0x354549,0xb7b9b1,.04,0xbac0af)
                    if not self.low:self.arc(x,.19,z+d,w*.5-.164,r-.169,.168,.172,'mineral',.897,18)
            self.obstacle(-5.63,5.63,-.044,1.44,-1.8,12.07,'Arcades')
        # The corners project beyond the aisle, supporting the upper pilasters.
        with self.local(s*10.79,-6.727):
            self.chaine(0,0,-.97,1.517,12.873,.442,.982)
            self.corniche(0,0,11.444,1.559)
            self.pilastre(s*.446,0,6.122,5.398,.443)
            self.course(0,0,5.848,1.529,[(.101,.169,.833),(.196,.128,.961),(.171,.106,.882)])
            self.bossage(-.758,.758,0,1.013,5.851,pas=.395,large=0)
        self.block(s*10.64,4.328,5.281,1.749,.413,13.194,'stone',.938)
        self.block(s*7.896,-1.146,5.231,5.151,10.726,13.413,'stone',.938)

    def coulisses(self):
        self.section('05 · Foyer','Façade nord et billetterie')
        self.block(0,7.253,4.729,18.447,6.544,11.76,'stone',.973)
        self.block(0,10.899,9.997,18.482,.469,1.256,'mineral',.938)
        self.block(0,10.916,10.65,18.521,.501,.068,'iron',0x444749)
        self.block(0,5.641,5.29,21.911,2.685,10.656,'stone',.93)
        self.obstacle(-9.24,9.24,6.653,10.883,-1.1,10.663,'Foyer')
        self.obstacle(-10.981,10.981,4.129,6.974,-1.39,10.84,'Cage d’escalier')
        for s in (-1,1):
            with self.local(10.965*s,5.77,ang=s*pi/2):
                g=self.terrain(0,-.196)
                self.bossage(-1.22,1.18,0,.205,10.319,pas=.383,large=1.008)
                for j in range(5):
                    w=.735 if j==0 else .542
                    z=g+.016 if j==0 else 3.04+(j-1)*1.864
                    h=1.952 if j==0 else .913
                    self.slab(0,-.013,z+h/2,w+.135,h+.112,0x645e55)
                    self.vitrage(0,-.069,z,w,h,cols=1,rows=1,c=0x465059,f=0x9d9b93,t=.038)
                    self.block(0,-.062,z-.018,w+.052,.158,.039,'iron',0x8c8a83)
                    if j==0:self.block(0,-.126,z+.944,w,.056,.136,'iron',0xaea694)
            with self.local(9.224*s,8.937,ang=s*pi*.5):
                self.bossage(-1.911,1.978,0,.253,10.316,pas=.389)
                if s==1:
                    self.railing((-1.66,-1.281),(1.618,-1.281),.863,1.053,0xb5b7b0)
                    self.railing((1.618,-1.281),(1.618,0),.863,1.053,0xb5b7b0)
                    self.block(0,-1.301,.856,3.257,.161,.306,'damp',.952)
                    self.slab(-.971,-.012,4.73,.616,.522,0x3e3f3b)
                    for z in np.arange(4.5,4.992,.084):
                        self.block(-.971,-.025,z,.625,.098,.017,'iron',0x6d7172)
            self.block(8.617*s,10.779,4.781,1.244,.652,11.687,'stone',.989)
        # Recessed ribbon lights behind the narrow full-height vertical fins.
        with self.local(0,11.033,ang=pi):
            step=15.99/14.
            self.block(0,.224,5.98,16.14,.512,1.112,'mineral',.935)
            self.block(0,.225,1.061,16.1,.494,.693,'damp',.994)
            self.block(0,.201,7.193,16.1,.463,.337,'mineral',.941)
            for i in range(15):
                x=(i-7)*step
                if i<5 or i>9:self.chaine(x,-.355,.5,.176,8.933,.724,.958)
                else:self.chaine(x,-.355,3.731,.176,5.703,.702,.958)
                if i==14:break
                u=x+step/2
                for z,h in [(6.452,.681),(7.339,2.173),(4.032 if 4<=i<=9 else 1.362,1.514 if 4<=i<=9 else 4.184)]:
                    self.vitrage(u,.176,z,step-.122,h,cols=1,rows=1,c=0x4c5050,f=0x99978c,t=.043)
                    self.block(u,.06,z,step-.129,.352,.043,'iron',0x7d7a71)
                if 1<=i<=12:
                    letter='BILLARD CLUB'[i-1]
                    if letter!=' ':self.lettering(letter,u,.123,6.795,.49 if letter!='I' else .089,.409,0xbbbdb2)
                if i<10 or self.low:continue
                # Four original coloured paper mosaics cut into the hall display.
                for k in range(9):
                    for j in range(9):
                        if (j-4)**2+(k-4)**2>21 or j in (2,6) and k in (4,5):continue
                        if k<2 and j%2==0:continue
                        self.slab(u+(j-4)*.078,.119,1.697+.076*k,.077,.075,[0x658faf,0xf2da5b,0xddb346,0x84a8ae][i-10])
            self.block(0,-.619,3.774,7.371,2.83,.444,'damp',.611,ch=.027)
            self.block(0,-.633,3.997,7.409,2.834,.047,'mineral',.654)
            self.vitrage(0,-.384,.721,5.832,2.851,cols=6,rows=1,c=0x353c3a,f=0xa8a79a,t=.086)
            for a in range(6):
                x=(a-2.5)*.972
                self.frame(x,-.438,.761,.972,2.777,.068,.064,0x9a9c92)
                self.block(x,-.491,.865,.946,.083,.176,'iron',0x939390)
                self.block(x+.333*(-1 if a%2 else 1),-.529,1.785,.03,.075,.422,'iron',0xa8acaa)
                if a in (1,2,4):self.slab(x,-.458,2.361,.404,.296,0xe1dfd2)
            self.obstacle(-2.974,2.974,-.462,.24,-1.12,3.742,'Portes')
            self.block(0,-.487,.631,6.031,.382,.209,'damp',.878)

    def affiche(self,x,y,z,w,h,num):
        """Original illustrated programmes. All printing is geometry."""
        with self.local(x,y,z):
            c=[0xb36270,0x8fb8c8,0x4c7a86,0xeab976][num]
            pale=[0xffdcb9,0xf8ead0,0xffe6bb,0xfee8c9][num]
            sombre=[0x502e47,0x213f46,0x1e364d,0x5c332e][num]
            self.block(0,0,0,w,.149,h,'oak',(.486,.367,.343),ch=.018,axis=1)
            if self.low:
                self.slab(0,-.086,0,w*.81,h*.84,c)
                return
            self.frame(0,-.092,-h/2,w,h,.067,.081,0x392c2b)
            self.frame(0,-.114,-h/2+.116,w-.226,h-.232,.034,.027,0x9d7152,'bronze')
            self.frame(0,-.089,-h/2+.143,w-.281,h-.284,.048,.042,0x422c2a)
            a=w-.354;b=h-.378
            self.slab(0,-.083,0,a,b,c,'matte',.585)
            def forme(points,d,ink):
                self.panel3([(i*a,-.083-d,j*b) for i,j in points],'matte',ink)
            x0=[.04,-.219,.168,-.079][num]
            z0=[.133,.008,.072,.062][num]
            forme([(x0+.222*cos(t),z0+.156*sin(t)) for t in span(0,tau,28,False)],.005,pale)
            for i in range(3):
                pts=[(-.5,-.5),(.5,-.5)]
                for k in range(19):
                    t=.5-k/18
                    pts.append((t,-.033-.07*i+.081*sin(t*9+num+.76*i)+.012*sin(t*27+i)))
                forme(pts,.007+.003*i,mix(sombre,c,(2-i)*.266))
            if num in (1,2):
                for i in range(12):
                    t=(-1)**i*(.18+.199*sin(i))
                    self.slab(a*t,-.101,-b*(.164+i*.01),.043+.08*(i%3),.006,pale)
            if num in (0,3):
                for sign in (-1,1):
                    forme([(sign*.15,-.186),(sign*.19,.052),(sign*.26,.147),(sign*.307,.151),(sign*.273,.075),
                           (sign*.306,-.129),(sign*.363,-.261)],.018,sombre)
            for i in range(5):
                x=(i-2)*.174*a
                self.slab(x,-.103,-.454*b,.139*a,.012,pale)
            self.lettering(['LUEURS','LES ÎLES','EN AVAL','ÉCLIPSE'][num],0,-.107,-b*.359,a*.814,b*.082,pale)
            self.lettering('C I N É M A',0,-.107,b*.417,a*.474,b*.028,IVOIRE)
            for s in (-1,1):self.block(s*(w/2-.022),-.016,.341,.052,.095,.173,'iron',0x5d5653)

    def dalle(self,x0,x1,y0,y1,z0,z1,mat='beton',tone=.951):
        # z0 and z1 at x0 and x1 respectively. Keep the apron on its
        # measured crossfall even where the square has a different slope.
        self.prism([(x0,-1.34),(x1,-1.34),(x1,z1),(x0,z0)],y0,y1,mat,tone,1)
        self.floor(rectangle(x0,x1,y0,y1),z0-x0*(z1-z0)/(x1-x0),(z1-z0)/(x1-x0),0.,'Parvis')

    def escalier(self,x0,x1,y0,y1,z0,z1,n):
        self.stair(x0,x1,y0,y1,z0,z1,n,'mineral',.892,.368)
        if self.low:return
        for i in range(n):
            z=lin(z0,z1,(i+1)/n)
            y=lin(y0,y1,i/n)
            for x in np.arange(x0+.59+(i%2)*.411,x1-.074,1.128):
                self.block(x,y+(y1-y0)/(2*n)-.012,z-.038,.008,(y1-y0)/n+.031,.081,'damp',.553)

    def acces(self):
        self.section('06 · Parvis','Deux volées centrales et retour du trottoir')
        self.dalle(-2.499,2.482,-13.648,-10.65,.702,.702,'mineral')
        self.escalier(-2.586,2.566,-14.828,-13.645,.068,.705,4)
        self.dalle(-2.753,2.722,-16.312,-14.816,.052,.052,'mineral')
        self.escalier(-2.801,2.784,-17.205,-16.31,-.386,.052,3)
        # Accessible path from west to east, then back towards the double doors.
        self.section('06 · Parvis','Rampes et emmarchements latéraux')
        for side in (-1,1):
            with self.local(0,0,ang=side*pi*.5):
                if side<0:
                    self.escalier(9.553,13.689,-11.872,-11.106,-.371,-.079,2)
                    self.escalier(9.51,13.693,-7.464,-6.795,.01,.309,2)
                    self.escalier(10.318,13.69,-3.891,-3.104,.391,.703,2)
                else:
                    self.escalier(-16.029,-9.491,-12.065,-10.367,-.437,.357,5)
        for a,b,i,j,h,k in [
            (-11.118,-7.46,-13.692,-9.412,-.074,.01),(-6.802,-3.887,-13.685,-10.439,.309,.391),
            (-6.805,-6.47,-13.684,-9.477,.309,.319),(-3.105,-2.496,-13.676,-10.284,.703,.702),
            (2.477,8.29,-13.687,-10.341,.702,.399),(6.61,8.29,-10.352,-9.418,.482,.398),
            (8.289,10.392,-16.118,-9.402,.398,.354),(-12.103,-2.738,-16.11,-13.976,-.426,.052),
            (2.717,8.291,-16.117,-13.983,.052,.392)]:
            self.dalle(a,b,i,j,h,k,'beton',(.943,.849,.736))
        self.section('06 · Parvis','Murs de rampe et lits de pierre')
        for s in (-1,1):
            a,b=sorted((s*2.589,s*(11.218 if s<0 else 8.29)))
            for first,last,y,top in [(a,b,-13.842,.887),(*sorted((s*2.739,s*12.01)),-16.199,.443)]:
                self.block((first+last)/2,y,(top-1.159)/2,last-first,.291,top+1.159,'stone',.973)
                self.block((first+last)/2,y,top,last-first+.023,.335,.106,'mineral',.869,ch=.012,axis=0)
                self.obstacle(first,last,y-.156,y+.156,-1.131,top+.052,'Muret')
                self.bossage(first,last,y-.145,-.521,top-.054,pas=.283,lit=.009,ton=.656,large=.663)
        # Central apron and tactile paving lead to the street.
        # Separate stone faces follow the crossfall of the walk instead of
        # standing proud of it. Ground contacts come from the same TIN.
        if self.low:return
        for j in range(10):
            for i in range(24):
                x=-2.795+(i+.5)*.232
                y=-19.354+(j+.5)*.215
                top=[(a,b,self.terrain(a,b)+.019) for a,b in rectangle(x-.111,x+.111,y-.102,y+.102)]
                self.panel3(top,'mineral',self.rng.uniform(.782,1.))

    def annonces(self):
        self.section('07 · Programme','Panneaux en bois et plantations taillées')
        for s in (-1,1):
            x=s*4.479+.278;y=-17.56
            self.affiche(x,y,.856,1.798,2.317,2 if s<0 else 3)
            for k in (-1,1):
                self.block(x+k*.757,y+.038,-.153,.095,.154,1.088,'iron',0x604238)
            self.obstacle(x-.897,x+.897,y-.09,y+.13,-.773,2.012,'Affiches')
            a,b=sorted((s*2.855,s*11.74))
            self.block((a+b)/2,-16.877,-.584,b-a,1.107,.286,'damp',(.312,.25,.19))
            for i in range(14):
                x=lin(a,b,(i+.5)/14)
                c=self.rng.choice([(1.,.876,.76),(.794,.731,.582),(1.,.607,.404),(1.,.904,.801)])
                self.shrub(x,-16.919+self.rng.uniform(-.126,.091),-.51,.701,.961+self.rng.uniform(-.061,.073),c,1,full=.397)
            self.shrub(s*3.085,-16.719,-.524,.502,1.264,(.908,.951,.701),2)
            self.obstacle(a,b,-17.449,-16.267,-.618,.371,'Massif')
        self.section('07 · Programme','Borne basse, potelets et corbeille')
        for x in (-11.916,-9.742,-7.621,-5.529,-3.393,-1.262,1.27,3.396,5.527,7.621,9.742,11.878):
            y=-18.881
            z=self.terrain(x,y)+.019
            self.lathe(x,y,[(z-.352,.064),(z+.806,.047),(z+.821,.053),(z+.862,.053),(z+.87,.041)],'iron',0x52595a,9)
            self.obstacle(x-.054,x+.054,y-.054,y+.054,z-.147,z+.882,'Potelet')
        x=-12.245;y=-17.322;z=self.terrain(x,y)
        self.lathe(x,y,[(z-.059,.194),(z+.73,.223)],'matte',0x222522,14)
        if not self.low:
            for t in span(0,tau,22,False):
                self.beam((x+.189*cos(t),y+.189*sin(t),z),(x+.264*cos(t),y+.264*sin(t),z+.827),.034,'iron',FONTE)
            for h,r in [(.085,.218),(.757,.264)]:
                self.lathe(x,y,[(z+h-.033,r),(z+h+.015,r)],'iron',FONTE,25)

    def structure(self):
        self.section('04 · Salle','Enveloppe et vestibules')
        self.zone(rectangle(-13.299,13.356,-19.714,13.563))
        self.block(0,-1.126,5.221,14.18,10.883,13.369,'stone',.893)
        self.obstacle(-11.49,11.49,-6.696,4.52,-1.773,12.084,'Théâtre')
        self.obstacle(-9.985,9.985,-9.605,-6.551,-1.638,8.496,'Foyer')
        self.obstacle(-6.659,6.659,-10.722,-9.471,-1.637,12.23,'Avant-corps')
        self.obstacle(-2.196,2.196,-11.123,-10.573,-1.627,12.252,'Portail')
        for s in (-1,1):
            self.cote(s)
            with self.local(s*9.992,-8.163,ang=s*pi/2):
                cuts=[(0,3.72,.658,1.565),(0,6.37,.689,1.556)]
                self.envelope(-1.455,1.455,0,1.191,8.433,cuts,'stone',.937,.237)
                self.pied(-1.452,1.453,0.)
                for i,(x,z,w,h) in enumerate(cuts):self.baie(x,0,z,w,h,i==1,True)
                self.bossage(-1.452,1.453,0.,1.211,8.316,[(*cut,0) for cut in cuts],large=0)
                self.course(0,0,8.223,2.87,[(.085,.134,.863),(.162,.099,.96),(.225,.126,.936)])
        self.facade()
        self.porche()
        self.toit()
        self.horloge()
        self.coulisses()
        self.acces()
        self.annonces()

def build(low):
    S=Theatre('anglade',[189.5,45.,-263.55],235,low)
    with S.house([328927],189.5,-263.55,45.,12.58):S.structure()
    S.finish('Cinéma, ancienne salle de théâtre, pavillon à horloge, foyer, deux volées, rampes et parvis. Plans de toiture et niveaux mesurés. Modénature, vitres, cadran et feuillages interprétés. Affiches originales et titres fictifs.')

if __name__=='__main__':
    build(False)
    build(True)
