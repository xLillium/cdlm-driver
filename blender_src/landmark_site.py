"""Langeais. Ground, walking and collision survey shared with the landmark mesh build.

Coordinates in the exported JSON are east/north metres relative to L93
504100,6694800. A plane is NGF altitude A*east + B*north + C. Walls use
ground-level outlines, steps use smooth collision ramps under stepped meshes.
All rings are open, counterclockwise, and implicitly close.
"""
from pathlib import Path
import math,json
from math import sin,cos,pi,tau
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'blender_src'/'landmarks_grounds.json'


class Frame:
    def __init__(self,x=0.,y=0.,angle=0.):
        self.x=x;self.y=y;self.angle=angle
        self.c=cos(angle);self.s=sin(angle)

    def xy(self,x,y):
        return self.x+self.c*x-self.s*y,self.y+self.s*x+self.c*y

    def uv(self,x,y):
        return self.c*(x-self.x)+self.s*(y-self.y),-self.s*(x-self.x)+self.c*(y-self.y)

    def local(self,x=0.,y=0.,angle=0.):
        return Frame(*self.xy(x,y),self.angle+angle)

    def plane(self,coeff):
        a,b,c=coeff
        A=self.c*a-self.s*b; B=self.s*a+self.c*b
        return [round(A,9),round(B,9),round(c-A*self.x-B*self.y,6)]

    def ring(self,xy):
        p=[[round(float(k),4) for k in self.xy(a,b)] for a,b in xy]
        area=sum(x*b-y*a for (x,y),(a,b) in zip(p,p[1:]+p[:1]))
        assert abs(area)>.00001,p
        return p if area>0. else p[::-1]


E=Frame()
C=Frame(30.4,17.1,math.atan2(14.4,-6))
G=Frame(-25.2,-20.4,math.atan2(.657,.754))
R=Frame(354.5,-62.3,math.atan2(11.7,26.5))
M=C.local(0.,1.292,-.028)
W=C.local(-15.403,6.193,1.894).local(0.,-.964)
B=C.local(17.,-3.59,-.096)
L=C.local(9.448,-12.235,-.388)
U=C.local(17.003,-11.866,pi/2)
K=G.local(-38.173,4.981,pi*.5+.039)
TOWN=Frame(188.2,.5,math.atan2(11.7,-8.9))
LAURENT=Frame(-546.,351.50,math.atan2(12.7,15.1))
CULEVEAUX=Frame(-575.10,317.15,math.atan2(.741,.671))
# LiDAR upper wall aligns c. 2.2 degrees off the garden axis.
# K local +X faces the north break in the rampart. -Y faces the formal garden.


def rect(x0,y0,x1,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]


def disc(x,y,r,n=18):
    return [(x+r*cos(k*tau/n),y+r*sin(k*tau/n)) for k in range(n)]


def span(a,b,width):
    x,y=a;u,v=b
    k=width*.5/math.hypot(u-x,v-y)
    dx,dy=k*(v-y),k*(x-u)
    return [(x+dx,y+dy),(u+dx,v+dy),(u-dx,v-dy),(x-dx,y-dy)]


def ramp(x0,x1,z0,z1):
    a=(z1-z0)/(x1-x0)
    return (a,0.,z0-a*x0)


def incline(y0,y1,z0,z1):
    b=(z1-z0)/(y1-y0)
    return (0.,b,z0-b*y0)


def plane(z):
    return z if isinstance(z,(tuple,list)) else (0.,0.,z)


def height(z,x,y):
    a,b,c=plane(z)
    return a*x+b*y+c


def fit(points):
    v=np.asarray(points)
    return tuple(map(float,np.linalg.solve(np.c_[v[:,:2],np.ones(3)],v[:,2])))


class Site:
    def __init__(self):
        self.data={'clear':[],'solids':[],'floors':[],'stamps':[]}
        self.skins=[]
        self.edges=[]

    def clear(self,name,frame,xy):
        self.data['clear'].append({'name':name,'ring':frame.ring(xy)})

    def floor(self,name,frame,xy,h,skin=None):
        self.data['floors'].append({'name':name,'ring':frame.ring(xy),'plane':frame.plane(plane(h))})
        if skin:self.skins.append((name,frame,xy,plane(h),skin))

    def solid(self,name,frame,xy,lo,hi):
        assert hi>lo
        self.data['solids'].append({'name':name,'ring':frame.ring(xy),'base':round(lo,3),'top':round(hi,3)})

    def stamp(self,name,frame,xy,h,fade):
        self.data['stamps'].append({'name':name,'ring':frame.ring(xy),'plane':frame.plane(plane(h)),'feather':fade})

    def edge(self,name,frame,path,width,bottom,top,kind='wall'):
        for (x,y),(u,v) in zip(path,path[1:]):
            a,b=height(top,x,y),height(top,u,v)
            self.solid(name,frame,span((x,y),(u,v),width),bottom,max(a,b))
            self.edges.append((name,frame,(x,y,a),(u,v,b),width,bottom,kind))

    def write(self,path=OUT):
        out=json.dumps(self.data,ensure_ascii=False,indent=1)
        tmp=path.with_suffix('.tmp')
        tmp.write_text(out+'\n',encoding='utf8')
        tmp.replace(path)
        print(path,{k:len(v) for k,v in self.data.items()})


def station(P):
    P.clear('Parvis, gare et monument',R,[(-31.9,-4.75),(-30.8,.51),(-15.399,.404),
            (-15.388,6.2),(14.889,6.2),(14.88,-8.02),(-15.888,-8.02),(-16.111,-4.801)])
    P.solid('Wagon-souvenir',R,rect(-30.463,-4.628,-21.077,-1.376),43.5,47.7)
    P.floor('Parvis de la gare',R,rect(-5.238,4.22,5.238,5.72),44.199)
    P.floor('Marches de la gare',R,rect(-5.238,5.72,5.238,6.412),incline(5.72,6.412,44.199,43.835))


# Narrow grass margins between traffic and the retaining stones. The ornate
# portal stairs break this line and leave their entire foot open to pedestrians.
MARGINS=(
    ((-16.58,-2.31),(-12.61,-4.13),(-7.474,-5.875),(-.249,-7.694),(4.42,-9.327),(9.693,-11.057)),
    ((19.547,-12.399),(22.289,-11.725),(25.713,-10.652),(29.064,-10.037)),
)


def castle(P):
    P.clear('Château et fossé côté ville',C,[(-23.74,2.38),(-20.94,-4.37),(-12.61,-4.38),
            (0.,-8.43),(8.031,-12.729),(14.077,-16.46),(21.104,-16.3),(25.271,-11.417),
            (31.77,-10.207),(35.887,-5.114),(34.534,1.826),(25.295,9.779),(8.998,14.427),(-22.19,16.58)])
    # Actual walls leave a free 2.58 m passage through the gate.
    P.solid('Grand logis',M,rect(-18.78,.036,12.117,8.925),39.3,71.)
    P.solid('Escalier est',M,rect(.393,-1.277,4.526,.117),39.4,71.)
    P.solid('Aile sud',W,rect(-.887,-4.734,24.197,4.782),39.4,70.78)
    towers=((-19.198,1.07,4.34),(11.275,-1.205,4.381),(28.757,-4.088,5.667),
            (-9.148,11.061,2.142),(9.928,10.184,2.177),(26.065,4.346,2.18))
    for i,(x,y,r) in enumerate(towers):
        P.solid('Tour '+str(i+1),C,disc(x,y,r,24 if i<3 else 12),39.1,73.)
    P.solid('Châtelet sud',B,rect(-5.442,-.021,-1.311,8.413),39.7,72.8)
    P.solid('Châtelet nord',B,rect(1.311,-.021,10.126,8.413),39.7,72.8)
    for side in (-1,1):
        a=side*1.164
        P.solid('Parapet de la volée basse',L,rect(-.021,a-.192,5.67,a+.192),40.,45.792)
        b=side*2.281
        P.solid('Parapet de la volée haute',U,rect(-1.878,b-.216,1.972,b+.216),40.,47.597)
        p=side*1.572
        P.solid('Chaîne du pont-levis',B,rect(p-.046,-4.081,p+.046,0.),43.4,48.312)
    P.solid('Mur de palier',C,rect(14.36,-15.84,19.652,-15.205),41.,45.766)
    for x in (14.874,20.291):
        P.solid('Pile du pont-levis',C,disc(x,-8.466,1.086,14),41.8,47.53)
    P.floor('Escalier bas',L,rect(-.13,-1.018,5.883,1.018),ramp(-.13,5.78,42.816,45.174))
    P.floor('Palier tournant',C,rect(14.32,-15.401,19.453,-13.251),45.155)
    P.floor('Escalier haut',U,rect(-1.851,-2.063,1.926,2.063),ramp(-1.851,1.918,45.15,47.036))
    P.floor('Palier du pont-levis',C,rect(14.685,-10.201,20.535,-7.402),47.034)
    P.floor('Tablier et seuil',B,rect(-1.521,-4.446,1.521,4.675),47.049)
    P.floor('Volée sous le châtelet',B,rect(-1.481,4.612,1.481,8.463),incline(4.612,8.403,47.049,49.691))
    for path in MARGINS:
        for a,b in zip(path,path[1:]):
            P.solid('Grille de protection',C,span(a,b,.091),41.2,44.2)


# The surveyed garden levels are higher than the smoothed road DEM. The
# additional floor mesh, retaining edges and the game use these same planes.
COURT=(-.0054,.00036,50.052)
PARTERRE=(-.0038,.0012,53.629)
TALUS=ramp(16.454,24.306,53.62,50.156)
STEPS=ramp(16.454,23.389,53.556,49.923)
DOME=(0.,0.,61.428)
FLOWERPOTS=[(i,j) for i in (-8.4,-3.19,2.05,7.27,12.55,17.8,23,28.27) for j in (-21.32,-17.692)]
HEDGES=[]
for i in (-1.,1.):
    for j in (-1.,1.):
        HEDGES.append([(i*.948,j*10.827+.183),(i*8.985,j*10.827+.183),
                       (i*10.93,j*8.908+.183),(i*10.93,j*.88+.183)])


def terraces(P):
    P.clear('Cour, terrasses et donjon',G,[(-49.921,-16.491),(-37.1,-21.377),
        (16.1,-23.743),(31.911,-24.99),(61.07,-26.574),(75.26,20.326),(33.22,20.64),
        (23.12,20.836),(-27.9,27.817),(-45.105,18.271),(-49.242,14.846)])
    # Courtyard and the narrow band around the sunken drainage channel.
    boundary=[(23.37,-16.24),(55.342,-16.24),(61.932,5.872),(66.256,6.812),
              (71.144,17.836),(70.572,18.811),(32.283,19.674),(17.589,20.171),
              (16.432,14.59),(23.37,12.915)]
    P.floor('Cour d’honneur',G,boundary,COURT,'sand')
    P.floor('Jardin de la Renaissance',G,rect(-13.728,-14.826,16.465,14.645),PARTERRE,'gravel')
    P.floor('Glacis engazonné',G,rect(16.435,-11.945,24.304,13.269),TALUS,'ivy')
    P.floor('Degrés du parterre',G,rect(16.402,-14.853,23.395,-11.931),STEPS,'steps')
    P.floor('Ancien mur de la chapelle',G,rect(-13.728,-22.96,31.819,-14.84),54.113,'lawn')
    P.floor('Pied de la pente nord',G,rect(16.437,13.245,23.442,14.633),ramp(16.437,23.442,53.561,49.963),'ivy')
    P.edge('Banquette',G,[(24.433,-11.654),(24.433,13.296)],.394,48.92,50.321,'seat')
    P.edge('Limite nord du parterre',G,[(-14.51,14.825),(16.53,14.825)],.514,48.61,53.913)
    P.edge('Mur de soutènement de la terrasse',G,[(-13.7,-14.952),(-1.178,-14.952)],.559,47.98,54.598)
    P.floor('Accès aux rosiers',G,rect(-1.206,-15.049,1.206,-13.952),incline(-15.049,-13.952,54.12,53.621),'rosiers')
    P.edge('Mur de soutènement de la terrasse',G,[(1.178,-14.952),(16.474,-14.952),
           (31.754,-14.952),(31.754,-16.262)],.559,47.98,54.598)
    P.edge('Rempart sud',G,[(-13.73,-22.848),(15.496,-23.017),(20.791,-24.32),
           (31.762,-24.556)],.738,41.35,55.324,'rampart')
    P.edge('Mur de la cour',G,[(25.908,19.841),(34.224,19.534),(54.585,19.284),
           (64.884,19.036)],.808,41.743,52.084,'court')
    P.edge('Retour nord',G,[(64.884,19.036),(70.883,18.962),(76.44,18.414)],.923,41.956,53.734,'rampart')
    P.edge('Lisse des degrés',G,[(16.454,-11.944),(23.357,-11.944)],.218,49.198,
           (STEPS[0],0.,STEPS[2]+.134),'seat')
    for path in HEDGES:
        for a,b in zip(path,path[1:]):
            P.solid('Buis taillé',G,span(a,b,.834),53.35,54.664)
    P.solid('Bassin',G,disc(.086,.181,1.006,8),53.44,54.453)
    for i in (-1.,1.):
        for j in (-1.,1.):
            P.solid('If',G,disc(i*1.894,j*1.921+.183,.795,8),53.4,55.14)
    for i in range(7):
        P.solid('Alignement de la terrasse',G,disc(15.026,-10.518+3.839*i,.177,8),53.43,56.21)
    for x,y in FLOWERPOTS:
        P.solid('Vasque des rosiers',G,disc(x,y,.213,8),54.,55.16)


# Cross-sections constrained to the surveyed grades at the foot of the old
# keep and at the arrow-shaped path network in the park.
XGRADE=(-75.,-61.923,-51.67,-43.254,-38.2,-34.,-29.514,-24.822,-19.837,-13.728)
YGRADE=(-21.72,-15.17,-12.24,-5.093,4.87,14.64,19.117)
HILL=(
    (51.7,51.9,52.7,55.8,57.21,56.67,55.95,55.37,54.893,54.11),
    (55.51,55.61,56.36,57.55,57.182,56.43,55.733,55.161,54.426,53.676),
    (55.77,56.29,57.46,57.66,57.223,56.49,55.747,55.173,54.461,53.675),
    (57.831,60.89,61.21,61.371,61.343,60.324,58.74,56.014,54.656,53.682),
    (58.913,62.087,62.02,61.423,61.503,61.321,59.964,55.233,54.688,53.692),
    (58.789,62.216,61.943,61.358,61.223,59.892,57.294,54.217,53.873,53.694),
    (57.47,61.91,60.446,59.613,59.524,57.134,55.789,53.639,53.386,52.606))


def hillside(P):
    for i,(x0,x1) in enumerate(zip(XGRADE,XGRADE[1:])):
        for j,(y0,y1) in enumerate(zip(YGRADE,YGRADE[1:])):
            # The west footpath and low embankment return to the existing terrain.
            quad=rect(x0,y0,x1,y1)
            top=[HILL[j][i],HILL[j][i+1],HILL[j+1][i+1],HILL[j+1][i]]
            for ix in ((0,1,2),(0,2,3)):
                h=fit([(*quad[k],top[k]) for k in ix])
                tag='allée' if j==1 else 'butte'
                P.floor('Parc · '+tag,G,[quad[k] for k in ix],h,'gravel' if tag=='allée' else 'meadow')
    # North access path runs continuously back to the courtyard.
    north=ramp(-27.831,21.443,53.291,49.914)
    P.floor('Rampe du parc',G,[(-27.831,19.12),(-13.733,14.635),(16.672,14.635),
             (21.443,17.503),(21.443,20.165),(-27.831,27.671)],north,'sand')
    P.edge('Mur de la rampe nord',G,[(-27.832,27.629),(-14.719,25.44),(6.348,22.663),
           (21.439,20.158),(26.063,19.789)],.621,42.117,(north[0],0.,north[2]+1.034))
    P.edge('Limite haute de la terrasse',G,[(-38.714,-21.481),(-28.957,-21.738),
           (-13.713,-22.831)],.671,43.27,(-.137,0.,53.485))
    P.solid('Cave du jardin',G,rect(-26.012,-1.89,-24.409,6.61),55.5,58.57)


# The look-out is reached along the outside of the keep. Access flights
# follow the measured L of the scaffold. Treads and guard heights estimated.
STAIRCASES=[
    ('Échafaudage bas',K.local(-7.619,7.248),4.186,1.338,61.454,64.04,15),
    ('Échafaudage intermédiaire',K.local(-3.432,5.646,pi),3.493,1.338,64.04,66.51,14),
    ('Échafaudage haut',K.local(-7.579,5.026,-pi/2),2.723,1.314,66.51,68.456,11),
    ('Galerie en pente',K.local(-6.928,1.701),8.271,1.301,68.456,69.848,8),
]
LANDINGS=[
    ('Palier est',rect(-3.442,4.98,-2.083,7.92),64.04),
    ('Palier ouest',rect(-8.246,4.99,-6.912,6.316),66.51),
    ('Accès galerie',rect(-8.247,1.04,-6.918,2.409),68.456),
    ('Guet sur les jardins',rect(1.336,1.033,5.983,2.379),69.848),
]


def keep(P):
    P.solid('Donjon de Foulques Nerra',K,rect(-10.233,-.767,10.177,1.015),56.,73.3)
    P.solid('Retour du donjon',K,rect(7.994,.786,9.084,8.514),60.26,72.948)
    for x in (-9.516,.044,8.786):
        P.solid('Contrefort',K,rect(x-.819,-1.326,x+.819,-.699),60.86,72.429)
    # Authentic through-arch on the path into the park and the adjoining walls.
    P.solid('Porte du parc · sud',G,rect(-38.273,-21.894,-36.878,-15.482),51.03,63.26)
    P.solid('Porte du parc · nord',G,rect(-38.273,-11.981,-36.878,-5.14),55.331,65.851)
    P.solid('Côté nord',G,rect(-39.224,14.618,-38.149,23.041),54.392,65.124)
    for name,F,run,width,lo,hi,n in STAIRCASES:
        h=ramp(0,run,lo,hi)
        P.floor(name,F,rect(-.012,-width*.5,run+.012,width*.5),h)
        for side in (-1,1):
            # Leave both flight ends free for the turning landings.
            y=side*width*.5
            P.solid('Garde-corps',F,rect(.073,y-.032,run-.071,y+.032),lo-.18,hi+1.03)
    for name,xy,h in LANDINGS:
        P.floor(name,K,xy,h)
    for a,b,h in [((-3.44,7.89),(-2.083,7.89),64.04),((-2.083,7.89),(-2.083,4.991),64.04),
                  ((-2.083,4.991),(-3.432,4.991),64.04),((-8.214,6.31),(-6.96,6.31),66.51),
                  ((-8.213,6.31),(-8.213,5.),66.51),((-8.214,2.302),(-8.214,1.032),68.456),
                  ((1.366,2.354),(5.96,2.354),69.848),((5.96,2.346),(5.96,1.034),69.848)]:
        P.edge('Balustrade',K,[a,b],.087,h-.056,h+1.07,'timber')


# Surveyed road-side walls. Last coordinate gives the NGF of the sloping coping.
# The two sides run in the same direction, uphill left to downhill right.
APPROACH=[
    [(-20.58,2.52,51.631),(-13.68,.74,50.967),(-8.57,.428,50.148),
     (-3.73,.516,49.777),(2.47,.621,49.653)],
    [(-4.553,-6.762,49.096),(.87,-7.124,48.648),(6.491,-7.51,48.238),
     (12.56,-7.846,47.891),(20.87,-8.204,47.182),(26.648,-8.471,46.727)],
    [(29.914,-8.722,46.626),(33.761,-9.27,46.573),(36.319,-9.601,46.432)]]
TURRET=(3.4946,.952)
LIMIT30=(4.229,-.814)


def town(P):
    P.clear('Perron de la mairie',TOWN,rect(-3.43,-11.216,3.575,-5.911))
    P.floor('Escalier de la mairie',TOWN,rect(-1.844,-10.567,1.854,-7.389),
            incline(-10.567,-7.389,41.718,43.366))
    P.floor('Palier de la mairie',TOWN,rect(-1.844,-7.423,1.854,-6.143),43.366)
    # Paired narrow iron handrails share a single inaccessible gap between
    # them. Both public flights remain open to either side of the centre.
    P.solid('Mairie · mains courantes centrales',TOWN,rect(-.195,-10.572,.195,-6.968),41.614,44.381)
    for side in (-1,1):
        P.solid('Rampe en tuffeau',TOWN,rect(side*1.683,-10.54,side*2.114,-6.217),41.34,44.331)
    P.clear('Tour et mur de clôture',CULEVEAUX,
            [(-20.626,1.54),(-15.247,-.711),(8.316,-1.839),(8.498,3.42),(-21.11,4.32)])
    P.clear('Lisière côté prieuré',CULEVEAUX,
            [(-5.4,-5.722),(35.16,-7.987),(35.111,-10.823),(-5.378,-8.843)])
    P.solid('Tourelle des Culeveaux',CULEVEAUX,disc(*TURRET,1.461,22),46.,53.7)
    P.solid('Trente · panneau',CULEVEAUX,disc(*LIMIT30,.059,10),46.134,48.792)
    for path in APPROACH:
        for a,b in zip(path,path[1:]):
            P.solid('Mur des Culeveaux',CULEVEAUX,span(a[:2],b[:2],.372),43.94,max(a[2],b[2]))
    P.solid('Portail du parc',CULEVEAUX,span((26.66,-8.47),(29.94,-8.72),.16),44.6,47.568)
    P.clear('Seuil roman',LAURENT,rect(-.775,-5.922,8.52,5.67))
    P.clear('Chevet de Saint-Laurent',LAURENT,rect(22.856,-13.937,37.42,5.921))


def assemble():
    P=Site()
    station(P)
    castle(P)
    terraces(P)
    hillside(P)
    keep(P)
    town(P)
    return P


if __name__=='__main__':
    assemble().write()
