"""Rue Thiers at the 14 Juillet junction. Office de Tourisme and Hôtel Errard."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from commerces import *
from halles_boyer import pediment

STOCK=releve('thiers')
OFF='01 · Office de Tourisme'
PAV='02 · Ancien pavillon'
HOT='03 · Hôtel Errard'
BRIQUE=0xb16343
RIVE=0x34383b
PIN=0x55755b
BLEU=0x415e7a

class Office(Commerce):
    def brique(self,x,z,w,h,y=-.022):
        self.block(x,y,z,w,.049,h,'matte',mod(BRIQUE,self.rng.uniform(.798,1.08)))
    def bande(self,x,z,w,h=.104):
        self.block(x,-.007,z,w,.037,h,'matte',BRIQUE)
        if self.low:return
        n=round(w/.214)
        for j in range(1,n):self.slab(x+(j/n-.5)*w,-.028,z,.009,h,0xc1aa96)
        self.slab(x,-.029,z,w,.008,0xd3c2a8)
    def clefs(self,x,z,r,b,count=25,full=False):
        if self.low:
            self.arc(x,-.046,z,r,b,.132,.093,'matte',BRIQUE,seg=count)
            return
        angle=pi*2 if full else pi
        for i in range(count):
            t=angle*i/count;u=t+angle*.9/count
            a=.253 if i%4==0 else .163
            self.prism([(x+(r+k)*cos(s),z+(b+k)*sin(s))
                for k,s in [(0,t),(a,t),(a,u),(0,u)]],-.062,-.002,'matte',mod(BRIQUE,.87+.12*sin(2.35*i)),1)
    def baie_brique(self,f,x,z,w,h,r,cols=1,bottom=False):
        f.gap(x,z,w,h,r)
        self.vitrage(x,.084,z,w,h,r,cols,1,0x354249,RIVE,.064)
        if not self.low:
            for s in (-1,1):
                self.block(x+s*(w/2-.021),.041,z+h*.5,.047,.12,h,'paint',RIVE)
            if bottom:self.panel(x,.041,z+.249,w-.065,.49,RIVE)
        self.clefs(x,z+h,w/2+.011,r+.011,max(15,2*round(w*8)+1))
        for s in (-1,1):
            t=x+s*(w/2+.081)
            self.block(t,-.002,z+h*.5,.164,.056,h,'matte',BRIQUE)
            if not self.low:
                n=round(h/.061)
                for j in range(n):
                    a=.253 if (j//3)%2 else .144
                    self.brique(x+s*(w/2+.008+a*.5),z+(j+.5)*h/n,a,h/n-.008,-.027)
                    if j:self.slab(t,-.032,z+j*h/n,.157,.007,0xd9c7aa)
        self.block(x,-.013,z-.055,w+.297,.287,.113,'mineral',.891,ch=.008)
    def oeil(self,x,z,r,brick=False):
        self.beam((x,-.011,z),(x,-.07,z),2*r,'glass',0x293a48,sides=12 if self.low else 32)
        if brick:self.clefs(x,z,r,r,28,True)
        else:
            for a in (0.,pi):
                with self.local(x,0,z):
                    self.curve([(r*cos(a+t),r*sin(a+t)) for t in span(0,pi,18)],-.085,.173,0xbfb5a6)
            self.beam((x,-.114,z-r+.049),(x,-.114,z+r-.049),.045,'paint',NACRE)
        for j in range(3 if brick else 1):
            a=pi*j/3
            self.beam((x+r*cos(a),-.087,z+r*sin(a)),(x-r*cos(a),-.087,z-r*sin(a)),.03,'iron',RIVE if brick else NACRE)
        if self.low:return
        for k in (0,.056):
            self.curve([(x+(r+k)*cos(t),z+(r+k)*sin(t)) for t in span(0,tau,32)],-.095,.029,RIVE if brick else 0x9b9589)
    def rive(self,x,cote):
        # The perforated verge is a real projecting metal edge. Keep its
        # triangular teeth in silhouette, including at the shadow line.
        lo,hi=4.789,6.896
        for s in (-1,1):
            a=x+s*1.682
            self.quad((a,-.397,lo+.021),(x,-.397,hi+.021),(x,.122,hi+.021),(a,.122,lo+.021),'slate',.786)
            self.beam((x,-.39,hi+.046),(a,-.39,lo+.046),.092,'iron',RIVE,sides=5)
            self.beam((x,-.366,hi-.054),(a,-.366,lo-.054),.158,'paint',0x42494a,sides=4)
            self.beam((x,-.366,hi-.144),(a,-.366,lo-.144),.064,'iron',RIVE,sides=4)
            if self.low:continue
            for j in range(14):
                pos=(j+.5)/14
                t=x+s*1.682*pos;v=hi-(hi-lo)*pos-.149
                pts=[(t-.064,v+s*.081),(t-.033,v+s*.042-.084),(t,v-.149),
                     (t+.032,v-s*.041-.079),(t+.064,v-s*.081)]
                self.panel3([(i,-.384,k) for i,k in pts],'paint',0x3a4242)
                self.beam((t,-.385,v-.053),(t,-.389,v-.053),.04,'matte',0x171c22,sides=6)
            for pos in (.48,.931):
                t=x+s*1.682*pos;k=hi-(hi-lo)*pos
                self.beam((t,-.314,k-.051),(t,-.039,k-.456),.092,'paint',RIVE,sides=6)
                self.block(t,-.157,k-.052,.094,.418,.105,'paint',RIVE)
                self.block(t,-.026,k-.289,.112,.112,.531,'paint',RIVE)
        if not self.low:
            self.beam((x,-.416,hi+.041),(x,1.61 if cote else 4.528,hi+.041),.108,'matte',0x995539,sides=8)
    def fronton(self,count,cote):
        w=count*3.364
        f=Elevation(self,[(j*1.682,0,6.896 if j%2 else 4.789) for j in range(count*2+1)],.938)
        f.mat='crepi';f.cap=0;f.ashlar=0;f.pipe=False;f.dado=-.017
        for i in range(count):
            x=(i+.5)*3.364
            self.rive(x,cote)
            self.bande(x,4.05,3.346)
            for j in range(5 if self.low else 34):
                n=5 if self.low else 34
                self.brique(x,4.617+(j+.5)*1.967/n,.187 if (j//3)%2 else .103,1.967/n-.007)
            if cote:
                self.oeil(x,4.05,.359,True)
                self.baie_brique(f,x,-.384,1.011,1.882,.224,1,True)
                self.bande(x,1.631,3.346)
                if i!=1:
                    self.chaine(x,-.041,2.185,.27,.198,.057,.877)
                    self.slab(x,-.043,2.291,.243,.097,0xf2dda7,'lampes')
                for j in range(10 if not self.low else 1):
                    self.brique(x,3.013+j*.066,.104 if j%5<3 else .198,.058)
            else:
                self.baie_brique(f,x,-.026,2.629,1.926,.209,4)
                self.baie_brique(f,x,3.017,1.009,1.039,.449)
                self.slab(x,.049,4.019,.997,.062,RIVE)
            if i:self.pipe(i*3.364,-.051,f.ground(i*3.364)-.183,4.839,.215,METAL)
        return f

    def office(self):
        d=STOCK[327590]
        with self.house([327590],*d['origin'],d['rotation']):
            self.section(OFF,'Ardoise · toits croisés')
            self.shell(d,.987,.797,sides=(1,))
            self.section(OFF,'Maison mitoyenne · huisseries et linteaux')
            f=Elevation(self,d['walls'][0][:2],.994)
            f.ashlar=1.36;f.dentils=False;f.dado=-.081
            for i,x in enumerate((1.207,4.087,6.901)):
                self.battants(f,x,3.713,1.276,2.526,0x899093,.157,.539,'cadre',.179)
                if i:
                    f.window(x,.273,1.28,2.05,'clos',0xb9c0c3,'simple',.15)
                    for dx in (-.31,0.,.31):
                        self.slab(x+dx,-.02,1.315,.026,1.948,0x747c7a)
                else:
                    f.door(x,1.504,2.528,'fer',0x584439,r=.16,step=.264)
                    pediment(self,x,2.622,2.098,.394)
                    self.fleur(x,-.29,2.913,.195)
            self.souche(6.822,3.541,11.081,.472,.869,2.842,True)
            f.make()
            self.section(OFF,'Rue Thiers · lucarnes, briques et lambrequins')
            with self.local(9.162):
                f=self.fronton(2,False);f.make()
                self.applique(6.687,2.92,.291)
                self.lame(6.472,2.859,.526,.826,NACRE,'Accueil',ENCRE)
                if not self.low:
                    for j,word in enumerate(('Office','Information','Boutique','Billetterie')):
                        a=1.682+(j-1.5)*.656
                        self.affiche(a,.019,1.019,.564,1.421,word,'LANGEAIS',0x293736,0xdbdd9e)
                        self.curve([(a+.18*cos(t),1.186+.18*sin(t)) for t in span(0,tau,22)],.009,.022,0xb1bc31)
            self.section(OFF,'Place du 14 Juillet · œils-de-bœuf et marquise')
            with self.local(d['width'],0,0,pi/2):
                f=self.fronton(3,True)
                a=3.364
                f.gap(a,-.399,1.616,2.053)
                self.vitrage(a,.154,-.404,1.63,2.071,0.,2,1,0x252f35,0x433e3d,.063)
                self.block(a,-.218,1.725,1.926,.587,.103,'iron',0x544d42)
                self.block(a,-.127,.953,.064,.053,.183,'iron',FONTE)
                self.affiche(.565,-.056,.826,.645,1.042,'LANGEAIS','Tourisme',0xd6cdb9,ENCRE)
                self.affiche(2.387,-.083,1.184,.259,.361,'INFORMATION','INDRE ET LOIRE',0x35577d)
                f.make()
                for word,z,b,h in [('Office',3.212,1.78,.333),('de',2.759,.534,.303),('Tourisme',2.326,2.665,.357)]:
                    for y in (-.078,-.127):self.lettering(word,5.067,y,z,b,h,0x1d2b37)
                self.block(3.399,-.803,-.718,2.287,1.679,.394,'damp',.816)
                self.block(3.399,-.655,-.537,1.986,1.38,.262,'mineral',.732,ch=.018)
                self.floor(rectangle(2.414,4.371,-1.34,.126),-.406,name='Perron de l’office')
                # The last bay is the window wall of the enclosed extension.
                self.block(11.798,.076,.365,3.433,.169,2.432,'brick',.936)
                self.vitrage(11.795,.037,1.526,3.401,3.247,0.,5,2,0x36434c,RIVE,.062)
                self.beam((10.087,-.337,4.776),(13.515,-.337,4.776),.138,'iron',RIVE)
                self.flat(10.084,13.512,-.355,.106,4.797,'slate',.718)
                for i in range(13):
                    x=10.172+i*.272
                    self.beam((x,-.034,4.535),(x,-.295,4.786),.055,'paint',RIVE)
                self.pipe(10.084,-.076,-.891,4.865,.217)
    def pavillon(self):
        # The slight change of party-wall angle is retained. The front
        # pediment spans both shells, with the oculus on its true centre.
        for n in (327749,327747):
            d=STOCK[n]
            with self.house([n],*d['origin'],d['rotation']):
                self.section(PAV,'Toiture et communs '+str(n))
                self.shell(d,.959,.738)
                self.section(PAV,'Façade et fronton '+str(n))
                a,b=(d['walls'][0],[]) if n==327749 else (d['walls'][0][:3],d['walls'][0][3:])
                f=Elevation(self,a,.977)
                f.top=6.946;f.cap=.242;f.ashlar=1.23;f.bands=[3.482];f.pipe=bool(b)
                for (u,p),(v,q) in zip(f.profile,f.profile[1:]):
                    self.beam((u,-.097,p),(v,-.097,q),.135,'mineral',.871,sides=5)
                    self.beam((u,-.119,p-.112),(v,-.119,q-.112),.072,'mineral',.947,sides=5)
                for x in ([2.23] if not b else [.668,3.93]):
                    self.battants(f,x,3.782,1.092,1.982,0x837869 if x<3 else NACRE,.16,.617,'table',0,True)
                    if not self.low:
                        for k in range(-10,11):
                            self.slab(x+.051*k,-.078,6.021,.021,.235,0xb6a78f)
                if b:
                    self.oeil(.66,7.982,.52)
                    f.gap(3.924,.282,1.058,1.959)
                    self.vitrage(3.924,.069,.282,1.058,1.959,0,2,3,VITRE,BLEU)
                    self.chaine(3.924,-.157,.13,1.369,.137,.322,.855)
                    self.applique(6.058,3.909,1.216)
                    with self.local(6.108):
                        g=Elevation(self,b,.884);g.mat='crepi';g.cap=.215;g.ashlar=0
                        for x,z,w,h in [(1.397,.326,.918,1.663),(3.935,-.231,1.201,2.19)]:
                            g.gap(x,z,w,h)
                            self.vitrage(x,.071,z,w,h,0.,2,3,0x43535c,BLEU)
                            self.block(x,-.026,z-.069,w+.176,.284,.119,'mineral',.895)
                            if x>2:self.threshold(x,z,w)
                        for x in (.287,.859):
                            self.slab(x,-.027,3.461,.369,.171,NACRE)
                            self.slab(x,-.031,3.461,.321,.129,ENCRE)
                        g.make()
                else:
                    self.pipe(.113,-.059,-.718,6.937,.137)
                    x=3.128
                    f.gap(x,-.294,2.364,2.114,.579)
                    self.voussure(x,-.294,2.364,2.114,.579,'cadre')
                    self.vitrage(x,.083,-.294,2.364,2.114,.579,3,1,0x34413e,PIN,.086)
                    self.threshold(x,-.294,2.427)
                    for k in (-1,0,1):self.panel(x+k*.757,.026,-.036,.716,.493,PIN)
                    for j in range(7):
                        a=(j-3)*.295
                        self.slab(x+a,.049,1.99,.034,.341,PIN)
                    self.block(x,-.651,2.781,3.998,1.741,.177,'oak',0xc1ac8e)
                    for s in (-1,1):
                        self.quad((x+s*2.113,.214,2.859),(x+s*2.113,-1.591,2.859),
                            (x+s*1.336,-.84,3.342),(x+s*1.336,.204,3.342),'slate',.687)
                        t=x+s*1.596
                        self.block(t,-.088,2.034,.14,.197,1.424,'oak',0xb19778)
                        self.beam((t,-.181,1.647),(t,-1.232,2.746),.154,'oak',0x987454,sides=4)
                    self.quad((x-2.116,-1.594,2.857),(x+2.116,-1.594,2.857),
                        (x+1.336,-.841,3.343),(x-1.336,-.841,3.343),'slate',.684)
                    self.flat(x-1.338,x+1.338,-.842,.19,3.346,'slate',.789)
                f.make()

    def errard(self):
        with self.lot(STOCK,327750,HOT,'Aile sur la place',1.112,.719,sides=(19,)) as f:
            w=f.w
            f.dentils=False;f.dado=-.259;f.ashlar=1.22;f.bands=[2.534];f.cap=.223
            for i,x in enumerate((3.342,6.239,9.133)):
                f.gap(x,.111,1.256,1.912)
                self.vitrage(x,.079,.111,1.256,1.912,0.,2,1,0x444137,PARCHEMIN,.077,.79)
                self.block(x,.056,1.551,1.343,.088,.09,'paint',PARCHEMIN)
                self.voussure(x,.111,1.256,1.912,0,'cadre')
                self.course(x,0,-.071,1.544,[(.061,.079,.798),(.125,.105,.967)])
                self.battants(f,x,2.978,1.325,2.058,0xc0ad8e,.281,.547,'cadre',.141,i==0)
                self.block(x,.023,4.604,1.295,.073,.065,'paint',PARCHEMIN)
                for s in (-1,1):
                    self.fleur(x+.739*s,-.113,5.439,.091)
                    if self.low:continue
                    self.curve([(x+s*(.074+.624*t),5.41-.157*sin(pi*t)) for t in span(0,1,20)],
                            -.132,.063,0xb7ae9b)
                    for k in range(7):
                        self.fleur(x+s*(.124+.084*k),-.154,5.404-.14*sin(pi*(.081+.131*k)),.042,5)
                self.fleur(x,-.139,5.444,.157)
            self.bandeau(6.23,2.31,2.951,.679,0xe5e4d8,None)
            self.lettering('HÔTEL       RESTAURANT',6.232,-.159,2.482,2.661,.121,ENCRE)
            self.lettering('Errard',6.232,-.16,2.201,1.515,.261,RUBIS)
            for x,t in ((3.34,'Bar'),(9.133,'Hôtel')):
                self.lettering(t,x,-.087,2.33,.79 if x<4 else 1.086,.278,0x72442f)
            self.lame(.524,2.351,.434,1.378,0xd3c4a4,'HOTEL',RUBIS,True)
            for x in (4.698,7.833):self.applique(x,1.134,.233,0xafa382)
            self.souche(3.399,2.846,8.739,.899,.568,2.038,True)
            self.epi(8.823,2.961,8.359)
            self.lucarne(6.221,.042,6.063,.966,1.49,'rond',0xc2b09a)
            self.panel(6.221,-.018,6.788,.981,1.498,0xccc1a9)
            self.fleur(6.221,-.221,7.544,.249,9,.937)
            for s in (-1,1):
                self.prism([(6.221+s*.672,5.947),(6.221+s*1.078,5.969),(6.221+s*.665,6.511)],
                             -.113,.352,'mineral',.985,1)
            for j in range(5):
                self.lathe(5.899+j*.167,-.136,[(6.237,.066),(6.335,.062),(6.576,.032),(6.703,.065),
                      (6.842,.058),(7.002,.03),(7.125,.062)],'mineral',.86,7)
            self.block(.296,-.092,3.126,.651,.356,5.798,'hedge',.811,ch=.134)
            for j in range(8):
                self.shrub(.292+.073*sin(j),-.22,.241+.691*j,.317+.18*cos(j*1.27),1.079,.977,0,False,.63)
            self.shrub(1.13,-.101,5.611,.536,.547,.861)
            self.section(HOT,'Cour et galerie vitrée')
            # Narrow glazed dining wing set back from the square.
            path=STOCK[327750]['walls'][19]
            with self.edge(path[0],path[-1]) as width:
                g=Elevation(self,path,.932)
                g.mat='brick';g.ashlar=0;g.cap=.163
                h=g.top-.654
                g.gap(width*.51,.147,width-.587,h-.147)
                self.vitrage(width*.51,.072,.147,width-.587,h-.147,0.,12,4,0x3e403d,0x60432f,.063)
                g.make()
                for x in np.linspace(.81,width-.821,5):
                    z=g.ground(x)
                    self.block(x,-.357,z+.207,.929,.414,.498,'mineral',.965,ch=.039)
                    self.shrub(x,-.349,z+.388,.315,.442,.828,0,True)
            self.block(-6.864,6.182,.016,3.826,1.274,1.468,'hedge',.789,ch=.238)
            for j in (-1,0,1):
                self.shrub(-6.864+j*1.178,6.181,-.518,.793,1.452,.847)
            self.obstacle(-8.757,-4.951,5.623,6.714,-.806,.784,'Haie')
            self.block(-3.037,4.064,.209,4.421,.898,2.179,'hedge',.741,ch=.194)
            for i in range(5):self.shrub(-4.812+i*.887,4.094,-.334,.561,1.848,.849)
            self.obstacle(-5.344,-.771,3.649,4.465,-.831,1.331,'Haie')
            self.block(12.263,.684,.615,1.219,.116,2.646,'oak',0xb7aaa0)
            for j in range(9):self.slab(11.755+j*.132,.62,.617,.032,2.643,0x413426)

    def abords(self):
        with self.house([],172.,-51.8,41.45,60.89):
            self.section(OFF,'Parvis, bornes et jardin')
            self.zone([(-6.34,13.251),(2.433,16.506),(18.45,11.43),(19.76,4.099),(3.235,3.575)])
            self.zone([(13.97,-2.119),(23.944,-1.164),(23.817,-15.982),(17.927,-14.959)])
            self.zone([(-12.461,22.968),(-1.622,21.417),(.271,15.872),(-4.77,14.321)])
            self.surface((15.722,-6.812),(20.728,-6.789),(20.647,-2.177),(16.776,-2.215),'brick',.824,.036)
            for x in (16.338,17.503,18.668,19.833):
                y=-4.981
                z=self.terrain(x,y)
                self.block(x,y,z+.386,.068,.071,.891,'iron',0x653c32)
                if self.low:continue
                with self.local(x,y,z,pi*.49):
                    pts=[(.469*cos(a),0,.498+.442*sin(a)) for a in span(0,tau,22)]
                    for a,b in zip(pts,pts[1:]):self.beam(a,b,.055,'iron',0x7d4630,sides=5)
            self.obstacle(16.294,19.886,-5.375,-4.562,-.916,.295,'Arceaux vélo')
            for x,y in [(15.882,-7.113),(17.43,-7.162),(19.959,-7.142),(6.986,6.127),
                        (9.242,7.265),(2.487,7.153),(.943,8.48)]:
                self.shrub(x,y,self.terrain(x,y),.473,.827,.891,3,True,.497)
            for x,y in [(11.967,8.733),(13.724,8.552),(23.768,-.477),(29.716,-.64),(38.342,-.861),
                        (47.671,-1.11),(60.18,5.267),(69.552,4.872),(84.319,4.524),(95.131,3.948)]:
                z=self.terrain(x,y)
                self.lathe(x,y,[(z-.107,.163),(z+.086,.144),(z+.133,.092),(z+.324,.061),(z+.389,.107),
                    (z+.446,.066),(z+.52,.124),(z+.62,.079),(z+.663,.014)],'iron',0x3e4b46,9)
                self.obstacle(x-.078,x+.078,y-.078,y+.078,z-.1,z+.631,'Borne')
            for x,y in ((26.271,7.823),(103.012,4.931)):
                z=self.terrain(x,y)
                self.lathe(x,y,[(z,.284),(z+.717,.426),(z+.803,.472),(z+.883,.475)],'iron',0x424642,14)
                self.shrub(x,y,z+.718,.51,.46,1.033,0,True)
                self.obstacle(x-.334,x+.334,y-.338,y+.341,z-.1,z+.825,'Pot')
            # Direction stack at the western end of the grass island.
            for x,y,a,items in [(9.391,6.24,-.355,['TOUTES DIRECTIONS','Zones industrielles','PARKING DU CHÂTEAU']),
                               (14.319,7.481,-.345,['CENTRE VILLE','Val de Loire']),
                               (109.612,-5.471,2.994,['SAUMUR   TOURS','Le Château'])]:
                z=self.terrain(x,y)
                with self.local(x,y,z,a):
                    self.block(0,.026,1.701,.081,.099,3.442,'iron',0x6a6d69)
                    self.obstacle(-.061,.071,-.059,.063,-.074,3.41,'Signalisation')
                    for j,item in enumerate(items):
                        h=3.265-.326*j
                        w=.192+min(1.583,len(item)*.092)
                        self.block(0,-.061,h,w,.081,.281,'iron',0x596060,ch=.019,axis=1)
                        self.slab(0,-.106,h,w-.039,.239,NACRE)
                        self.lettering(item,-.052,-.113,h,w-.34,.103,ENCRE)
                        self.panel3([(w/2-.157,-.119,h-.061),(w/2-.078,-.119,h),
                                (w/2-.157,-.119,h+.061)],'paint',ENCRE)
            for x,y in ((32.467,-.628),(45.99,-1.413),(63.535,5.032),(84.243,4.225),(90.991,4.132)):
                z=self.terrain(x,y)
                with self.local(x,y,z,.041):
                    self.rail(0,0,.013,1.316,.874,0x35423d,False)
                    for k in (-1,1):
                        self.beam((k*.624,0,.057),(-k*.629,0,.824),.024,'iron',0x34433d)
                    self.obstacle(-.627,.627,-.041,.039,-.093,.902,'Barrière de trottoir')

def build(low):
    S=Office('office',[175.,41.45,-73.],153,low)
    S.office()
    S.pavillon()
    S.errard()
    S.abords()
    S.finish('Rue Thiers et place du 14 Juillet. Office de Tourisme, pavillon à fronton et hôtel Errard. Orientations et profils IGN. Devantures, sculpture et jardin interprétés.')

if __name__=='__main__':
    build(False)
    build(True)
