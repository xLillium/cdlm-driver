"""Avenue des Mistrais. Surveyed roadside objects and the school approaches.

The absolute heights below are in metres NGF. The school, gymnasium, road
generator and this file all share the A frame along the administration block.
Run scripts/plateau_site.py first to sample the final ground triangles.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from pavillon import *
from landmarks_school_site import A,F
import bisect
VERT=0x284637
GRILLE=0x334a3e
ACIER=0x9ca5a3
BLANC=0xeeeede
BLEU=0x234d88
ECARLATE=0xba2724
FONCE=0x202c2e
ENCRE=0x26373e
CREME=0xfff9ef

class Avenue(Quartier):
    def pole(self,x,y,h=2.468,r=.037,c=ACIER,mat='iron'):
        z=self.terrain(x,y)-.015
        self.lathe(x,y,[(z-.324,r*1.29),(z+.18,r*1.16),(z+h,r)],mat,c,8)
        self.obstacle(x-r,x+r,y-r,y+r,z-.274,z+h,'Mât')
        return z
    def grille(self,path,h=1.842,c=GRILLE,plinth=.138,spacing=2.52,offset=.0):
        """Keep wire surfaces in the survey plane. Use a constant rail
        rake per welded panel and the grade of the two actual posts."""
        for l,(a,b) in enumerate(zip(path,path[1:])):
            with self.edge(a,b) as length:
                count=max(1,round(length/spacing));d=length/count
                Z=[self.terrain(i*d,0)+offset for i in range(count+1)]
                for i,z in enumerate(Z):
                    t=i*d
                    if i==0 and l:continue
                    self.block(t,0,z+h*.5-.079,.058,.068,h+.257,'paint',c)
                    if not self.low:
                        self.block(t,0,z+h+.067,.071,.074,.048,'paint',mod(c,.68),ch=.006)
                        for u in (.171,h*.47,h-.095):self.block(t,.018,z+u,.071,.066,.049,'iron',mod(c,1.173))
                for i in range(count):
                    x=i*d;u=x+d;z=Z[i];t=Z[i+1]
                    if plinth:
                        self.prism([(x,z-.32),(u,t-.32),(u,t+plinth),(x,z+plinth)],-.065,.065,'beton',.923,1)
                    self.beam((x,0,z+h),(u,0,t+h),.019,'iron',c)
                    if self.low:continue
                    k=plinth+.046
                    self.beam((x,0,z+k),(u,0,t+k),.021,'iron',c)
                    for j in (k+.117,h-.113):
                        self.beam((x,.025,z+j),(u,.025,t+j),.016,'iron',c)
                    # Long views down the road silhouette these welded panels.
                    # Fine wire planes stay legible in both directions. Each
                    # rake is relative to its neighbouring posts.
                    colour=mod(c,.785)
                    count_v=round(d/.067)
                    for n in range(1,count_v):
                        p=n/count_v
                        a=x+d*p;b=z+(t-z)*p
                        P=[(a-.0058,0,b+k),(a+.0058,0,b+k),(a+.0058,0,b+h),(a-.0058,0,b+h)]
                        self.put(P+P,[(0,1,2,3),(7,6,5,4)],'paint',colour)
                    count_h=max(3,round((h-k)/.149))
                    for n in range(1,count_h):
                        m=k+(h-k)*n/count_h
                        P=[(x,.004,z+m),(u,.004,t+m),(u,.004,t+m+.011),(x,.004,z+m+.011)]
                        self.put(P+P,[(0,1,2,3),(7,6,5,4)],'paint',c)
                # Several panels can share a contact span.
                self.obstacle(0,length,-.048,.048,min(Z)-.238,max(Z)+h,'Grillage')
    def portail(self,a,b,h=2.046,c=VERT,rails=True,track=False):
        with self.edge(a,b) as length:
            z=max(self.terrain(0,0),self.terrain(length,0))+.037
            self.obstacle(0,length,-.061,.061,z-.144,z+h,'Portail')
            for x in (0,length):
                self.block(x,0,z+h*.5-.027,.151,.152,h+.472,'paint',c,ch=.01)
                if self.low:continue
                self.block(x,0,z+h+.203,.176,.163,.032,'paint',mod(c,.651))
                for i in (.254,h-.25):
                    self.block(x,0,z+i,.174,.198,.136,'iron',mod(c,.84),ch=.017,axis=0)
                    self.block(x,-.103,z+i,.031,.023,.032,'iron',ACIER)
            if track:self.block(length*.5,-.06,z-.036,length+.153,.094,.048,'iron',0x685f51)
            for x in (.141,length-.141):
                self.block(x,0,z+h*.5,.087,.081,h,'paint',c)
            for i in (.074,h-.069):
                self.block(length*.5,0,z+i,length-.196,.098,.142,'paint',c)
            if not self.low and rails:
                n=max(1,round((length-.402)/.145))
                for j in range(n):
                    x=.203+(j+.5)*(length-.407)/n
                    self.block(x,0,z+h*.5,.028,.041,h-.229,'paint',mod(c,.946))
                self.block(.172,.033,z+1.031,.127,.106,.258,'paint',c,ch=.014,axis=1)
                self.block(.192,.093,z+1.122,.194,.058,.027,'iron',ACIER)
                if track:
                    self.block(length-.137,.066,z+.224,.262,.275,.48,'iron',0x3c4748,ch=.024)
    def panneau(self,x,y,z,w,h,bg=BLEU,edge=BLANC,r=.04):
        self.block(x,y,z,w,.049,h,'paint',edge,ch=r,axis=1)
        if self.low:return
        self.block(x,y-.025,z,w-.027,.013,h-.029,'paint',bg,ch=max(.002,r-.011),axis=1)
        self.block(x,y+.019,z,w-.008,.018,h-.011,'iron',0x767c7b,ch=r,axis=1)
        if w>.337:
            for t in (z-.313*h,z+.313*h):self.block(x,y+.044,t,w*.913,.041,.045,'iron',ACIER)
    def disk(self,x,y,z,r,c):
        if self.low:return
        n=32
        self.panel3([(x+r*cos(tau*i/n),y,z+r*sin(tau*i/n)) for i in range(n)],'paint',c)
    def interdit(self,x,y,angle,h=2.225,kind='park',pole=True,sauf='',radius=.279):
        z=self.pole(x,y,h+.104) if pole else self.terrain(x,y)
        with self.local(x,y,z+h,angle):
            r=radius
            self.beam((0,-.071,0),(0,-.023,0),2*r,'iron',0xa3a5a4,sides=24)
            if self.low:return
            self.disk(0,-.073,0,r*.991,BLANC)
            self.disk(0,-.077,0,r*.943,ECARLATE)
            if kind=='entry':self.slab(0,-.08,0,r*1.369,r*.375,BLANC,'paint')
            else:
                self.disk(0,-.08,0,r*.742,BLEU)
                for s in ([1,-1] if kind=='stop' else [1]):
                    d=r*.095
                    a=r*.541
                    self.panel3([(-a-d,-.082,(a-d)*s),(-a+d,-.082,(a+d)*s),
                                 (a+d,-.082,(-a+d)*s),(a-d,-.082,(-a-d)*s)],'paint',ECARLATE)
            if sauf:
                self.panneau(0,-.07,-r-.143,.498,.19,BLANC,ENCRE,.024)
                self.lettering(sauf,0,-.105,-r-.139,.36,.078,ENCRE)
            self.block(0,.011,0,.118,.053,.31,'iron',0x858985)
    def passage(self,x,y,angle):
        z=self.pole(x,y,3.349,r=.045)
        with self.local(x,y,z,angle):
            for i in (0,1):
                h=2.208+.639*i
                self.panneau(0,-.078,h,.612,.612)
                if self.low:continue
                self.panel3([(-.264,-.112,h-.207),(.264,-.112,h-.207),(0,-.112,h+.244)],'paint',BLANC)
                if i:
                    pts=[(-.228,-.159),(-.137,-.154),(-.072,-.086),(.072,-.086),(.131,-.154),(.222,-.158),(.207,-.18),(-.217,-.18)]
                    self.panel3([(u,-.118,h+w) for u,w in pts],'paint',FONCE)
                else:
                    for j in (-2,-1,0,1,2):self.slab(j*.076,-.117,h-.167,.048,.036,FONCE)
                    self.disk(.032,-.118,h+.064,.03,FONCE)
                    for pts in [[(.021,.026),(-.017,-.059),(-.089,-.125)],[(-.021,-.047),(.043,-.063),(.067,-.134)],
                                [(-.073,-.032),(-.045,.011),(.009,.001),(.044,-.035),(.094,-.046)]]:
                        self.curve([(u,h+v) for u,v in pts],-.122,.026,FONCE)
    def lampe(self,x,y,ang=0,h=8.146):
        z=self.terrain(x,y)
        self.obstacle(x-.078,x+.078,y-.078,y+.078,z-.211,z+h,'Candélabre')
        with self.local(x,y,z,ang):
            self.lathe(0,0,[(-.291,.107),(.212,.103),(1.397,.088),(h-1.446,.051)],'iron',0x9a9e99,10)
            r=1.4
            arc=[(0,-r*(1-cos(t)),h-1.446+r*sin(t)) for t in span(0,1.389,9)]
            for a,b in zip(arc,arc[1:]):self.beam(a,b,.094,'iron',0x9a9e99,sides=7)
            self.beam(arc[-1],(0,-2.131,h+.134),.084,'iron',0xb0afab,sides=7)
            self.block(0,-2.267,h+.123,.318,.812,.126,'paint',0x656c69,ch=.064)
            if self.low:return
            self.block(0,-2.283,h+.051,.264,.578,.045,'lampes',0xe8e5ce,ch=.052)
            self.block(0,-2.162,h+.2,.225,.533,.055,'paint',0x888884,ch=.041)
            self.block(0,-.082,.761,.096,.008,.342,'iron',0x777e7a,ch=.039,axis=1)
            self.block(0,-.093,1.973,.063,.01,.093,'paint',0x47483c)

def sculpture(S):
    """Asymmetric white profiles and dark sphere behind the west gate.
    Airborne returns fix the footprint, base and top. The wave shape between
    those levels and rear depth are reconstructed from the visible outlines.
    """
    S.section('02 · Parvis','Sculpture de l’angle Racan')
    x,y=-62.043,1.581
    z=S.terrain(x,y)
    with S.local(x,y,z,pi-.014):
        S.lathe(0,0,[(-.29,1.15),(.298,1.15),(.306,1.192),(.355,1.192),(.374,1.166)],'matte',0x222528,34)
        S.obstacle(-1.12,1.12,-.976,.976,-.229,.394,'Socle')
        S.obstacle(-.692,.692,-.259,.25,.31,6.574,'Sculpture')
        for s in (-1,1):
            # Handle waist and circular seat separately. Controls describe
            # the outer edge, from the base to the upper cut.
            controls=[(.356,.692), (1.605,.698), (1.98,.61), (2.31,.469),
                      (2.574,.53),(2.901,.674),(3.185,.712),(3.409,.69),
                      (3.625,.566),(3.941,.453),(4.349,.417)]
            if s<0:controls.extend([(4.917,.53),(5.473,.427),(5.834,.391),(6.072,.461),(6.231,.602),(6.307,.782),(6.757,.782)])
            else:controls.extend([(4.652,.463),(4.981,.412),(5.182,.272),(5.314,.116)])
            top=6.548 if s<0 else 5.312
            ring=[(.095,.356),(.096,2.722)]
            for t in span(-1.348,1.348,8 if S.low else 22):
                ring.append((.478*cos(t),3.181+.456*sin(t)))
            ring.append((.096,top))
            # Endpoint tangents give a smooth undulating edge in profile.
            outline=[]
            for j,(a,b) in enumerate(zip(controls,controls[1:])):
                za,xa=a;zb,xb=b
                p=controls[max(0,j-1)];q=controls[min(len(controls)-1,j+2)]
                ta=(xb-p[1])/(zb-p[0]);tb=(q[1]-xa)/(q[0]-za)
                for k in range(1 if S.low else 5):
                    t=k/(1 if S.low else 5);w=1-t
                    u=xa*w*w*(1+2*t)+xb*t*t*(3-2*t)+(ta*w-tb*t)*w*t*(zb-za)
                    outline.append((u,lin(za,zb,t)))
            outline.append(controls[-1][::-1])
            ring.extend(outline[::-1])
            S.prism([(s*abs(u),v) for u,v in ring],-.171,.171,'crepi',0xf3f3ec,1)
            if not S.low:
                for p,q in zip(outline[1:],outline[2:]):
                    S.beam((s*p[0],-.17,p[1]),(s*q[0],-.17,q[1]),.014,'beton',.918)
        S.beam((0,0,2.626),(0,0,3.8),.049,'iron',0x2a2926,sides=8)
        S.lathe(0,0,[(3.181+.467*sin(t),.469*cos(t)) for t in span(-1.513,1.513,9 if S.low else 23)],
                'iron',0x181a1e,n=12 if S.low else 32)

def signaletique(S):
    S.section('03 · Repères','Arrêt Collège · poteau et horaires')
    # Printed faces turn towards the public footway. No fabricated timetable.
    x,y=-18.821,6.177
    h=S.pole(x,y,2.729,.052)
    with S.local(x,y,h,pi):
        S.panneau(0,-.071,2.417,.606,.571,0x283c62,0x283449)
        S.panneau(.055,-.065,1.409,.354,.758,BLANC,ACIER)
        if not S.low:
            S.slab(0,-.108,2.584,.511,.163,BLANC,'paint')
            S.lettering('Rémi',.045,-.112,2.591,.254,.096,0x3e5962)
            S.lettering('Collège',0,-.108,2.287,.444,.087,BLANC)
            S.slab(-.132,-.111,2.589,.049,.097,0x78a496)
            S.slab(-.205,-.111,2.589,.034,.098,0xc9663b)
            S.slab(.055,-.102,1.667,.299,.096,BLEU)
            for i in range(12):S.slab(.056,-.102,1.107+.041*i,.253,.007,0x999f9a)
    # Direction finger at the northern branch of Rue Andrée Colson.
    x,y=-61.51,19.614;h=S.pole(x,y,2.591,.044)
    with S.local(x,y,h,-pi/2+.033):
        S.panneau(0,-.073,2.389,.729,.344,0x263e62,BLANC)
        S.panneau(0,-.076,1.967,2.088,.38,BLANC,0x303536,.056)
        if not S.low:
            S.lettering('RUE',0,-.109,2.457,.216,.082,BLANC)
            S.lettering('Andrée COLSON',0,-.108,2.316,.556,.085,BLANC)
            S.lettering('Salle INOX',.445,-.111,2.038,.759,.093,FONCE)
            S.lettering('Gendarmerie',.453,-.11,1.897,.792,.094,FONCE)
            S.lettering('INOX',-.301,-.112,2.051,.275,.071,ENCRE)
            S.curve([(-.759,2.028),(-.859,1.949),(-.754,1.879)],-.116,.021,FONCE)
            S.slab(-.764,-.115,1.949,.197,.025,FONCE)
    # Double panels around each raised crossing. The associated traffic
    # controls retain their OSM node ids and positions in the driving graph.
    S.passage(-46.789,20.051,pi/2+.038)
    S.passage(-53.707,11.507,-pi/2+.023)
    S.passage(23.621,20.057,pi/2+.018)
    S.passage(14.979,12.611,-pi/2+.018)
    S.interdit(-60.466,5.632,pi,2.421,'entry',True,'SAUF BUS',.319)
    S.interdit(-56.391,5.274,pi,1.342,'park',False,radius=.238)
    S.interdit(-28.639,5.323,pi,1.309,'park',False,radius=.239)
    S.interdit(3.564,5.494,pi,1.218,'park',False,radius=.214)
    S.interdit(25.274,5.921,pi,1.299,'stop',True,'SAUF TAXIS',.287)
    x,y=27.533,5.911;z=S.pole(x,y,1.362)
    with S.local(x,y,z,pi):
        S.panneau(0,-.042,1.111,.536,.497,BLEU)
        S.lettering('TAXIS',0,-.081,1.119,.439,.128,BLANC)
    S.interdit(-28.018,26.873,0,2.207,'park',True,radius=.286)
    S.interdit(-34.275,26.728,0,2.255,'park',True,radius=.281)
    S.section('03 · Repères','Mâts cintrés et avaloirs')
    for x,y in [(-45.031,18.994),(-9.942,19.857),(22.371,21.127),(49.701,22.214),(78.24,28.234)]:
        S.lampe(x,y,.031 if x<35 else .137,8.086)
    if S.low:return
    for x,y in [(-35.55,12.338),(-3.676,12.854),(7.011,19.888),(-45.189,18.733),(29.899,20.583)]:
        z=S.terrain(x,y)
        with S.local(x,y,z,.021):
            S.block(0,0,.009,.65,.417,.027,'iron',0x564f42,.022)
            for j in range(11):S.block(j*.055-.271,0,.025,.025,.381,.012,'iron',0x23221d)
    for x,y in [(19.196,19.768),(20.881,20.795),(-63.639,15.423),(8.232,9.233),(3.815,11.677)]:
        z=S.terrain(x,y)+.015
        S.lathe(x,y,[(z-.047,.366),(z,.366),(z+.007,.323),(z+.012,.316)],'iron',0x554e45,n=26)
        for k in range(-2,3):
            q=math.sqrt(.303**2-(k*.101)**2)
            S.block(x+k*.101,y,z+.015,.014,2*q,.008,'iron',0x312f29)
            S.block(x,y+k*.101,z+.016,2*q,.014,.008,'iron',0x312f29)

def marronnier(S,x,y,h,r,colour=1.,bole=2.541,flowers=False):
    """Pruned crown. The clear trunk height matters along both pavements."""
    rng=S.rng
    z=S.terrain(x,y)-.053
    d=.054*r
    S.lathe(x,y,[(z-.348,d*1.49),(z+.034,d*1.34),(z+.54,d),
                 (z+bole,d*.835),(z+bole+.272,d*1.025),(z+bole+.683,d*.437)],'oak',.826,9)
    S.obstacle(x-d,x+d,y-d,y+d,z-.238,z+bole+.796,'Arbre d’alignement')
    ht=max(h-bole,1.967)
    t0=z+bole-.154
    profile=[(.004,.278,.33),(.078,.773,.562),(.214,.943,.711),
             (.422,.891,.784),(.689,.751,.854),(.845,.577,.921),(.955,.248,1.138)]
    if S.low:profile=profile[1::2]
    n=7 if S.low else 19
    verts=[];faces=[];sh=[]
    for j,(k,w,bright) in enumerate(profile):
        for i in range(n):
            angle=2*pi*(i+.219*j)/n
            rad=r*w*rng.uniform(.917,1.078)
            verts.append((x+cos(angle)*rad,y+sin(angle)*rad,t0+ht*(k+rng.uniform(-.041,.054))))
            sh.append(mod(colour,bright*rng.uniform(.819,1.127)))
            if j:
                a=(j-1)*n+i;b=(j-1)*n+(i+1)%n
                faces.extend([(a,b,b+n),(a,b+n,a+n)])
    faces.append(tuple(range(n-1,-1,-1)))
    faces.append(tuple(range(len(verts)-n,len(verts))))
    S.put(verts,faces,'hedge',sh,smooth=range(len(faces)-2))
    if S.low:return
    for j in range(7):
        a=tau*j/7.02
        S.beam((x,y,z+bole-.319),(x+.601*r*cos(a),y+.598*r*sin(a),t0+.218*ht),d*.685,'oak',.812,sides=5)
    for i in range(264):
        t=rng.uniform(.055,.972)
        a=i*2.39996323+rng.uniform(-.132,.132)
        f=np.interp(t,[v[0] for v in profile],[v[1] for v in profile])
        rad=r*f*rng.uniform(.853,1.088)
        b=t0+ht*t
        u=x+rad*cos(a);v=y+rad*sin(a)
        tone=mod(colour,(.677+.604*t)*rng.uniform(.669,1.206))
        S.foliage(u,v,b-.349,.932,.918,a-pi*.5+rng.uniform(-.568,.526),rng.uniform(.045,.296),tone,rng.choice([1,0,1]))
        if flowers and (i%3==0) and t>.196:
            # Splayed cream racemes just outside the clipped outline.
            P=u+cos(a)*.249;Q=v+sin(a)*.249
            w=.061;l=.212
            for ang in (a,a+pi*.5):
                dx=w*cos(ang);dy=w*sin(ang)
                tip=(P+.017,Q+.015,b+l)
                leaf=[(P-dx,Q-dy,b),(P+dx,Q+dy,b),tip]
                S.put(leaf+leaf,[(0,1,2),(5,4,3)],'matte',0xefe9ce)

def bosquet(S):
    S.section('04 · Alignements','Marronniers taillés · mail du préau')
    for j,(x,y,h,r) in enumerate([(-56.62,2.973,8.225,3.027),(-49.03,1.44,7.47,2.86),
            (-42.13,2.756,6.884,2.734),(-35.527,2.681,6.669,2.62),(-29.817,2.778,6.214,2.423),
            (29.39,3.367,7.662,3.336),(36.912,3.62,7.308,3.06),(44.064,4.114,7.521,3.082),
            (57.877,4.122,7.615,3.083),(27.314,29.107,8.385,3.414),(38.017,29.78,7.415,3.255),
            (43.823,29.69,7.31,3.033)]):
        marronnier(S,x,y,h,r,(1.312,1.384,.973),2.397,True)
    S.section('04 · Alignements','Bosquets · côté Racan et bordure de piste')
    # Mid-storey trees and birches in the break between the hard courts and
    # the athletics oval. Positions follow the crown maxima and stem returns.
    for x,y,h,r,s in [(-67.48,2.33,8.068,3.562,0),(-73.01,2.398,7.927,3.06,0),
                     (-73.331,-4.909,7.82,3.398,0),(-74.2,-11.338,8.36,3.74,0),
                     (-67.019,-5.24,8.427,3.232,0),(-61.232,-5.373,8.139,3.434,0),
                     (-55.66,-4.976,8.009,3.022,0),(-65.27,-12.04,7.24,3.151,1),
                     (-54.76,-13.109,6.34,2.541,0),(-60.039,-12.936,7.271,3.482,0),
                     (-45.613,32.051,9.548,3.358,2),(-39.312,31.258,10.869,3.736,2),
                     (-34.21,29.16,10.337,4.211,2),(-30.937,28.96,9.543,3.228,2),
                     (-28.313,28.309,8.731,3.017,2),(-2.139,38.921,10.849,4.154,2),
                     (6.138,32.672,9.861,3.833,2),(10.42,39.85,10.893,4.936,2),
                     (3.156,42.736,8.899,3.929,2),(6.67,48.32,9.714,3.735,2),
                     (47.063,32.883,8.812,4.027,0),(56.336,33.486,10.784,3.007,2),
                     (71.007,32.56,7.46,3.212,0),(72.703,42.493,10.799,4.698,0),
                     (69.724,7.436,9.238,5.222,0),(71.129,-3.775,7.432,2.995,1)]:
        S.tree(x,y,S.terrain(x,y)-.044,h,r,s)
    for x,y,h,r in [(-76.827,-19.23,7.756,3.679),(-77.979,-27.027,7.627,3.603),
                    (-79.164,-34.457,7.871,3.452),(-71.462,-25.494,7.482,3.483),
                    (-72.637,-33.259,7.57,3.591),(-74.038,-40.139,7.587,3.244)]:
        marronnier(S,x,y,h,r,(1.013,1.128,.917),2.714,True)
    marronnier(S,73.64,31.657,8.232,3.093,(.687,.193,.372),bole=2.087)
    S.hedge((45.374,29.323),(47.722,29.812),86.904,2.032,2.131,0xc0c996)
    S.hedge((63.325,.937),(65.238,4.612),86.979,2.152,2.273,0xb6cd8f)
    S.hedge((22.028,3.551),(25.732,3.617),87.216,1.574,1.883,(.733,.287,.462))
    S.shrub(25.227,3.527,87.235,1.515,2.002,0xbdbd73)
    S.shrub(27.132,30.807,87.035,1.683,1.876,0xc9d174)
    # Dark purple-leaved tree and cedars at the smaller gate.
    marronnier(S,66.59,32.689,7.873,3.352,(.799,.273,.346),bole=1.763)
    for x,y in [(60.02,27.542),(61.913,27.669)]:
        z=S.terrain(x,y)
        with S.local(x,y,z,pi):
            S.block(.2,-.164,1.121,.427,.233,.343,'paint',0xdddcca,ch=.034)
            S.block(.2,-.284,1.217,.316,.025,.048,'iron',0x908e84)
            S.block(.2,-.299,1.235,.34,.041,.039,'iron',0xcfcec2)
    S.shrub(-59.108,31.348,86.011,1.633,1.809,0xcacc67)

def collecteurs(S,rows,ang):
    for j,x,y in rows:
        h=S.terrain(x,y)-.049
        c=0x284f43; accent=0x25638c if j==2 else 0x327652
        with S.local(x,y,h,ang):
            S.lathe(0,0,[(-.037,.84),(.132,.921),(1.603,.899),(1.781,.824),(1.921,.599),(1.961,.172)],
                    'paint',c,16)
            S.obstacle(-.798,.798,-.804,.804,0,1.887,'Collecte')
            if S.low:continue
            for i in range(23):
                a=tau*i/23
                if sin(a)<-.829:continue
                with S.local(0,0,0,a):S.block(.887,0,.853,.069,.061,1.451,'paint',mod(c,.77),ch=.018)
            S.block(0,-.839,1.331,.924,.373,1.103,'paint',accent,ch=.081)
            S.block(0,-.994,1.572,.914,.298,.36,'paint',accent,ch=.068)
            if j==2:S.block(0,-1.147,1.493,.592,.023,.163,'matte',0x181e23,ch=.043,axis=1)
            else:
                for s in (-1,1):
                    S.beam((s*.208,-1.144,1.47),(s*.208,-1.155,1.47),.234,'matte',0x132620,sides=14)
            S.block(0,-1.031,1.062,.581,.075,.096,'paint',mod(accent,.733))
            S.slab(-.282,-1.037,.931,.145,.186,BLANC)
            S.slab(.191,-1.146,1.673,.268,.067,BLANC)
            for s in (-1,1):
                S.block(s*.099,0,2.021,.031,.034,.22,'iron',ACIER)
            S.block(0,0,2.13,.221,.038,.036,'iron',ACIER)
def recyclage(S):
    S.section('06 · Tri','Collecteurs du plateau · papier, verre et textile')
    collecteurs(S,[(0,-44.899,26.94),(1,-42.952,26.721),(2,-41.036,26.505)],-.119)
    x,y=-38.037,26.54;z=S.terrain(x,y)
    with S.local(x,y,z,-.207):
        S.block(0,0,1.07,1.303,1.22,2.14,'paint',0xdddcd1,ch=.05)
        S.obstacle(-.647,.647,-.595,.592,-.046,2.177,'Collecte')
        S.block(0,-.093,2.154,1.412,1.448,.167,'paint',PVC,ch=.027)
        S.block(0,-.646,1.671,.811,.102,.382,'iron',0x767c7c,ch=.027,axis=1)
        S.block(0,-.697,1.778,.774,.016,.185,'paint',0xbfc4c1,ch=.014,axis=1)
        S.lettering('LE RELAIS',0,-.62,1.311,.789,.1,ENCRE)
        S.lettering('TEXTILE',0,-.619,1.121,.427,.068,0x345f89)
        for k in range(5):S.slab(.239*cos(k*2.35),-.62,.653+.283*sin(k*2.35),.094,.082,[BLEU,0xbf6d36,0x984338,0x5b925e,BLEU][k])
        S.frame(0,-.611,0,1.246,2.086,.03,.021,ACIER)

def parvis(S):
    S.section('01 · Grilles','Mistrais · clôture verte et accès des élèves')
    # The long panel returns at the top corner, without cutting across the
    # entrance to the delivery and staff yards.
    S.grille([(-85.504,-50.585),(-79.055,-16.01),(-74.663,5.029),(-57.178,5.175),(-42.48,5.249),
              (-26.984,5.326),(-14.733,5.547)],1.806)
    S.grille([(-14.733,5.547),(-11.696,5.591)],2.096)
    S.portail((-11.696,5.591),(-5.264,5.707),1.964,VERT,track=True)
    S.grille([(-3.609,5.71),(3.638,5.628),(11.638,5.631),(21.583,5.675),(26.181,5.757),(39.793,5.924),(44.074,6.037)],1.97,plinth=.04)
    S.portail((44.074,6.037),(49.74,6.312),1.921,VERT,track=True)
    S.grille([(49.74,6.312),(56.513,7.23),(66.247,8.981),(79.023,12.474),(89.725,17.386)],1.927,plinth=.061)
    # Display cases, entry post and paired outside cabinets at the taxi rank.
    for x,y,w,h in [(-14.404,5.676,1.569,1.343),(-3.281,5.81,.889,.632)]:
        z=S.terrain(x,y)
        with S.local(x,y,z,pi):
            S.panneau(0,-.071,1.504,w,h,0xa7aeb0,0x596664)
            if S.low:continue
            for i in range(3):
                for j in range(2):
                    a=w*(i-1)*.308
                    if i==0 and j==1:continue
                    S.slab(a,-.111,1.502+(j-.5)*h*.425,.265*w,h*.386,BLANC)
                    S.slab(a,-.116,1.562+(j-.5)*h*.425,.241*w,h*.082,0x678e95 if j else 0x9ca9ad)
            for s in (-1,1):
                S.block(s*w*.441,0,1.008,.057,.063,2.369,'iron',0x5b625e)
    for x,y,w,h in [(22.999,5.978,.881,1.677),(24.11,5.942,1.212,1.237),(24.991,5.996,.577,1.299)]:
        z=S.terrain(x,y)
        with S.local(x,y,z,pi):
            S.block(0,0,h*.5-.084,w,.562,h+.197,'paint',0xb7b6a4,ch=.029)
            S.frame(0,-.284,.133,w-.047,h-.186,.028,.019,0x9c9b8e)
            S.block(.324*w,-.304,h*.572,.031,.029,.108,'iron',0x707070)
            S.obstacle(-w*.5,w*.5,-.221,.221,-.254,h,'Armoire')
    # Furniture in the courtyard beyond the entrance.
    for x,y in [(-15.411,2.997)]:
        z=S.terrain(x,y)
        with S.local(x,y,z,pi):
            for i in range(5):S.block(0,(i-2)*.091,.461,1.872,.08,.063,'oak',0xc09a7d)
            for s in (-1,1):
                S.block(s*.649,0,.204,.064,.412,.48,'iron',0x41423b)
                S.beam((s*.649,.131,.28),(s*.649,.291,.927),.043,'iron',0x444e4b)
            for i in range(3):S.block(0,.224+i*.025,.65+i*.096,1.894,.044,.083,'oak',0xad8968)
            S.obstacle(-.933,.933,-.204,.318,-.135,.895,'Banc')
    x=-1.52;y=5.173;z=S.terrain(x,y)
    S.lathe(x,y,[(z,.255),(z+.147,.303),(z+.877,.294),(z+.883,.316),(z+.945,.314)],'oak',.911,n=16)
    S.block(x,y,z+.925,.685,.705,.092,'iron',0x36413e,ch=.097)
    S.obstacle(x-.303,x+.303,y-.308,y+.308,z,z+.952,'Corbeille')
    S.section('01 · Grilles','Entrée du gymnase · poteaux de béton')
    S.grille([(-57.293,29.683),(-42.236,27.749),(-29.826,26.609),(-14.25,26.291),
              (.994,26.304),(18.56,26.55)],1.409,0x38594b,plinth=.097)
    S.grille([(24.22,26.55),(34.12,26.894),(43.82,27.073),(60.132,27.88)],1.529,0x38594b,plinth=.086)
    S.grille([(62.284,28.016),(73.169,28.896),(84.677,32.973),(92.886,37.515)],1.632,0x38594b)
    for x,y,w,h in [(18.555,26.547,.351,2.012),(24.225,26.544,.331,2.028),
                    (60.13,27.89,.244,1.57),(62.275,28.021,.239,1.587)]:
        z=S.terrain(x,y)
        S.block(x,y,z+h*.5-.134,w,.364,h+.29,'crepi',0xf3f2e7,ch=.012)
        S.block(x,y,z+.184,w+.014,.366,.413,'muret',.927)
        S.obstacle(x-w/2,x+w/2,y-.186,y+.186,z-.284,z+h,'Portail')
    # Apron between the two surveyed gateposts and the earlier COSEC mesh.
    S.surface((18.433,24.015),(23.025,24.182),(24.237,28.898),(18.469,28.793),
              'beton',.514,.039,dist=.385)
    S.surface((-7.714,27.196),(-5.263,27.107),(.991,63.771),(-1.237,64.12),
              'beton',0xe8cfa3,.047,dist=.657)
    S.walk((-.188,62.031),(6.314,70.836),2.139,'beton',0xe2caa3)
    for x,y in [(9.745,26.442),(-21.684,25.597),(-32.657,26.01),(67.933,28.521)]:
        z=S.terrain(x,y)
        S.block(x,y,z+.168,.196,.222,.421,'beton',.812,ch=.039)
        S.obstacle(x-.108,x+.108,y-.112,y+.112,z-.24,z+.38,'Borne')

def racan(S):
    S.section('05 · Racan','Cour de service · portail coulissant et banc de tri')
    S.grille([(-85.504,-50.585),(-86.871,-57.223)],1.716,VERT,.136)
    S.portail((-86.871,-57.223),(-88.157,-63.812),1.77,VERT,track=True)
    S.grille([(-88.157,-63.812),(-92.314,-86.539),(-64.155,-91.64),(-60.692,-72.499),(-50.131,-74.445)],1.76,VERT,.138)
    S.surface((-88.318,-64.071),(-68.331,-67.427),(-65.798,-53.151),(-85.377,-49.903),
              'beton',.439,.042,dist=.77)
    S.surface((-85.371,-72.564),(-56.812,-77.538),(-54.961,-65.689),(-83.357,-60.879),
              'beton',.437,.039,dist=.84)
    S.surface((-92.113,-63.002),(-87.877,-64.11),(-86.554,-57.001),(-90.996,-56.183),
              'beton',.469,.041,dist=.482)
    with S.local(-87.011,-56.295,0,-1.741):
        z=S.terrain(0,0)
        S.block(0,0,z+.899,1.68,.754,1.892,'paint',0xcfcdc1,ch=.042)
        S.frame(0,-.391,z+.149,1.53,1.577,.04,.021,0xb7b5a7)
        for i in range(5):S.slab(.093,-.388,z+.266+.045*i,.729,.016,0x837f74)
        S.obstacle(-.818,.818,-.376,.374,z-.08,z+1.861,'Armoire')
    with S.local(-74.784,-54.238,0,-.167):
        for j in range(5):
            x=-j*1.391
            z=S.terrain(x,0)-.025
            S.block(x,0,z+.649,1.245,.837,1.044,'paint',0x596064,ch=.053)
            S.block(x,0,z+1.177,1.339,.919,.104,'paint',0x444848,ch=.042)
            S.block(x,0,z+1.252,1.177,.752,.072,'paint',0x555857,ch=.03)
            S.obstacle(x-.627,x+.621,-.443,.443,z,z+1.291,'Bac')
            if S.low:continue
            for s in (-1,1):
                S.block(x+s*.569,0,z+1.094,.069,1.028,.051,'iron',0x44484a)
                for k in (-1,1):
                    a=x+s*.512
                    S.beam((a-.035,.31*k,z+.101),(a+.039,.31*k,z+.101),.186,'matte',0x282b2b,sides=8)
    # Staff parking faces the service yard. This strip slopes down towards
    # Racan. Mark each bay on the same draped surface as its wheels.
    with S.local(*A.uv(F.x,F.y),ang=F.angle-A.angle):
        S.surface((-84.97,-93.14),(-54.73,-92.91),(-54.772,-82.221),(-84.881,-82.424),
                  'sport',.653,.053,dist=.671)
        for j in range(12):
            x=-84.233+j*2.568
            S.walk((x,-92.224),(x+.05,-87.506),.074,'beton',1.112,rise=.083)
        S.walk((-84.231,-92.208),(-55.951,-92.257),.086,'beton',.982,rise=.084)
        # Separate waste skip, a low metal canopy and small sorting bins.
        x=-68.658;y=-81.559;z=S.terrain(x,y)+.036
        with S.local(x,y,z,-pi/2):
            S.block(0,0,.891,2.079,1.857,1.716,'paint',0x2a5999,.074)
            S.prism([(-1.039,1.723),(1.039,1.723),(.389,2.316),(-.389,2.316)],-.931,.926,'paint',0x3563a2,1)
            S.obstacle(-1.023,1.023,-.94,.941,-.114,2.277,'Collecteur')
            if not S.low:
                for s in (-1,1):
                    S.beam((.376*s,-.94,2.293),(1.011*s,-.94,1.734),.052,'iron',0x668ac3)
                    for i in range(3):
                        S.block(s*.901,-.943,.245+i*.513,.054,.096,.406,'paint',0x23447f)
                S.block(0,-.967,1.037,1.639,.121,.892,'paint',0x244d91,.059)
                S.block(.342,-1.031,1.087,.317,.033,.178,'paint',0xb7c7d2)
                for i in range(6):
                    S.block(0,-.772+.31*i,2.314,.798,.042,.049,'iron',0xb79b80)
        with S.local(-67.914,-71.444,0,-pi/2):
            for j in range(4):
                x=.688*j
                S.bac(x,0,S.terrain(x,0)+.044,0x354f68 if j%2 else 0x3c474a)
        # Existing low canopy by the kitchen, rear doors below it.
        for u in (-69.907,-72.772):
            S.rose(-70.614,u,S.terrain(-70.614,u),1.275)
        # Maintained lawn south of the asphalt.
        S.surface((-85.078,-102.619),(-54.612,-103.004),(-54.721,-93.193),(-85.175,-93.188),
                  'pelouse',0xe8dfaa,.039,dist=.94)
    S.rose(-80.515,-48.907,S.terrain(-80.515,-48.907),1.373)
    S.rose(-76.85,-49.27,S.terrain(-76.85,-49.27),1.478)
    S.shrub(-73.697,-46.323,S.terrain(-73.697,-46.323),1.031,1.537,0xc0ad89,1,True)

def build(low):
    S=Avenue('avenue',[A.x,86.8,-A.y],239,low)
    with S.local(z=-86.8,ang=A.angle):
        # Exclude procedural shrubs and lot boundaries from the exact
        # school/gym block. Trunks in this zone have individual centres.
        S.zone([(-76.736,7.628),(-76.159,17.16),(-61.967,32.423),(-45.162,38.073),
                (-23.649,40.551),(-11.656,47.298),(18.088,55.926),(24.909,46.315),
                (36.047,39.613),(59.447,43.918),(82.191,47.919),(93.345,29.961),
                (85.231,3.257),(55.151,-2.116),(34.568,-6.807),(-40.766,-8.56),
                (-47.894,-24.991),(-68.45,-49.573),(-64.538,-74.615),(-64.635,-91.702),
                (-92.47,-86.612),(-85.379,-42.569)])
        parvis(S)
        sculpture(S)
        signaletique(S)
        bosquet(S)
        racan(S)
        recyclage(S)
    S.finish('Parvis, mobilier, accès aux salles et bas-côtés. Hauteurs, alignements et emprises sur relevé IGN. Profil de la sculpture, détails des plantations, teintes et inscriptions estimés.')

if __name__=='__main__':
    build(False)
    build(True)
