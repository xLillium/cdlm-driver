"""Base de loisirs de Langeais. Two surveyed sites, in metres above NGF 40.
Local X follows the long axis of the building, local +Y faces the road
at the pool and the campsite at the préau. See docs/lac.md for sources.
"""
from pathlib import Path
import sys
import json
sys.path.insert(0,str(Path(__file__).parent))
from pavillon import *

METAL=0x5d6366
ALU=0xd4d8d7
BLEU=0x12528d
ZINC_BRUN=0x454846

class Lac(Quartier):
    grid_path='lac_sol'

    def tube(self,a,b,d,c=ALU,mat='iron',n=8):
        self.beam(a,b,d,mat,c,sides=n)

    def pied(self,x,y,z,w,d,h,mat,col=1.,ch=0.):
        self.block(x,y,z+h*.5,w,d,h,mat,col,ch if not self.low else 0.)

    def fil(self,pts,d,c=ALU,mat='iron',n=8):
        for a,b in zip(pts,pts[1:]):self.tube(a,b,d,c,mat,n)

    def flowers(self,x,y,z,r,seed):
        # Use the same alpha-tested geranium and foliage atlas as the
        # gardens. Small outward sprays give the planters a softer rim.
        if self.low:return
        rng=random.Random(seed)
        for i in range(57):
            a=i*2.39996;d=r*rng.uniform(.39,1)
            self.foliage(x+d*cos(a),y+d*sin(a),z-.036-.16*(d/r)**3,
                         rng.uniform(.26,.46),rng.uniform(.276,.47),a-pi/2,
                         rng.uniform(.057,.234),rng.uniform(.81,1.14),
                         2 if i%4==0 else i%2)

class Preau(Lac):
    # Extents of both LiDAR roof planes. The ridge runs slightly off
    # centre relative to the cadastral wall polygon.
    west=-13.35
    east=14.40
    yc=.56
    ties=span(-12.35,12.35,5)
    feet=(-7.95,7.92)
    def __init__(self,low):
        super().__init__('preau',[992.95,40,-514.0],208,low)
        with self.house([329329],*self.origin[::2],40,-60.9):
            self.zone(rectangle(-14.35,15.2,-9.6,10.45))
            self.cover(rectangle(self.west,self.east,-8.87,9.95),3.62)
            self.deck()
            for i,x in enumerate(self.ties):
                self.frame(i,x)
            self.roof()
        self.finish("Préau ouvert du lac. Emprise BD TOPO 329329. Deux pans LiDAR HD, faîtage NGF 47,05. Charpente, contreventements et quincaillerie interprétés.")

    def deck(self):
        self.section('Parvis','Dallage • joints et seuils')
        x0,x1,y0,y1=-12.89,12.96,-8.38,8.38
        face=rectangle(x0,x1,y0,y1)
        self.floor(face,.207,name='Préau du lac')
        self.prism(face,-.43,.198,'beton',.64)
        # Expansion joints between bays, carried through to the shoes.
        for a,b in zip([x0,*self.ties],[*self.ties,x1]):
            for c,d in zip([y0,-4,0,4],[-4,0,4,y1]):
                shade=.78 if c in (-4,0) else .91
                self.flat(a+.009,b-.009,c+.009,d-.009,.207,'beton',mod(0xfffaf1,shade*self.rng.uniform(.96,1.04)))
        # Flush each of the four sides gradually into the sloping lakeside.
        for a,b in zip(face,face[1:]+face[:1]):
            with self.edge(a,b) as length:
                n=math.ceil(length/(4.8 if self.low else 1.65))
                for i in range(n):
                    t,u=length*i/n,length*(i+1)/n
                    def verge(s):
                        dx=s/length*2-1
                        return (s+dx,-1,self.terrain(s+dx,-1)-.012)
                    v,w=verge(t),verge(u)
                    # The margin blends into the grass except at the
                    # paved approaches from the two gables.
                    light=length<20 and 2.4<t<length-2.4
                    tone=(1.34,1.22,.91) if light else (.76,.81,.45)
                    self.quad(v,w,(u,0,.207),(t,0,.207),'sport',
                              [mod(tone,.81),mod(tone,.84),tone,tone])
                    self.floor([v[:2],w[:2],(u,0),(t,0)],.207,0,.207-.5*(v[2]+w[2]),'Seuil du préau')
                    if not light and not self.low:
                        for k in range(8):
                            x=lin(v[0],w[0],(k+.4)/8)
                            y=-.97+.19*sin(7*x)
                            self.foliage(x,y,self.terrain(x,y)-.066,.36,.33+.095*cos(x*9),
                                         sin(3*x),.136,(1.,.98,.61),3 if k%4 else 0)

    def timber(self,a,b,w,h,tone):
        self.beam(a,b,w,'oak',mod(0xffe6be,tone*self.rng.uniform(.91,1.07)),depth=h)

    def frame(self,i,x):
        self.section('Charpente',f'Ferme {i+1:02d} • entrait et poinçon')
        # Steel standoff bearings keep end grain clear of standing water.
        for side,y in zip((-1,1),self.feet):
            self.obstacle(x-.216,x+.216,y-.216,y+.216,.14,4.0,'Poteau du préau')
            self.pied(x,y,.18,.46,.46,.31,'beton',.82,.044)
            self.pied(x,y,.49,.354,.354,.16,'iron',METAL)
            self.timber((x,y,.61),(x,y,4.03),.303,.315,1.04)
            self.timber((x,y,2.29),(x,y-side*1.52,3.83),.196,.218,.92)
            if not self.low:
                for s in (-1,1):
                    if 0<=i+s<len(self.ties):
                        self.timber((x,y,2.60),(x+s*1.23,y,3.79),.156,.192,.87)
                    self.pied(x+s*.161,y,.50,.024,.195,.44,'iron',METAL)
                    self.pied(x+s*.158,y,3.53,.036,.41,.72,'iron',ZINC_BRUN)
                    self.pied(x+s*.158,y,2.17,.028,.25,.246,'iron',METAL)
                for z in (.72,.86,2.30,3.67,3.98,4.13):
                    self.tube((x-.205,y,z),(x+.205,y,z),.054,0x93938b,n=6)
        self.timber((x,-8.2,3.79),(x,8.17,3.79),.277,.296,.87)
        self.timber((x,self.yc,3.64),(x,self.yc,6.70),.206,.261,.95)
        for side,y in ((-1,-8.76),(1,9.83)):
            self.timber((x,y,6.56-abs(y-self.yc)/3),(x,self.yc,6.56),.272,.34,1.)
            self.timber((x,self.yc,3.91),(x,self.yc+side*4.18,5.174),.173,.19,.82)
            if self.low:continue
            self.timber((x,self.yc+side*4.18,3.84),(x,self.yc+side*4.18,5.19),.14,.135,.91)
            for s in (-1,1):
                self.block(x+s*.146,self.yc+side*4.18,5.083,.022,.369,.27,'iron',METAL)
                self.tube((x+s*.138,self.yc+side*4.18,5.1),(x+s*.184,self.yc+side*4.18,5.1),.064,ALU,n=6)
            self.block(x+side*.152,self.yc,3.93,.032,.42,.55,'iron',METAL)
            for z in (3.79,4.09):
                self.tube((x-.182,self.yc,z),(x+.182,self.yc,z),.067,ALU,n=6)

    def roof(self):
        a,b=self.west,self.east
        self.section('Couverture','Pannes, arêtiers et sous-face')
        self.timber((a,self.yc,6.81),(b,self.yc,6.81),.18,.214,.74)
        for side,y,foot in ((-1,-8.87,self.feet[0]),(1,9.95,self.feet[1])):
            h=7.05-abs(y-self.yc)/3
            # The zinc sheets run eave to ridge, the exposed purlins
            # carry them longitudinally across the six timber bents.
            lo,hi=sorted([y,self.yc])
            self.prism(rectangle(a,b,lo,hi),6.945+side*self.yc/3,7.05+side*self.yc/3,
                       'tray',0x716d6b,skew=-side/3)
            self.timber((a,foot,3.84),(b,foot,3.84),.211,.276,.84)
            for t in (span(1.38,9,5) if not self.low else [8.98]):
                z=6.835-t/3
                self.timber((a,self.yc+side*t,z),(b,self.yc+side*t,z),.145,.20,.89)
            for x in (a,b):
                self.timber((x,y,h-.108),(x,self.yc,6.945),.106,.266,.81)
                self.beam((x,y,h+.01),(x,self.yc,7.06),.117,'iron',ZINC_BRUN,.094)
            self.timber((a,y,h-.109),(b,y,h-.109),.122,.224,.93)
            self.block((a+b)*.5,y+side*.098,h-.107,b-a+.11,.188,.169,'iron',ZINC_BRUN)
            if self.low:continue
            for x in span(a+.37,b-.37,38):
                self.beam((x,y,h+.008),(x,self.yc,7.058),.029,'paint',0x515454,.038)
            for x in (self.ties[0],self.ties[-1]):
                self.fil([(x,y+side*.10,h-.15),(x,y+side*.10,h-.33),
                          (x,foot+side*.227,3.26),(x,foot+side*.227,.38),
                          (x,foot+side*.38,.253)],.104,0x7d807b,n=10)
                for z in (.78,2.91):
                    self.block(x,foot+side*.172,z,.166,.233,.056,'iron',METAL)
            for x in span(a+.08,b-.08,24):
                self.block(x,y+side*.103,h-.124,.035,.206,.167,'iron',0x636868)
        self.block((a+b)*.5,self.yc,7.062,b-a+.15,.315,.09,'iron',ZINC_BRUN)

MATS['bassin']=(None,1,0x2698b4,.19,.04)
DECK=1.68
WATER=1.725
RIM=1.835
ENTRY=1.535
MARINE=0x143d79
AZUR=0x229ed2
IVOIRE=0xe6e1d3

class Piscine(Lac):
    def __init__(self,low):
        super().__init__('piscine',[892.9,40,-526.405],247,low)
        with self.house([328398],*self.origin[::2],40,30.85):
            self.zone([(-16,-4.75),(-16,8.35),(-5.95,8.35),(-5.95,23.7),
                       (23.93,23.7),(24.5,9.5),(24.5,-4.75)])
            self.building()
            self.hall()
            self.access()
            self.beaches()
            self.basin(-28.5,-24.25,True)
            self.basin(10.05,-17.42,False)
            self.bank()
        self.finish("Piscine municipale de Langeais. BD TOPO 328398. Altimétrie LiDAR HD et emprise des deux bassins de 25 m sur orthophoto. Accueil, plages, rampes et équipements interprétés d’après les vues de la rénovation de 2023.")

    def roof(self,x0,x1,y0,y1,h):
        self.prism(rectangle(x0,x1,y0,y1),h-.29,h-.095,'crepi',1.)
        self.flat(x0+.08,x1-.08,y0+.08,y1-.08,h-.09,'sport',.39)
        for a,b in zip(rectangle(x0,x1,y0,y1),rectangle(x0,x1,y0,y1)[1:]+[(x0,y0)]):
            with self.edge(a,b) as length:
                self.pied(length/2,.081,h-.12,length,.162,.12,'crepi',.78)
                self.pied(length/2,.08,h,length+.08,.225,.046,'iron',0x696b6b)
        if self.low:return
        for y in np.arange(y0+1.6,y1-.18,1.58):
            self.flat(x0+.16,x1-.16,y,y+.036,h-.083,'matte',0x353639)

    def grille(self,x,y,z,w,h):
        self.block(x,y,z,w,.087,h,'paint',0x434a4b)
        if not self.low:
            for t in span(z-h*.46,z+h*.46,math.ceil(h/.064)):
                self.block(x,y+.048,t,w,.035,.022,'iron',GRIS)

    def building(self):
        self.section('Bâtiment','Vestiaires • infirmerie et locaux techniques')
        for x0,x1,y0,y1,h in ((-14.94,.04,-4.82,7.37,4.46),(.04,23.43,.0,13.4,4.66)):
            self.obstacle(x0,x1,y0,y1,.05,h,'Piscine municipale')
        self.prism(rectangle(-14.94,.04,-4.82,7.37),.2,4.25,'crepi',.97)
        self.prism(rectangle(.04,23.43,.0,8.64),.25,4.39,'crepi',.89)
        for a,b in ((.04,4.4),(20.26,23.43)):
            self.prism(rectangle(a,b,8.61,13.4),.25,4.38,'crepi')
        self.roof(-15.02,.04,-4.90,7.48,4.46)
        self.roof(-.05,23.54,-2.96,13.51,4.66)
        # Repeated rooftop lights, plant vents, expansion joint and flues.
        if not self.low:
            for x in (1.45,5.75,9.37,13.08,16.76,20.56,-3.18,-10.07):
                y=2.28 if x>0 else 4.12
                z=4.57 if x>0 else 4.37
                self.pied(x,y,z-.011,1.51,1.32,.19,'paint',0x676563)
                self.pied(x,y,z+.179,1.34,1.17,.102,'glass',0xadb7bc,.032)
                self.pied(x,y,z+.28,1.18,1.034,.061,'glass',PVC,.031)
            for x in (1,18.9):
                self.pied(x,12.85,4.56,2.27,.46,.34,'tray',.41)
            self.lathe(-12.98,1.25,[(4.3,.148),(5.4,.148),(5.4,.209),(5.54,.209)],'iron',GRIS,10)
            self.pied(-12.98,1.25,5.6,.57,.53,.056,'iron',METAL)
            self.grille(-10,7.39,3.53,2.11,.48)
            self.grille(-6,7.39,3.53,2.11,.48)
            self.grille(2.04,13.42,3.72,.69,.38)
            self.grille(21.86,13.42,3.72,.69,.38)
            for x in span(.68,12.9,8):
                self.pied(-.044,x,.81,.27,.15,3.609,'crepi',.95)
            for x in (-14.76,-.22):
                self.tube((x,7.443,.61),(x,7.443,4.39),.104,GRIS)
            self.block(-.036,12.09,2.451,.16,1.657,2.29,'paint',BLEU)
            for y in (11.26,12.08,12.91):
                self.block(-.115,y,2.459,.072,.054,2.3,'iron',MARINE)
            self.block(-13.3,7.402,2.147,2.12,.121,2.41,'paint',0x848682)
            self.grille(-13.3,7.478,1.58,1.96,.687)
            self.grille(-13.3,7.478,2.984,1.96,.51)

        self.section('Bâtiment','Galerie sur les bassins')
        self.cover(rectangle(.04,23.43,-2.94,0),4.36)
        self.flat(.09,23.39,-2.969,0,4.36,'paint',0x83c7d5)
        for x in span(.12,23.28,5):
            self.pied(x,-1.47,1.649,.23,2.92,2.74,'crepi',.97)
            if not self.low:
                self.pied(x,-1.451,1.671,.243,2.932,.169,'paint',0x729198)
        for i,x in enumerate(span(2.436,20.964,4)):
            self.pied(x,-.067,1.652,4.389,.118,2.671,'paint',0x81bec7 if i!=1 else 0x4aa6b8)
            self.block(x,-.14,3.798,3.9,.05,.669,'glass',0x536d78)
            self.pied(x-.99,-.157,1.68,1.18,.065,2.16,'paint',0x227999)
            self.block(x-.99,-.203,3.24,.878,.035,.942,'glass',0x3f5154)
            self.pied(x+.672,-2.736,1.68,2.947,.26,.88,'crepi',.968)
            self.pied(x+.672,-2.74,2.551,3.078,.36,.061,'paint',BLANC)
            if self.low:continue
            for u in (-1.92,-.6,.6,1.92):
                self.block(x+u,-.176,3.798,.068,.049,.678,'paint',BLANC)
            self.block(x-.52,-.213,2.71,.123,.069,.043,'iron',ALU)
            self.lathe(x,-1.33,[(4.283,.193),(4.343,.235),(4.38,.235)],'paint',PVC,10)
        for x in (-12.7,-8.7,-4.69,-1.97):
            self.block(x,-4.852,3.513,2.213 if x<-4 else 1.29,.072,.836,'glass',0x42565a)
            if not self.low:
                self.block(x,-4.897,3.513,.071,.061,.874,'paint',PVC)
                self.block(x,-4.899,3.078,2.28 if x<-4 else 1.34,.174,.059,'beton',1.)
        for x in (.12,14.01,23.28):
            if not self.low:self.lifebuoy(x,-3.067,2.794)

    def lifebuoy(self,x,y,z):
        pts=[(x+.312*cos(t),y,z+.312*sin(t)) for t in span(0,tau,28)]
        for i,(a,b) in enumerate(zip(pts,pts[1:])):
            self.tube(a,b,.129,BLANC if i%7 in (0,1) else 0xf24813,'paint')
        self.block(x,y+.063,z+.367,.087,.19,.129,'iron',ALU)
        for t in span(0,tau,4,False):
            self.fil([(x+.386*cos(t),y,z+.386*sin(t)),
                      (x+.424*cos(t+pi/4),y,z+.424*sin(t+pi/4)),
                      (x+.386*cos(t+pi/2),y,z+.386*sin(t+pi/2))],.012,BLANC,'matte',5)

    def nameplate(self):
        # Angular blue channel letters, modelled in the white lintel.
        glyphs={
          'P':[(0,0),(0,1),(.62,1),(.62,.49),(0,.49)],
          'I':[(0,0),(0,1)],
          'S':[(.65,1),(0,1),(0,.51),(.61,.51),(.61,0),(-.04,0)],
          'C':[(.65,1),(0,1),(0,0),(.65,0)],
          'N':[(0,0),(0,1),(.62,0),(.62,1)],
          'E':[(.65,1),(0,1),(0,0),(.65,0)]}
        x=-1.935
        for glyph in 'PISCINE':
            pts=glyphs[glyph]
            for (a,b),(c,d) in zip(pts,pts[1:]):
                self.beam((x+a*.555,-.047,4.007+b*.555),(x+c*.555,-.047,4.007+d*.555),
                          .063,'paint',0x124b83,.078,ref=(0,1,0))
            if glyph=='E':self.block(x+.14,-.047,4.289,.309,.062,.078,'paint',0x124b83)
            x+=.367 if glyph=='I' else .636

    def hall(self):
        self.section('Accueil','Piscine • portique et billetterie')
        self.obstacle(4.35,20.26,13.36,14.08,.22,4.66,'Portes de la piscine')
        with self.local(12.305,14.25,0,pi):
            self.pied(0,.348,3.936,15.955,1.264,.738,'crepi')
            for side in (-1,1):
                self.pied(side*7.81,.356,.16,.3,1.29,3.807,'crepi',.95)
            self.pied(0,2.715,ENTRY-.164,15.9,5.628,.169,'beton',1.)
            self.pied(0,2.842,3.96,15.9,5.372,.159,'crepi',.78)
            # Deep lobby visible behind the glazing. Keep the same shop
            # glass lighting and rain response as the rest of the town.
            if not self.low:
                for x in (1.97,5.62,-1.92,-5.27):
                    self.block(x,2.434,3.918,1.36,.218,.088,'paint',0xe8eddf)
                self.block(-3.41,2.396,2.034,5.527,.874,.988,'paint',0x368ca6)
                self.block(-3.41,2.396,2.563,5.597,1.056,.088,'paint',BLANC,.029)
                self.block(-1.83,2.406,2.757,.471,.149,.303,'paint',FONTE)
                self.block(0,5.55,3.17,15.329,.146,.56,'paint',0x4995a1)
                for x in span(3.35,6.712,8):
                    self.block(x,4.264,2.47,.412,.631,1.797,'paint',0x32799a)
                    for z in (2.029,2.891):
                        self.block(x,3.934,z,.387,.054,.823,'paint',0x4089a8)
                        self.block(x-.12,3.899,z,.05,.033,.091,'iron',ALU)
            coords=[-7.66,-6.14,-4.46,-2.668,-.97,.59,1.74,2.89,4.365,6.079,7.66]
            for k,(a,b) in enumerate(zip(coords,coords[1:])):
                x=.5*(a+b)
                for lo,hi in ((ENTRY+.089,2.547),(2.624,3.881)):
                    self.slab(x,.176,.5*(lo+hi),b-a,hi-lo,0x526e72,'vitrine')
                for z in (ENTRY+.05,2.584,3.898):
                    self.block(x,.16,z,b-a,.136,.083,'paint',PVC)
                if self.low:continue
                if k in (5,6):
                    self.fil([(1.74+(1 if k==6 else -1)*.142,d,z) for d,z in
                             ((.115,2.307),(.026,2.307),(.026,2.765),(.115,2.765))],.03)
                    self.slab(x,.162,3.227,.222,.244,BLANC)
                    self.slab(x,.154,3.259,.179,.079,AZUR)
                if k in (4,7):
                    self.slab(x,.152,3.128,.656,.862,0x27719b)
                    for j in range(5):self.slab(x,.138,3.042-j*.054,.49-.027*j,.021,PVC)
                    for j in range(3):
                        self.block(x+j*.134-.132,.122,3.322,.086,.013,.126,'paint',(BLEU,BLANC,0xe96528)[j])
            for i,x in enumerate(coords):
                self.block(x,.148,2.743,.093 if i%3 else .158,.159,2.406,'paint',BLANC)
            # The fascia continues into the ticket hall ceiling. Clip
            # drops behind the doors as well as over the threshold.
            self.cover(rectangle(-7.71,7.71,-.274,5.528),3.93)
            with self.local(0,-.284,0):self.nameplate()
            if not self.low:
                self.block(0,-.309,4.666,16.01,.087,.069,'iron',GRIS)
                for x in (-7.267,7.267):
                    self.tube((x,1.62,4.55),(x,1.62,5.99),.057,GRIS)
                    self.tube((x-.4,1.62,5.83),(x+.4,1.62,5.83),.065,GRIS)
                    for u in (-.299,.299):
                        self.block(x+u,1.62,5.936,.333,.173,.255,'paint',0x484846)
                        self.block(x+u,1.524,5.936,.282,.022,.206,'glass',PVC)


    def access(self):
        self.section('Parvis','Rampe PMR • escalier et mains courantes')
        for a,b,y,u in ((-5.88,12.41,21.08,24.49),(12.41,23.15,24.49,23.91)):
            self.surface((a,18.86),(b,18.86),(b,u),(a,y),'sport',.878,.03,dist=.519)
        # Landings share a plane with the doors and a return stair.
        # The asphalt lot is almost a metre below the ticket office.
        def ramp(a,b,y0,y1,lo,hi):
            grade=(hi-lo)/(b-a)
            self.prism([(a,.23),(b,.23),(b,hi),(a,lo)],y0,y1,'beton',1.,axis=1)
            self.floor(rectangle(a,b,y0,y1),lo-a*grade,grade,0,'Rampe de la piscine')
            for y in (y0+.039,y1-.039):
                self.beam((a,y,lo+.033),(b,y,hi+.033),.078,'iron',GRIS,.066)
        ramp(-3.65,9.97,17.22,18.86,.751,ENTRY)
        with self.local(-5.287,18.86,0,pi/2):
            ramp(0,1.92,-1.637,0,.751,.485)
        self.prism(rectangle(-5.287,-3.65,17.22,18.86),.216,.751,'beton')
        self.floor(rectangle(-5.287,-3.65,17.22,18.86),.751,name='Palier bas')
        self.prism(rectangle(9.97,13.43,14.265,18.86),.515,ENTRY,'beton')
        self.floor(rectangle(9.97,13.43,14.265,18.86),ENTRY,name='Entrée de la piscine')
        for i in range(6):
            y=18.86+i*.334
            z=ENTRY-.149*(i+1)
            self.prism(rectangle(9.97,13.43,y,y+.334),.351,z,'beton',.929)
            self.floor(rectangle(9.97,13.43,y,y+.334),z,name='Marches de la piscine')
            self.flat(9.99,13.41,y+.259,y+.323,z+.005,'paint',IVOIRE)
        for x in (10.13,13.27):
            def top(y):return 2.43-.446*max(0,min(2.004,y-18.86))
            for y in (18.71,19.86,20.86):
                self.tube((x,y,top(y)-1.12),(x,y,top(y)),.045,METAL)
            self.fil([(x,y,top(y)) for y in (18.48,18.86,20.86,21.21)],.061,GRIS)
        for a,b,y,z in ((-1.11,9.91,17.12,1.485),(13.51,20.29,18.82,1.49)):
            self.prism(rectangle(a,b,13.45,y),.51,z,'beton',.883)
            self.flat(a+.046,b-.046,14.28,y-.071,z+.006,'pelouse',1.05)
            self.block((a+b)/2,y,z-.012,b-a+.086,.151,.093,'beton',1.19)
            self.obstacle(a,b,13.45,y,.23,z,'Muret du parvis')
        if self.low:return
        # The lot markings follow the sloping public TIN.
        for x in (-5.342,-3.582):
            z=self.terrain(x,20.65)-.02
            self.lathe(x,20.65,[(z,.111),(z+.751,.084),(z+.79,.073)],'paint',PVC,10)
            for u in (.459,.63):
                self.lathe(x,20.65,[(z+u,.101),(z+u+.075,.101)],'paint',0x909ca4,10)
            self.obstacle(x-.102,x+.102,20.54,20.76,z,z+.79,'Borne')
        for x in (-2.72,.754,3.48,6.21,8.94):
            self.walk((x,19.16),(x,21.96+.183*x),.08,'paint',PVC,.047)
        self.walk((-2.77,19.17),(8.97,19.17),.083,'paint',PVC,.047)
        # Accessible bay and its upright sign.
        x,y=-1.42,21.11
        def mark(a,b):
            self.walk((x+a[0],y+a[1]),(x+b[0],y+b[1]),.086,'paint',BLANC,.053)
        wheel=[(.433*cos(t),.433*sin(t)) for t in span(-.061,pi*1.52,12)]
        for a,b in zip(wheel,wheel[1:]):mark(a,b)
        mark((.155,-.646),(.114,.077));mark((.114,.061),(-.376,.059))
        mark((-.376,.059),(-.579,.381));mark((.098,-.23),(-.228,-.203))
        mark((.122,-.77),(.221,-.75))
        x,y=-2.611,19.095
        self.tube((x,y,.52),(x,y,2.809),.061,METAL)
        for r,d,c in ((.274,.027,ALU),(.265,.041,0xc22328),(.209,.047,BLEU)):
            self.tube((x,y+d,2.538),(x,y+d+.017,2.538),r*2,c,'paint',24)
        self.beam((x-.158,y+.071,2.393),(x+.158,y+.071,2.682),.048,'paint',0xba2321,.058,ref=(0,1,0))
        self.block(x,y+.045,2.112,.427,.051,.23,'paint',PVC)
        self.block(x,y+.077,2.115,.17,.015,.17,'paint',BLEU)
        self.section('Parvis','Fleurs • arceaux et bicyclette')
        for x in (15.25,16.18,17.11,18.04,18.97,19.9):
            y=20.12
            z=self.terrain(x,y)
            self.fil([(x,y-.431,z-.11),(x,y-.431,z+.767),(x,y-.36,z+.84),
                      (x,y+.365,z+.84),(x,y+.431,z+.767),(x,y+.431,z-.146)],.048,METAL)
            self.obstacle(x-.041,x+.041,y-.445,y+.445,z-.158,z+.85,'Arceau à vélo')
        with self.local(16.307,20.11,self.terrain(16.307,20.11),pi/2):
            self.bike()
        for x,y in ((-4.58,16.259),(21.89,18.21),(21.89,20.94),(14.02,20.84)):
            self.planter(x,y)

    def bike(self):
        for x in (-.542,.516):
            z=self.terrain(x,0)+.341
            self.tube((x,-.074,z),(x,.074,z),.074,GRIS)
            for a,b in zip(span(0,tau,22),span(0,tau,22)[1:]):
                def p(t,r):return (x+r*cos(t),0,z+r*sin(t))
                self.tube(p(a,.319),p(b,.319),.048,0x292a28,'matte',6)
                self.tube(p(a,.291),p(b,.291),.016,GRIS,n=4)
                self.tube(p(a,.033),p(b,.289),.005,0x777f7c,n=4)
        l=(-.542,0,self.terrain(-.542,0)+.341)
        r=(.516,0,self.terrain(.516,0)+.341)
        crank=(-.116,0,.283)
        seat=(-.249,0,.812)
        bar=(.34,0,.732)
        self.fil([l,seat,crank,l],.036,0x164248,'paint')
        self.fil([seat,bar,crank],.048,0x1e514f,'paint')
        self.fil([r,bar,(.282,0,.919)],.035,0x1e514f,'paint')
        self.tube((.282,-.286,.919),(.282,.286,.919),.033,METAL)
        for side in (-1,1):
            self.tube(crank,(-.116,side*.084,.283+side*.151),.021,METAL)
            self.block(-.116,side*.12,.283+side*.151,.087,.108,.022,'paint',FONTE)

        # Baku's high-detail fittings are expressed in the bicycle frame.
        # Share the surveyed paving height, materials and existing draw groups.
        pieces=json.loads((Path(__file__).parent/'baku'/'bike_local.json').read_bytes())
        for piece in pieces['parts']:
            v=piece['verts']
            faces=piece['faces']
            self.put(list(zip(v[::3],v[1::3],v[2::3])),faces,
                     piece['lacMat'],int(piece['hex'],16),
                     smooth=range(len(faces)) if piece['smooth'] else ())

    def planter(self,x,y):
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.257,.434),(z+.513,.625),(z+.568,.603),(z+.568,.533),(z+.527,.517)],'beton',.89,12)
        self.obstacle(x-.503,x+.503,y-.489,y+.489,z-.25,z+.61,'Jardinière')
        self.flowers(x,y,z+.554,.478,round(573*x+143*y))
        rng=self.rng
        for i in range(20):
            a,r=rng.random()*tau,rng.uniform(.064,.491)
            h=z+.57+rng.uniform(.081,.384)-r*.16
            u,v=x+r*cos(a),y+r*sin(a)
            stem=(u,v,h)
            self.beam((x+.74*r*cos(a),y+.74*r*sin(a),z+.533),stem,.042,'matte',0x496b2e,.092)
            c=rng.choice((0xf5c027,0xe39914,0xffd535) if x<12 else (0xcb4192,0xf78dc8,0x764bac))
            self.lathe(u,v,[(h-.033,.018),(h+.011,.049),(h+.022,.028)],'matte',c,5)

    def bank(self):
        self.section('Berge','Roselière et barque le long du chemin du lac')
        # BD TOPO shoreline expressed in the pool frame. The reeds stand
        # just out in the water. Retain the gap opposite the deck return
        # visible in both the orthophoto and the town's lakeside view.
        rim=[(-51.3,-38.7),(-14.6,-34.),(-2.9,-34.),(25.1,-37.5),
             (34.8,-40.4),(41.9,-44.),(48.5,-49.3)]
        level=38.732-40
        rng=random.Random(328398)
        def edge(x):return float(np.interp(x,*zip(*rim)))
        def growth(x):return .85+.21*sin(x*.59)+.12*sin(2.42*x)+.12*cos(x*1.41)
        # A low, shaded base survives mip reduction across the water.
        for start,end in ((-38.4,-1.34),(1.6,42.85)):
            last=None
            for x in span(start,end,math.ceil((end-start)/(1.31 if self.low else .59))):
                y=edge(x);h=growth(x)*rng.uniform(.78,1.06)
                w=.74+.25*sin(x*.55)+rng.uniform(.11,.34)
                cut=[(x,y-w-.65,level-.24),(x,y-w-.18,level+.44*h),
                     (x,y-.45,level+.7*h),(x,y+.12,level+.32*h),(x,y+.23,level-.23)]
                if last:
                    for j in range(4):
                        k=(.28,.73,.96,.53,.27)
                        self.quad(last[j],cut[j],cut[j+1],last[j+1],'hedge',
                                  [(a,a*.98,a*.71) for a in (k[j],k[j],k[j+1],k[j+1])])
                last=cut
            if self.low:continue
            for x in np.arange(start,end,.088):
                y=edge(x)+rng.uniform(-1.78,-.2)
                h=growth(x)*rng.uniform(.61,1.31)
                a=rng.uniform(0,tau)
                shade=rng.uniform(.68,1.27)
                self.foliage(x,y,level-.156,.782,h+.25,a,.146,(shade,shade,.71*shade),3)
                if rng.random()<.54:
                    self.foliage(x,y,level-.12,.932,h*.97,a+1.55,-.161,(shade*.84,shade,.82*shade),0)
                # Curved individual blades break the silhouette at eye
                # level. Heavier, ripened heads stand above the leaves.
                for j in range(3):
                    a+=2.39996
                    u=cos(a);v=sin(a)
                    t=rng.uniform(.24,.718)
                    z=level+h*rng.uniform(.75,1.32)
                    b=(x-.024*v,y+.024*u,level-.117)
                    c=(x+.024*v,y-.024*u,level-.117)
                    tip=(x+u*t,y+v*t,z)
                    d=(x+u*t*.29+.017*v,y+v*t*.29-.017*u,lin(level,z,.79))
                    e=(d[0]-.034*v,d[1]+.034*u,d[2])
                    self.put([b,c,d,e,tip],[(0,1,2,3),(3,2,4)],'matte',
                             [tint(0x394122)]*2+[mod(0x85933c,shade)]*2+[mod(0xb7b369,shade)])
                if rng.random()<.087:
                    high=level+h*1.19
                    self.beam((x,y,level+.082),(x+.063,y,high),.013,'matte',0x657032)
                    self.beam((x+.063,y,high),(x+.092,y,high+.209),.044,'matte',0x68462a)
        # Small upturned hull with a red gunwale, by the gap. It ends
        # clear of the public path. No new walkable surface or route.
        with self.local(.08,-34.54,level+.343,.126):
            last=None
            for t in span(0,1,6 if self.low else 13):
                y=-3.257*t
                z=-.363*t-.111*sin(pi*t)
                w=.046+.57*(sin(t*2.21)**.72)
                h=.073+.307*sin(t*2.28)
                cut=[(w*f,y,z+h*g) for f,g in ((-1,-.143),(-1,0),(-.83,.56),
                     (-.51,.91),(0,1.),(.51,.91),(.83,.56),(1,0),(1,-.143))]
                if last:
                    for j in range(len(cut)-1):
                        self.quad(last[j],cut[j],cut[j+1],last[j+1],
                                  'paint',0x9a3930 if j in (0,7) else 0xe9e9df)
                else:self.panel3(cut,'paint',0xdfded3)
                last=cut
            self.panel3(last[::-1],'paint',0xc2b6a7)
            self.obstacle(-.57,.57,-3.22,-.044,-.557,.361,'Barque')


    def beaches(self):
        self.section('Plages','Mur de soutènement • garde-corps')
        # Recess on the lakeside between the two basins. Do not mask
        # the footpath at the foot of the wall or the bank vegetation.
        outline=[(-33.15,-29.8),(.8,-29.8),(.8,-24.65),(39.3,-24.65),
                 (39.3,-.08),(23.43,-.08),(23.43,0),(.04,0),(.04,-4.82),
                 (-14.94,-4.82),(-33.15,-4.82)]
        self.zone([(-33.7,-30.13),(1.2,-30.13),(1.2,-25.056),(39.76,-25.056),
                   (39.76,.49),(-.74,.49),(-.74,-4.38),(-33.7,-4.38)])
        self.prism(outline,-1.58,DECK-.087,'muret',.53,
                   vary=lambda x,y,z:.47 if z<0 else .87)
        self.prism(outline,DECK-.087,DECK,'beton',mod(0xffe6c6,1.12))
        self.floor(outline,DECK,name='Plages de la piscine',symbol='apron')
        for i,a in enumerate(outline):
            if i not in (0,1,2,3,4,9,10):continue
            b=outline[(i+1)%len(outline)]
            with self.edge(a,b) as length:
                self.fence(length)
                if i<3 and not self.low:self.retaining_wall(length)
        # Acid-washed concrete sawn in bays. Non-slip matting continues
        # all the way from the changing rooms to the ladder feet.
        if not self.low:
            for a,b,y0,y1 in ((-33.12,.77,-29.78,-4.845),(.81,39.28,-24.63,-.12)):
                for x in span(a,b,round((b-a)/3.2))[1:-1]:
                    self.flat(x,x+.016,y0,y1,DECK+.004,'matte',0x928770)
                for y in span(y0,y1,round((y1-y0)/3.21))[1:-1]:
                    self.flat(a,b,y,y+.016,DECK+.006,'matte',0x9a8d75)
        for a,b,c,d in ((-32.98,9.81,-10.07,-5.83),(.061,9.81,-5.83,-.065),
                        (9.81,31.53,-4.597,-.106),(7.096,9.81,-17.904,-10.07),
                        (-32.981,-28.826,-24.612,-20.71)):
            self.flat(a,b,c,d,DECK+.014,'beton',0x23beff)
        for x,y,angle in ((-13.62,-7.21,pi),(24.5,-21.48,0)):
            with self.local(x,y,0,angle):self.chair(x<0)
        if not self.low:
            self.section('Plages','Enrouleurs et matériel de baignade')
            # Spare boards and foam floats, kept by the small pool.
            for i,c in enumerate((0xe44842,0x2698d7,0xfbc62c,0x57b675,0xe14254)):
                self.tube((36.34+i*.124,-7,1.75),(36.53+i*.124,-5.43,1.753),.109,c,'matte')
            for i in range(3):
                self.block(37.63,-6.75,1.723+i*.06,.426,.771,.058,'matte',AZUR,.097)

    def retaining_wall(self,length):
        # Work in the wall plane. Darken the toe and the underside of
        # the projecting concrete cap, add panel joints and a few weeds.
        rng=random.Random(round(length*100))
        bays=span(0,length,math.ceil(length/2.63))
        for a,b in zip(bays,bays[1:]):
            shade=rng.uniform(.86,1.04)
            y=-.012
            for lo,hi,c,d in ((-1.28,-.48,.24,.48),(-.48,1.35,.48,.69),(1.35,1.58,.69,.34)):
                self.quad((a+.009,y,lo),(b-.009,y,lo),(b-.009,y,hi),(a+.009,y,hi),
                          'beton',[mod(0xc8c6b6,t*shade) for t in (c,c,d,d)])
            for x in span(a+.13,b-.13,6):
                if rng.random()<.23:continue
                v=rng.uniform(-.27,-.046)
                z=self.terrain(x,v)
                self.foliage(x,v,z-.135,rng.uniform(.34,.88),rng.uniform(.39,.89),
                             rng.uniform(-.52,.52),-.143,(.68,.78,.62),rng.choice((0,0,1,3)))

    def fence(self,length):
        self.obstacle(0,length,-.006,.109,-1.58,2.827,'Clôture de la piscine')
        self.pied(length/2,.055,DECK-.041,length,.209,.131,'beton',1.18)
        n=math.ceil(length/2.05)
        for x in span(0,length,n):
            self.pied(x,.051,DECK+.082,.054,.054,1.104,'paint',ALU)
        for h in (.172,1.157):
            self.pied(length/2,.05,DECK+h,length,.061,.043,'paint',ALU)
        if self.low:return
        # Round-topped painted balusters. Crossed faces read from the
        # lake and obliquely without a thousand shadowed cylinders.
        for x in span(0,length,n*14,False):
            self.slab(x,.048,2.349,.019,.976,0xc0c6c6,'paint',.81)
            self.quad((x,.039,1.86),(x,.058,1.86),(x,.058,2.84),(x,.039,2.84),'paint',GRIS)
        for x in span(.3,length-.3,n):
            if self.terrain(x,-.14)>1.21:continue
            self.block(x,-.014,.654,.085,.081,.133,'beton',.63)
            self.block(x,-.052,.634,.062,.015,.091,'matte',0x4d483b)
            self.slab(x,-.021,.287,.097,.642,0x595747,'matte')

    def basin(self,x,y,deep):
        title='Bassin sportif' if deep else 'Bassin d’apprentissage'
        self.section(title,'Margelles blanches et faïence bleue')
        with self.local(x,y):
            self.obstacle(-.28,25.28,-.272,12.772,1.39,RIM,'Bord du bassin',symbol='pool')
            self.prism(rectangle(-.275,25.275,-.275,12.775),DECK-.019,WATER-.006,'paint',0x238bb9)
            # A single indexed sheet per basin. The short and long axes
            # are identical in both, independent of geometry packing.
            self.quad((0,0,WATER),(25,0,WATER),(25,12.5,WATER),(0,12.5,WATER),
                      'bassin',0x179bc7 if deep else 0x4cbdd7,[(0,1),(1,1),(1,0),(0,0)])
            for a,b in (((-.295,0),(25.295,0)),((25,0),(25,12.5)),
                        ((25.295,12.5),(-.295,12.5)),((0,12.5),(0,0))):
                with self.edge(a,b) as length:
                    self.pied(length/2,-.146,DECK-.005,length,.291,RIM-DECK+.005,'paint',0xe8e5d7)
                    if self.low:continue
                    self.pied(length/2,-.287,DECK+.02,length,.019,.068,'paint',BLEU)
                    for t in span(0,length,round(length/.38))[1:-1]:
                        self.flat(t-.004,t+.004,-.288,-.002,RIM+.0025,'matte',0xb7b8b2)
            if deep:
                for i in range(6):
                    a=(i+.5)*(12.5/6)
                    self.pied(-.399,a,RIM-.151,.33,.352,.596,'paint',PVC,.031)
                    self.pied(-.389,a,RIM+.438,.578,.568,.089,'paint',BLEU,.038)
                    if not self.low:
                        self.pied(-.389,a,RIM+.525,.566,.557,.022,'paint',0x5498ba)
                        for s in (-1,1):
                            self.fil([(-.16,a+s*.211,2.28),(-.113,a+s*.211,2.03),(-.113,a,2.03)],.03)
                self.ladder(1.45,0,-1)
                self.ladder(23.95,12.5,1)
                self.roller(25.239,1)
            else:
                self.ladder(1.083,12.5,1)
                self.ladder(23.838,0,-1)
                self.roller(-.251,-1)
                if not self.low:
                    self.fil([(18,-.56,DECK),(18,-.56,2.48),(18,-.473,2.671),
                              (18,-.28,2.784),(18,.01,2.784),(18,.153,2.663)],.091,ALU,n=12)
                    self.block(18,.146,2.646,.32,.115,.069,'iron',ALU,.019)
                    self.lathe(18,-.56,[(DECK,.151),(DECK+.094,.09)],'iron',ALU,12)

    def roller(self,x,s):
        for y in (-.187,12.687):
            self.pied(x,y,RIM-.08,.353,.197,1.152,'paint',BLANC,.065)
            self.block(x,y,2.621,.423,.209,.636,'paint',PVC,.102,axis=1)
            if self.low:continue
            for u in (-1,1):
                self.tube((x+u*.094,y-.124,1.947),(x+u*.094,y+.124,1.947),.038,METAL,n=6)
        self.tube((x,-.21,2.556),(x,12.71,2.556),.288,ALU,n=16)
        self.tube((x,.14,2.556),(x,12.36,2.556),.586,0x1278c4,'paint',24)
        if self.low:return
        for y in (.16,2.76,9.74,12.34):
            self.tube((x,y-.031,2.556),(x,y+.031,2.556),.603,0x125999,'paint',18)
        self.beam((x-.237*s,.316,2.39),(x-.237*s,12.184,2.39),.057,'paint',0x0e639f,.092)

    def ladder(self,x,y,s):
        if self.low:return
        for dx in (-.291,.291):
            u=x+dx
            pts=[(u,y+s*.668,DECK)]
            for a in span(0,pi,9):
                pts.append((u,y+s*(.2+.468*cos(a)),2.238+.392*sin(a)))
            self.fil([*pts,(u,y-s*.268,WATER)],.047,ALU,n=9)
            self.lathe(u,y+s*.668,[(DECK+.012,.071),(DECK+.059,.05)],'iron',ALU,10)
        self.block(x,y-s*.268,WATER+.069,.579,.157,.046,'iron',GRIS)

    def chair(self,parasol):
        for u in (-1,1):
            self.fil([(u*.731,-.724,1.697),(u*.291,-.202,3.669),
                      (u*.291,.204,3.669),(u*.731,.83,1.697)],.049,PVC,'paint')
        self.block(0,.026,3.627,.712,.51,.107,'paint',BLANC)
        self.block(0,-.243,3.922,.589,.086,.546,'paint',PVC)
        if not self.low:
            for i in range(6):
                a=lin(.731,.291,(i+1)/7)
                y=lin(.83,.204,(i+1)/7)
                self.tube((-a,y,1.697+.281*(i+1)),(a,y,1.697+.281*(i+1)),.064,ALU)
            for s in (-1,1):
                self.fil([(s*.314,.21,3.638),(s*.314,.21,3.956),(s*.314,-.21,3.956)],.042,PVC,'paint')
                self.tube((s*.583,-.55,2.23),(s*.583,.656,2.23),.033)
        if not parasol:return
        self.tube((0,-.342,1.695),(0,-.342,5.015),.059)
        for i in range(10):
            a,b=(tau*i/10,tau*(i+1)/10)
            def p(t,r,h):return (r*cos(t),r*sin(t)-.342,h)
            c=(0x1a3695,0x2252c2)[i%2]
            self.panel3([(0,-.342,5.004),p(a,.596,4.914),p(b,.596,4.914)],'tissu',c)
            self.quad(p(a,.596,4.914),p(a,.989,4.743),p(b,.989,4.743),p(b,.596,4.914),'tissu',mod(c,.94))
            self.quad(p(a,.989,4.743),p(a,.989,4.681),p(b,.989,4.681),p(b,.989,4.743),'tissu',mod(c,.79))
            if not self.low:self.tube((0,-.342,4.924),p(a,.969,4.718),.019,METAL,n=5)
        self.lathe(0,-.342,[(4.984,.057),(5.057,.042)],'paint',PVC,8)


if __name__=='__main__':
    for lod in (False,True):
        Preau(lod)
        Piscine(lod)
