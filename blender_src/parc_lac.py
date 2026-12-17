"""Courts and campsite reception adjoining the lakeside préau.
Two measured OSM pitches share the IGN ground return. The courts run
along X. +Y follows the campground access lane towards its reception.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from lac import *

VERT=0x304b42
COBALT=0x2785b9

class Parc(Lac):
    def __init__(self,low):
        super().__init__('parc_lac',[992.95,40,-514.0],228,low)
        with self.house([329311,329312],*self.origin[::2],40,-60.9):
            self.courts()
            self.office()
            self.arrival()
            self.tables()
        self.finish("Camping du lac. Accueil et annexe BD TOPO 329311 et 329312, auvent LiDAR HD. Détails de l’accueil d’après les vues municipales. Courts OSM 222773659 et 222773779. Mobilier interprété.")

    def grillage(self,a,b):
        with self.edge(a,b) as length:
            n=math.ceil(length/(7.25 if self.low else 3.62))
            def base(x):return max(.118,self.terrain(x,0)+.03)
            for x in span(0,length,n):
                self.tube((x,0,base(x)-.178),(x,0,3.54),.069,VERT,'paint')
            self.beam((0,0,3.47),(length,0,3.47),.043,'paint',VERT)
            if not self.low:
                for i in range(n):
                    x=length*i/n;u=length*(i+1)/n
                    self.quad((x,0,base(x)),(u,0,base(u)),(u,0,3.456),(x,0,3.456),
                              'wire',0x71928b,[(x,0),(u,0),(u,3.37),(x,3.37)])
                if length>6:
                    for x,dx in ((0,1.8),(length,-1.8)):
                        self.tube((x+dx,0,.085),(x,0,2.658),.053,VERT,'paint')
            self.obstacle(0,length,-.031,.031,-.25,3.55,'Clôture des tennis')

    def courts(self):
        self.section('Tennis','Deux courts extérieurs • clôtures et accès')
        x0,x1,y0,y1=-69.54,-30.97,24.91,61.05
        self.zone(rectangle(x0-.37,x1+.28,y0-.51,y1+.37))
        for a,b in (((x0,y0),(x0,y1)),((x0,y1),(x1,y1)),((x1,y1),(x1,y0)),
                    ((x0,y0),(-35.42,y0)),((-33.92,y0),(x1,y0))):
            self.grillage(a,b)
        # One open leaf facing the public apron. No collision edge across
        # the gate. Short posts along the gap keep the opening legible.
        self.pied(-34.67,y0,2.23,1.55,.069,.077,'paint',VERT)
        self.block(-34.67,y0,2.55,1.381,.065,.394,'paint',VERT)
        self.sign_text('TENNIS',-34.67,y0-.036,2.55,.98,.193,BLANC,'paint')
        level=.214
        self.surface((-35.61,20.21),(-33.73,20.21),(-33.73,24.91),(-35.61,24.91),
                     'sport',1.06,.029,flat=lambda x,y:level+.14*(y-y0))
        self.floor(rectangle(-35.61,-33.73,23.91,y0),level-.14*y0,0,.14,'Seuil des tennis')
        # Court floors are flat inside the runback. Feather the outer
        # strip to the slightly high ground samples below the poplars.
        for i,(a,b,cy) in enumerate(((24.91,43.67,34.15),(43.67,61.05,52.13))):
            self.section('Tennis',f'Court {i+1} • doubles et filet')
            self.prism(rectangle(x0,x1,a,b),-.374,level-.012,'beton',.722)
            self.surface((x0,a),(x1,a),(x1,b),(x0,b),'sport',(1.29,.50,.327),delta=.021,
                         flat=lambda x,y:level,dist=2.312,seed=i+2)
            self.floor(rectangle(x0,x1,a,b),level,name='Court de tennis',symbol='court')
            with self.local(-50.35,cy,level):
                # Full-size doubles, singles and service boxes in metres.
                white=0xeee7d7
                self.flat(-11.89,11.89,-5.489,5.489,.009,'sport',(1.54,.566,.354))
                for s in (-1,1):
                    self.flat(11.844*s-.04,11.844*s+.04,-5.485,5.485,.016,'matte',white)
                    self.flat(11.752*s-.051,11.752*s+.051,-.027,.027,.016,'matte',white)
                    for w in (4.09,5.46):
                        self.flat(-11.802,11.802,w*s-.025,w*s+.025,.016,'matte',white)
                    self.flat(6.375*s-.025,6.375*s+.025,-4.062,4.062,.016,'matte',white)
                    self.lathe(0,s*6.399,[(0,.049),(1.095,.049),(1.106,.037)],'paint',VERT,9)
                self.flat(-6.348,6.348,-.025,.025,.016,'matte',white)
                self.obstacle(-.055,.055,-6.45,6.45,0,1.08,'Filet')
                def net(y):return .914+.156*(y/6.399)**2
                t=span(-6.399,6.399,4 if self.low else 22)
                for c,d in zip(t,t[1:]):
                    self.quad((0,c,net(c)-.053),(0,d,net(d)-.053),(0,d,net(d)),(0,c,net(c)),'matte',white)
                    if not self.low:
                        self.quad((0,c,.037),(0,d,.037),(0,d,net(d)-.044),(0,c,net(c)-.044),
                                  'wire',0x282e2d,[(c*1.41,0),(d*1.41,0),(d*1.41,1.44),(c*1.41,1.44)])
                self.block(0,0,.462,.021,.054,.913,'matte',white)
            if not self.low:
                for x in (-65.21,-60.61,-56.07,-51.67,-47.17,-42.68,-38.11,-33.68):
                    self.flat(x,x+.011,a+.13,b-.12,level+.012,'matte',0x944e36)
                self.bench(-49.94,b-.86,level,0,False)
        self.section('Tennis','Banc et corbeille du chemin')
        self.bench(-48.751,23.206,self.terrain(-48.751,23.206),0)
        self.bin(-46.71,23.32)

    def bench(self,x,y,z,angle,back=True):
        with self.local(x,y,z,angle):
            self.obstacle(-.96,.96,-.229,.229,-.18,.79 if back else .47,'Banc')
            for s in (-1,1):
                self.pied(s*.691,0,-.139,.148,.428,.52,'beton',.792,.031)
                if back:self.beam((s*.69,.187,.251),(s*.69,.259,.831),.057,'paint',VERT)
            for i in range(3):
                self.beam((-.938,(i-1)*.142,.429),(.938,(i-1)*.142,.429),.133,'oak',1.,.092)
            if back:
                self.beam((-.939,.207,.719),(.939,.207,.719),.058,'oak',.947,.164)

    def bin(self,x,y):
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.079,.201),(z+.75,.238),(z+.78,.256),(z+.814,.232),
                        (z+.814,.181),(z+.598,.176)],'paint',VERT,14)
        self.obstacle(x-.186,x+.186,y-.18,y+.18,z-.05,z+.81,'Corbeille')
        if self.low:return
        for a in span(0,tau,13,False):
            self.beam((x+.214*cos(a),y+.214*sin(a),z+.083),
                      (x+.241*cos(a),y+.241*sin(a),z+.705),.048,'oak',.918,.037)
        self.lathe(x,y,[(z+.678,.182),(z+.688,.182)],'matte',0x181917,12)

    def tables(self):
        self.section('Lac','Aire de pique-nique à l’ombre')
        # Cluster visible in the orthophoto just beyond the south gable.
        for x,y,a in ((31.52,-8.51,.05),(34.18,-10.51,.98),(36.97,-11.52,-.72),
                      (37.56,-8.05,.21),(39.84,-5.46,-.24),(40.33,-10.27,.62)):
            z=self.terrain(x,y)
            with self.local(x,y,z,a):
                self.obstacle(-.989,.989,-.839,.839,-.16,.767,'Table de pique-nique')
                if self.low:
                    self.pied(0,0,.68,2,.75,.095,'oak',1.)
                    for s in (-1,1):
                        self.pied(0,s*.715,.39,2,.311,.082,'oak',.93)
                        self.pied(s*.61,0,-.16,.11,.785,.85,'oak',.8)
                    continue
                for i in range(5):
                    self.beam((-1,(i-2)*.154,.756),(1,(i-2)*.154,.756),.144,'oak',.994,.055)
                for s in (-1,1):
                    for y0 in (.638,.799):
                        self.beam((-1,s*y0,.448),(1,s*y0,.448),.151,'oak',.92,.057)
                    self.beam((s*.629,-.854,.379),(s*.629,.854,.379),.097,'oak',.733,.103)
                    for k in (-1,1):
                        self.beam((s*.629,k*.496,-.168),(s*.629,k*.13,.753),.112,'oak',.825,.10)
                        if not self.low:
                            self.tube((s*.55,k*.284,.384),(s*.705,k*.284,.384),.032,GRIS,n=6)
        self.bin(30.316,-6.72)

    def office(self):
        self.section('Camping','Accueil • kiosque et loge')
        self.zone(rectangle(-24.63,-10.65,28.46,38.153))
        self.zone(rectangle(-24.66,-8.07,18.55,28.46))
        self.zone(rectangle(-31.47,-28.41,18.55,28.46))
        self.obstacle(-24.34,-12.15,29.36,36.69,-.26,3.38,'Accueil du camping')
        self.prism(rectangle(-24.34,-12.15,29.36,36.69),-.278,3.041,'crepi')
        self.prism(rectangle(-25.26,-11.88,28.41,37.32),-.316,.198,'beton',.934)
        self.floor(rectangle(-25.26,-11.88,28.41,37.32),.198,name='Trottoir du camping')
        # Measured mono-pitch, 5 cm per metre, with a large white fascia.
        r=rectangle(-25.59,-10.72,28.51,38.06)
        self.prism(r,1.486,1.867,'crepi',1.,skew=.05)
        self.prism(rectangle(-25.633,-10.676,28.47,38.1),1.866,1.953,'tray',.378,skew=.05)
        self.cover(rectangle(-25.59,-10.72,28.51,38.06),2.892)
        self.pied(-15,33.05,3.44,.591,.565,1.116,'crepi',.759)
        self.pied(-15,33.05,4.562,.664,.646,.139,'beton',.72)
        self.pied(-15,33.05,4.693,.277,.243,.19,'iron',METAL)
        # Recessed west-facing shutter and hard-wearing service counter.
        self.block(-24.391,31.658,1.749,.143,2.411,1.43,'paint',0x60443c)
        self.block(-24.612,31.658,1.004,.604,2.72,.094,'beton',1.)
        self.block(-24.411,31.658,2.533,.205,2.751,.178,'paint',PVC)
        self.block(-24.386,34.422,1.78,.106,1.361,.92,'glass',0x99a6ae)
        self.block(-21.11,29.298,1.569,1.807,.147,1.733,'paint',0xc6cecc)
        self.block(-23.037,29.291,.519,2.61,.156,.892,'paint',COBALT)
        self.sign_text('A C C U E I L',-22.628,29.34,2.628,2.19,.18,0x263336,'paint')
        if not self.low:
            for z in span(1.13,2.394,23):
                self.block(-24.465,31.657,z,.017,2.383,.018,'paint',0x412e2a)
            for z in span(.819,2.329,24):
                self.block(-21.112,29.217,z,1.789,.022,.021,'paint',0xa8acab)
            for x,y,z,c in ((-24.174,29.28,2.702,0xb73835),(-23.964,29.28,2.089,0x147058),
                            (-23.931,29.28,1.548,GRIS),(-23.572,29.28,1.49,0x298f7a)):
                self.block(x,y,z,.281,.189,.276,'paint',c)
                self.slab(x,y-.099,z,.172,.037,BLANC)
            for x in (-25.02,-19.11,-12.963):
                self.lathe(x,28.95,[(2.852,.177),(2.889,.215),(2.944,.196)],'paint',BLANC,12)
            self.tube((-12.221,36.774,.01),(-12.221,36.774,3.371),.093,GRIS)
            for y in (30.92,34.75):
                self.block(-12.113,y,1.683,.178,2.188,1.438,'glass',0x405456)
                self.block(-12.014,y,1.683,.07,.113,1.478,'paint',BLANC)
                self.block(-12.063,y,.937,.239,2.251,.071,'beton',1.)
        # Adjacent small pavilion is largely hidden by canopy returns.
        self.obstacle(-14.511,-9.41,21.5,27.39,-.339,4.51,'Annexe du camping')
        self.prism(rectangle(-14.511,-9.41,21.5,27.39),-.339,3.064,'crepi',.884)
        self.prism([(21.265,3.012),(24.445,4.522),(27.625,3.012)],-14.724,-9.193,'slate',.83,axis=0)
        self.block(-14.539,24.2,1.452,.097,1.096,2.189,'paint',0x688181)
        for x in (-13.176,-10.488):
            self.block(x,21.431,2.18,1.027,.149,.689,'glass',0x486367)
            self.block(x,21.391,1.832,1.186,.218,.088,'paint',BLANC)
        self.hedge((-9.403,20.216),(-16.893,20.216),.061,1.96,1.327)
        self.hedge((-15.345,20.407),(-15.345,26.739),.085,1.91,1.227)

    def floral(self,x,y,blue):
        self.flowers(x,y,self.terrain(x,y)+.574,.386,round(y*319))
        z=self.terrain(x,y)
        self.lathe(x,y,[(z-.062,.318),(z+.562,.334),(z+.591,.359),
                        (z+.617,.318),(z+.567,.286)],'paint' if blue else 'beton',COBALT if blue else 1.,14)
        self.obstacle(x-.286,x+.286,y-.301,y+.301,z-.06,z+.71,'Bac à fleurs')
        if self.low:return
        for i in range(23):
            a=self.rng.uniform(0,tau)
            r=self.rng.uniform(.09,.518)
            h=z+.567+self.rng.uniform(.255,.576)-r*1.03
            u,v=x+r*cos(a),y+r*sin(a)
            self.beam((x+.167*cos(a),y+.167*sin(a),z+.572),(u,v,h),.097,'matte',0x437039,.076)
            c=self.rng.choice((0xffb5c2,0xce438d,0xc52926) if blue else (0xe772bf,0xb73b84,0x9656bd))
            self.lathe(u,v,[(h-.04,.035),(h,.092),(h+.035,.043)],'matte',c,6)

    def arrival(self):
        self.section('Camping','Muret • portillon et panneau d’accueil')
        # Original Camping du Lac access way remains open between the
        # sliding gates. Never place a physical boom across the route.
        for a,b,y in ((-31.2,-28.692,21.34),(-24.54,-20.56,21.34)):
            self.pied((a+b)/2,y,-.211,b-a,.217,.384,'beton')
            self.obstacle(a,b,y-.145,y+.145,-.31,1.16,'Portillon')
            for x in span(a,b,math.ceil((b-a)/(.51 if self.low else .117))):
                self.block(x,y,.617,.047,.051,1.19,'paint',PVC)
            for h in (.151,1.196):
                self.block((a+b)*.5,y,h,b-a,.071,.061,'paint',BLANC)
        self.block(-29.532,21.172,.941,1.721,.314,1.961,'paint',COBALT,.043)
        self.block(-29.532,20.97,1.092,.996,.128,1.241,'iron',GRIS,.026)
        self.slab(-29.536,20.894,1.096,.918,1.174,PVC)
        self.slab(-29.536,20.887,1.51,.774,.207,0x237385)
        self.sign_text('CAMPING',-29.536,20.88,1.505,.603,.122,BLANC,'paint')
        if not self.low:
            for j in range(9):
                self.slab(-29.52,20.873,1.33-j*.059,.758-.062*(j%3),.015,0x596562)
            self.slab(-29.529,20.863,.666,.471,.173,0xe1bb58)
        self.obstacle(-30.4,-28.662,20.896,21.342,-.11,1.92,'Information du camping')
        self.surface((-24.95,21.59),(-18.91,21.59),(-18.91,28.53),(-24.95,28.53),
                     'sport',.79,.042,dist=.59)
        self.pied(-18.611,25.279,-.21,.231,8.05,1.224,'crepi')
        self.block(-18.611,25.279,1.057,.326,8.188,.095,'beton',.87)
        self.obstacle(-18.74,-18.48,21.23,29.33,-.28,1.12,'Muret')
        for i,y in enumerate((22.82,24.47,26.12,27.775)):
            self.floral(-19.563,y,i%2==1)
        self.tube((-19.19,24.634,.025),(-19.19,24.634,6.887),.069)
        self.tube((-19.19,24.634,6.829),(-19.19,24.634,6.926),.105)
        # Four nose-in spaces are visible immediately beside the path.
        for y in (-7.4,11.86):
            z=self.terrain(-32.685,y)
            self.pied(-32.685,y,z-.122,.161,.161,.808,'oak',.86,.023)
            self.obstacle(-32.767,-32.6,y-.08,y+.08,z-.15,z+.731,'Borne')
        self.bin(-30.063,17.432)
        self.section('Accès','Panneau d’entrée et bornes')
        if not self.low:
            for x in (-30.755,-29.929):
                self.tube((x,25.762,-.184),(x,25.762,1.62),.068,VERT,'paint')
            self.block(-30.34,25.762,1.34,1.233,.087,.982,'oak',.935)
            self.slab(-30.34,25.709,1.34,1.066,.791,0xd1d2b3)
            for j in range(3):
                self.slab(-30.34,25.691,1.53-j*.21,.976-j*.06,.102,(VERT,COBALT,0x8c6541)[j])

if __name__=='__main__':
    for lod in (False,True):Parc(lod)
