"""Fougerais and Racan. Garden banks and street furniture in survey metres.

The crown centres and clipped hedges are interpreted from IGN classified
returns. Individual species, clipped profiles, sign labels, post heights and
furniture under tree cover are estimates. All dimensions below are metric.
"""
from pavillon import *
from residence_site import MIST,RACAN,FOUG,BAS,HAUT,EST,PERIMETER
from avenue import ACIER,ECARLATE,collecteurs

# Centroids of the crowns, with a correction to the stem at slopes and kerbs.
# Split joined crowns at the gate and combine duplicate treetops on the bend.
TREES=[
 (55.34,-724.65,6.3,1.56),(67.51,-723.22,5.23,1.93),(60.43,-721.42,5.58,1.45),
 (67.29,-716.43,5.68,1.28),(68.84,-710.35,5.63,1.55),(70.69,-703.23,6.57,1.69),
 (71.684,-694.552,6.58,1.93),(31.98,-708.47,4.63,1.97),(23.16,-701.83,6.97,3.43),
 (15.52,-698.11,5.83,2.638),(5.4,-686.52,6.2,2.003),(-16.02,-669.39,10.87,4.86),
 (-19.71,-665.19,10.33,4.413),(-14.87,-656.81,7.823,2.337),(-32.68,-659.63,4.4,1.325),
 (-36.96,-654.37,5.1,1.93),(-41.83,-650.32,6.2,2.04),(-48.73,-644.81,12.37,4.518),
 (-54.211,-640.175,10.047,4.871),(-50.99,-620.19,4.56,1.42),(-45.07,-615.63,5.011,1.46),
 (79.25,-677.85,6.13,1.737),(80.66,-673.23,5.67,1.583),(81.82,-668.75,5.49,1.716),
 (84.06,-659.49,5.179,1.356),(52.06,-663.88,8.936,4.927),(60.948,-650.73,6.839,2.756),
 (70.74,-645.22,4.938,2.38),(79.17,-642.98,4.813,1.753),(84.17,-647.83,4.71,1.457),
 (85.55,-643.10,4.915,1.486),(89.16,-635.109,5.797,2.488),(71.257,-629.21,4.75,1.562),
 (67.50,-625.34,4.651,1.981),(72.21,-621.59,4.713,1.885),(54.52,-618.79,8.77,3.329),
 (45.48,-611.41,4.345,1.679),(35.27,-600.69,4.612,1.807),(28.68,-599.34,4.354,1.603),
 (3.86,-632.95,6.99,3.376),(14.105,-626.12,8.874,4.125),(15.11,-622.438,7.058,3.261),
 (-30.25,-598.69,15.845,6.716),(-40.21,-594.52,5.807,1.874),(-34.85,-586.66,5.294,1.802)]
def trees(S):
    with S.house([],0,0,0,0):
        S.zone([(x,-z) for x,z in PERIMETER])
        for x,z,h,r in TREES:
            S.tree(x,-z,S.terrain(x,-z)-.044,h,r,2 if h<6.65 else 0)

def steps(S,path,height,width,colour=0xb6cf79):
    # Clip each section to the gradient. The top follows the bank with a
    # slight step between adjacent cuts and irregular leaf silhouettes.
    for a,b in zip(path,path[1:]):
        n=max(1,math.ceil(hypot(a[0]-b[0],a[1]-b[1])/2.91))
        def at(t):return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
        for k in range(n):
            u,v=at((k+.5)/n)
            z=S.terrain(u,v)
            S.hedge(at((k-.01)/n),at((k+1.01)/n),z-.168,height+.158,width,
                    mod(colour,S.rng.uniform(.945,1.047)),.073)
def shrubs(S,coords):
    colours=(0xb3ba76,0xa5ad71,0xbec888,0xaeb379,0xc0d17a,0xadc4a5)
    for x,y,r,h,*opts in coords:
        S.shrub(x,y,S.terrain(x,y)-.075,r,h,opts[0] if opts else S.rng.choice(colours),
                1 if r<h*.69 else 0,False,.77)

def tulipe(S,x,y,h=4.34):
    z=S.terrain(x,y)
    S.obstacle(x-.078,x+.078,y-.078,y+.078,z-.33,z+h,'Candélabre')
    with S.local(x,y,z):
        S.lathe(0,0,[(-.19,.079),(.105,.078),(.145,.065),(h-.515,.045),
                     (h-.503,.073),(h-.428,.093)],'iron',0x69716a,10)
        S.lathe(0,0,[(h-.431,.098),(h-.284,.17),(h-.223,.184)],'iron',0x59645f,16)
        S.lathe(0,0,[(h-.235,.166),(h-.092,.205)],'lampes',0xe8e5ce,16)
        S.lathe(0,0,[(h-.096,.216),(h-.068,.226),(h-.037,.225),(h,.145),(h+.011,.024)],
                'iron',0x808982,18)
        if S.low:return
        S.block(0,-.061,.698,.077,.022,.329,'iron',0x434d49,ch=.016,axis=1)
        S.slab(0,-.071,.68,.065,.258,0x747c78,'iron')
        for i in range(4):
            t=tau*i/4
            S.beam((.175*cos(t),.175*sin(t),h-.239),(.21*cos(t),.21*sin(t),h-.079),
                   .022,'iron',0x4c5550,sides=5)
        for i in range(4):
            t=tau*(i+.5)/4
            S.block(.086*cos(t),.086*sin(t),.008,.034,.034,.056,'iron',0x676758)
def borne(S,x,y,ang):
    # Straight pole with offset cylinder, along the main street.
    z=S.pole(x,y,6.784,.055,0x757b77)
    with S.local(x,y,z+6.531,ang):
        S.beam((0,0,.137),(0,-.243,.209),.058,'iron',0x696e68)
        S.lathe(0,-.264,[(-.132,.129),(.138,.124),(.202,.112),(.238,.069),(.241,.019)],
                'iron',0x858780,14)
        S.lathe(0,-.264,[(-.162,.094),(-.132,.114)],'lampes',0xe4ddbb,14)
        if not S.low:
            S.block(0,-.071,-5.872,.075,.027,.311,'iron',0x575958,ch=.012)
            S.block(0,-.066,-3.443,.058,.021,.078,'paint',0xbec1b9)

def priorite(S,x,y,ang):
    z=S.pole(x,y,2.524)
    with S.local(x,y,z+2.199,ang):
        def face(r,front,col):
            S.panel3([(-r*.866,front,r*.5),(0,front,-r),(r*.866,front,r*.5)],'paint',col)
        p=[(-.421,.243),(0,-.486),(.421,.243)]
        S.prism(p,-.072,-.021,'iron',0xa8aba3,1)
        if S.low:return
        face(.482,-.073,BLANC);face(.468,-.08,ECARLATE);face(.327,-.084,BLANC)
        S.panneau(0,-.062,-.592,.482,.149,BLANC,OMBRE,.014)
        S.lettering('CÉDEZ LE PASSAGE',0,-.098,-.598,.393,.043,OMBRE)
        S.block(0,-.019,.098,.513,.06,.044,'iron',ACIER)
        S.block(0,-.019,-.17,.266,.06,.044,'iron',ACIER)


def racan(S):
    with S.house([],RACAN.x,RACAN.z,0,-76.56):
        S.section('06 · Allée Racan','Haies des entrées et joues des stationnements')
        steps(S,[(-37.697,-10.841),(-23.563,-10.873),(-5.011,-10.997)],.743,1.053)
        steps(S,[(-5.567,-10.906),(-5.696,-4.546)],1.048,1.261)
        steps(S,[(-2.688,-4.641),(7.412,-4.641),(14.456,-4.729)],1.167,1.401,0xadc481)
        steps(S,[(17.531,-4.688),(20.67,-4.719),(22.604,-4.698),(22.693,-10.478),
                 (32.129,-10.978),(43.618,-10.989)],1.223,1.325,0xb0cb76)
        steps(S,[(44.235,-10.626),(44.206,-5.095)],1.232,1.176)
        shrubs(S,[(-13.573,-11.952,1.425,1.572),(-11.432,-11.912,1.212,1.477),
                (-8.743,-12.761,1.477,1.616),(-5.357,-12.473,1.274,1.387),
                (-1.573,-11.893,1.33,1.568),(2.123,-10.922,1.062,1.245),
                (4.031,-11.594,.984,1.413),(5.642,-11.942,1.257,1.316),
                (8.601,-10.967,1.258,1.23),(11.388,-11.953,1.38,1.472),
                (13.59,-12.433,.93,1.16),(17.504,-10.289,1.163,1.199),
                (19.16,-10.691,1.041,1.22),(22.249,-10.305,.987,1.466,0xc99661),
                (26.03,-15.73,1.924,1.577),(29.665,-13.859,1.354,1.494),
                (43.84,-11.348,1.295,1.319)])
        for u,v in [(-38.763,4.91),(-21.482,4.15),(14.471,3.55),(44.48,4.18)]:borne(S,u,-v,0)
        # Trunk position is in the projecting island, behind the sign, not
        # on the raised return of the access road.
        S.section('06 · Allée Racan','Éclairage et accès de la contre-allée')
        priorite(S,55.55,-6.42,-1.301)
        tulipe(S,46.122,-13.797,4.413)
        tulipe(S,34.121,-24.758,4.336)
        S.interdit(-21.552,-9.843,pi,2.273,'stop',sauf='SAUF PMR')
    with S.house([],0,0,0,0):
        shrubs(S,[(65.439,651.857,1.747,1.213),(61.49,652.331,1.601,1.413),
                  (73.5,649.092,1.172,1.16),(87.812,635.684,1.941,2.067),
                  (89.927,634.561,1.668,2.941),(92.045,635.322,1.836,2.531)])
        tulipe(S,*EST.xy(11.8,4.12),4.291)

def mistrais(S):
    with S.house([],MIST.x,MIST.z,0,51.781):
        S.section('07 · Mistrais','Contre-allée et terre-pleins plantés')
        steps(S,[(-32.316,-9.458),(-11.862,-9.448)],.792,1.053)
        steps(S,[(-7.611,-9.484),(4.213,-9.496),(10.283,-9.477),
                 (25.273,-9.622),(29.333,-9.424)],1.673,1.351,0xaed275)
        steps(S,[(-11.071,-9.588),(-11.224,-5.146)],1.277,1.238)
        for u in [-26.448,-21.476,-16.31,-6.002,-.713,4.02,9.117,14.08,19.388,24.49]:
            # Pollarded avenue trees, set just back from the clipped side.
            S.tree(u,-10.367,S.terrain(u,-10.367)-.079,S.rng.uniform(3.83,4.85),
                   S.rng.uniform(1.34,1.936),2)
        shrubs(S,[(-10.131,-6.827,1.341,1.429),(-9.236,-4.725,1.114,1.294),
                 (16.15,-7.157,.882,1.145),(16.181,-5.623,.723,1.003),
                 (27.112,6.42,1.173,1.334),(27.337,9.304,1.235,1.391),
                 (28.111,10.627,1.128,1.342),(29.127,9.734,.873,1.099),
                 (30.032,8.761,.853,1.212),(29.129,12.284,1.181,1.386)])
        tulipe(S,16.113,-3.929,4.146)
        tulipe(S,-9.072,-4.064,4.137)
        tulipe(S,-33.886,-7.392,4.266)
        S.interdit(11.637,-9.127,pi,2.432,'stop',sauf='SAUF PMR',radius=.281)
        S.interdit(32.163,13.438,-pi*.5,2.15,'park')
        for u,v in [(47.726,-.147),(47.762,-.99),(47.81,-1.881)]:
            if S.low:continue
            t=S.terrain(u,v)
            S.bac(u,v,t+.042,0x535f5b)
            S.obstacle(u-.26,u+.26,v-.303,v+.311,t,t+1.013,'Bac')
        S.section('07 · Mistrais','Pied des façades et chemin sur le talus')
        for i in range(3):
            # Two narrow concrete planters either side of the door apron.
            u=-21.91+19.372*i
            for side in (-1,1):
                a=u+side*2.674
                shrubs(S,[(a,3.019,.333,.486),(a+side*.682,3.015,.364,.497)])
        for x,y in [(8.91,21.219),(-13.527,19.109),(-30.438,18.014)]:
            tulipe(S,x,y,4.721)
        priorite(S,36.78,15.193,0)

def fougerais(S):
    with S.house([],FOUG.x,FOUG.z,0,51.7973):
        S.section('08 · Fougerais','Chemin inférieur · entrée et stationnement')
        for x,y in [(-15.354,-10.757),(18.671,-5.127)]:
            tulipe(S,x,y,4.231)
        S.interdit(-13.938,-10.534,pi,2.509,'stop',sauf='SAUF PMR')
        # Trimmed ivy covers the steep bank behind the end of the stalls.
        # The foot and upper edge follow the terrain, 2.5 m apart vertically.
        for u,v in [(-14.352,-6.142),(-6.142,.992),(.992,6.027)]:
            S.surface((u,-15.273),(v,-15.273),(v,-10.027),(u,-10.027),
                      'hedge',0xadc38c,.183,dist=.416)
        if not S.low:
            for i in range(1291):
                u=S.rng.uniform(-14.313,6.01)
                v=S.rng.uniform(10.071,15.576)
                k=.67+.31*min(1.,(v-10.)*.33)
                S.foliage(u,-v,S.terrain(u,-v)+.023,.766,.504,S.rng.uniform(-pi,pi),
                          S.rng.uniform(-.135,.214),mod(0xb9cc7c,k*S.rng.uniform(.804,1.14)))
        for i in range(14):
            u=-13.113+i*1.506
            S.shrub(u,-14.327,S.terrain(u,-14.327)-.286,1.431,S.rng.uniform(.85,1.218),
                    S.rng.choice((0x9bbe6a,0xc0c777,0xb7af6a)),1,False,.63)
        # The two collection chambers are separated from the parking row.
        # Their openings face the flared entrance at the bottom of the hill.
        S.surface((-38.64,-8.183),(-34.151,-8.183),(-33.71,-4.094),(-39.093,-3.741),
                  'beton',.548,.035,dist=.406)
        S.walk((-38.64,-8.183),(-38.917,-4.42),.093,'beton',.876,rise=.057)
        collecteurs(S,[(0,-37.459,-7.045),(2,-35.322,-7.03)],-1.583)
        tulipe(S,-39.044,-7.972,4.145)
        shrubs(S,[(-29.955,7.352,1.31,1.42),(-21.999,5.576,1.221,1.119),
                  (-22.366,7.824,1.45,1.274),(-23.04,9.335,1.247,1.789),
                  (19.725,-2.116,.942,1.11),(20.148,-4.567,1.391,1.476)])
    with S.house([],BAS.x,BAS.z,0,21.4687):
        S.section('08 · Fougerais','Haies et plantations au pied des balcons')
        # Incomplete line of cherry laurels at the setback from the hill.
        steps(S,[(-29.552,-9.141),(-17.463,-9.367),(-7.174,-9.469),
                 (7.843,-9.588),(22.674,-9.392)],2.301,1.676,0xb6cb76)
        shrubs(S,[(-14.613,6.051,1.313,1.487),(-12.993,6.423,1.36,1.188),
                  (-12.749,8.761,1.7,1.376),(-4.497,4.118,1.438,1.134),
                  (2.412,4.682,1.257,1.143),(4.476,5.061,1.162,1.441),
                  (6.218,4.655,1.214,1.386),(10.273,4.532,1.562,1.476),
                  (12.583,5.184,1.269,1.187),(18.413,4.946,1.172,1.523),
                  (19.85,5.615,1.341,1.378),(21.252,6.59,1.009,1.291)])
        tulipe(S,-28.138,3.839,4.302)
        tulipe(S,-5.363,3.6,4.572)
        tulipe(S,22.16,5.24,4.317)
        priorite(S,-33.419,4.619,pi*.5)
    with S.house([],HAUT.x,HAUT.z,0,51.1718):
        S.section('08 · Fougerais','Contre-allée haute · loggias et pignons')
        shrubs(S,[(-17.154,-3.377,1.572,1.493),(-15.245,-3.874,1.012,1.281),
                  (-13.841,-3.896,.839,1.573),(-3.92,-3.724,1.192,1.436),
                  (-2.228,-3.677,1.19,1.232),(.301,-3.912,.917,1.399),
                  (13.453,-3.909,1.162,1.563),(14.513,-3.655,.831,1.277),
                  (16.473,-5.175,1.063,1.343),(16.586,-6.935,1.148,1.44),
                  (16.583,-8.453,1.27,1.417),(16.618,-10.718,1.272,1.587)])
        tulipe(S,-12.544,9.235,4.299)
        tulipe(S,8.146,9.524,4.598)
        S.interdit(18.574,9.362,0,2.207,'stop',sauf='SAUF PMR')
    with S.house([],0,0,0,0):
        steps(S,[(-43.273,605.718),(-40.138,608.83),(-35.458,613.256)],1.243,1.347)
        steps(S,[(-37.166,591.947),(-34.929,596.867),(-33.522,601.257)],1.253,1.425)
        shrubs(S,[(-22.115,594.077,1.42,1.817),(-22.938,594.938,1.494,1.683),
                  (-24.478,595.651,1.161,1.314),(-26.436,603.919,1.111,1.789),
                  (14.517,609.635,1.017,1.461),(15.899,612.331,1.35,1.774)])
def build(S):
    trees(S)
    racan(S)
    mistrais(S)
    fougerais(S)
