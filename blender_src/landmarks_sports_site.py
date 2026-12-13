"""Shared models and contacts of three geographically distinct sports sites.

Local coordinates are in metres. Convert to east, north with the frame below.
The court and grass survey planes are the top surfaces of the models. The
terrain mask sits 5.3 to 7 cm below these surfaces to avoid z-fighting. Football and
rugby are in the lower town. Tennis is north of the COSEC on the plateau.
"""
from pathlib import Path
import math,sys
from math import pi
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmark_site as Q

OUT=Q.ROOT/'blender_src'/'landmarks_sports_grounds.json'
ANCHORS={'sports':(140.,985.,88.),'stade':(546.,124.,39.)}
COVERED={'sports':(328981,328982,328629),'stade':(11231798,327525)}
B=Q.Frame(135.,964.81,math.atan2(12.54,46.94))
H=B.local(-.422,-.071,.0108)
T=Q.Frame(145.23,1008.98,math.atan2(3.622,16.98))
P=Q.Frame(535.22,123.67,math.atan2(49.61,102.38))
R=Q.Frame(662.16,177.26,math.atan2(20.1,67.59))
V=Q.Frame(585.35,69.607,math.atan2(2.267,25.08))
# Long axis of the service building is slightly off the axis of the courts.
HOUSE_GRADE=(.00047,-.004528,89.0462)
HOUSE=Q.rect(-24.195,-10.186,24.223,10.258)
APRON=[(6.148,-16.861),(11.597,-16.861),(11.614,-13.534),
       (10.681,-10.065),(7.673,-10.065),(6.146,-13.273)]
ENTRY=Q.incline(-16.861,-10.065,88.647,89.164)
HUT=Q.rect(26.27,12.22,34.04,17.415)
HUT_ROOF=(-.0071,.096788,90.590775)
TENNIS=Q.rect(-17.65,-18.296,17.362,17.706)
TENNIS_Z=89.185
NETS=((-8.916,-.293),(8.589,-.293))
TENNIS_LINK=[(-3.39,-18.224),(2.83,-18.224),(8.71,-22.432),(5.774,-22.723)]
LINK_GRADE=Q.incline(-22.52,-18.225,89.086,89.184)
TENNIS_FENCES=(
    ((-2.67,-18.296),(-17.65,-18.296),(-17.65,17.706),
     (17.362,17.706),(17.362,-18.296),(2.618,-18.296)),
    ((-1.159,-18.296),(.981,-18.296)),
    ((-.142,-18.296),(-.142,17.706)))
TENNIS_BENCHES=[(-17.204,2.117),(.288,-.544)]
# Class 2 least-squares ground fits in these frames. More than one pitch can
# share a fence. They cannot share the same fitted plane without a step.
MAIN=(.000850,.000444,39.552735)
TRAIN=(-.001062,-.000199,39.405155)
BALL=(.006634,.001469,40.56405)
RUGBY=(-.001011,-.000376,39.308547)
EAST=[(55.268,-32.476),(55.392,-8.55),(57.81,-8.55),
      (57.81,10.34),(55.565,10.34),(55.673,34.55)]
WEST=[(-56.582,-31.873),(-56.478,-8.23),(-59.03,-8.23),
      (-59.03,11.84),(-56.298,11.84),(-56.191,35.583)]
PITCH=EAST+WEST[::-1]
HAB=[(-122.14,-38.62),(-56.655,-38.583)]+WEST+[
    (-56.178,41.59),(-91.01,48.15),(-100.3,46.98),(-117.41,43.85),(-122.14,43.85)]
CLAY=[(-147.41,-35.33),(-123.64,-35.84),(-123.62,26.87),(-147.76,26.85)]
BALL_PARK=[(-36.0,-64.33),(39.27,-62.99),(37.91,-17.71),(40.556,-17.67),
           (40.556,2.32),(37.62,2.31),(36.77,55.94),(-38.53,54.1)]
# Breaks are registered to openings in the scan. Post count and precise
# hinge details are inferred. One short section of wire separates the pitches.
RAILS=(
    (P,MAIN,EAST),
    (P,MAIN,WEST),
    (P,MAIN,[WEST[-1],(-13.516,35.193)]),
    (P,MAIN,[(-12.108,35.18),(52.878,34.574)]),
    (P,MAIN,[WEST[0],(-8.072,-32.086)]),
    (P,MAIN,[(7.554,-32.187),EAST[0]]),
    (P,TRAIN,[WEST[0],HAB[1],(-62.81,-38.592)]),
    (P,TRAIN,[(-65.21,-38.595),(-84.76,-38.606)]),
    (P,TRAIN,[(-89.86,-38.61),HAB[0],HAB[-1],HAB[-2]]),
    (P,TRAIN,[(-114.64,44.36),HAB[-3],HAB[-4],HAB[-5],WEST[-1]]),
    (R,RUGBY,[(-36.067,-58.9),BALL_PARK[0],(-1.34,-63.711)]),
    (R,RUGBY,[(1.97,-63.652)]+BALL_PARK[1:]+[(-38.495,51.97)]),
    (R,RUGBY,[(-38.262,43.42),(-36.366,-47.74)]))
# Goals face their local +Y direction. Two six-metre youth goals on each
# flank are shorter than the full-size goals by the main stand.
GOALS=(
    (MAIN,-52.862,1.836,-pi/2,7.32,2.44,2.727),
    (MAIN,52.087,1.371,pi/2,7.32,2.44,2.687),
    (TRAIN,-89.935,41.525,pi,7.32,2.44,1.237),
    (TRAIN,-90.193,-34.826,0.,7.32,2.44,1.343),
    (TRAIN,-117.934,15.804,-pi/2,6.,2.,2.8),
    (TRAIN,-117.791,-15.116,-pi/2,6.,2.,2.86),
    (TRAIN,-62.503,-16.131,pi/2,6.,2.,1.431),
    (TRAIN,-62.274,15.912,pi/2,6.,2.,1.289))
H_POSTS=((-0.78,43.941,42.277),(1.393,-51.98,42.31))
H_YAW=.02265
# Direction is toward the pitch, about the frame's vertical axis.
MASTS=(
    (P,MAIN,-41.035,36.69,pi-.16),(P,MAIN,-41.587,-33.259,-.16),
    (P,MAIN,29.746,36.116,pi+.136),(P,MAIN,29.142,-33.692,.136),
    (P,TRAIN,-122.367,2.069,-pi/2),(P,TRAIN,-58.277,1.984,pi/2),
    (R,RUGBY,-38.622,20.565,-pi/2),(R,RUGBY,-37.382,-30.581,-pi/2),
    (R,RUGBY,39.067,-29.4,pi/2),(R,RUGBY,37.924,21.648,pi/2))
SHELTERS=(
    (P,MAIN,-6.186,-32.127,0.,3.78),(P,MAIN,-.659,-32.127,0.,1.98),
    (P,MAIN,4.926,-32.154,0.,3.8),(R,RUGBY,37.85,-14.634,pi/2,2.42),
    (R,RUGBY,37.765,-2.116,pi/2,2.31))
R_BENCHES=[(-41.03,-41.3),(-40.976,-49.5),(38.25,-7.8)]
STAND_UPRIGHTS=(-11.83,-7.39,-2.93,1.54,6.01,10.43)
STAND_X=(-13.123,-11.855,10.484,11.756)
STAND_Y=(-40.436,-35.824)
STAND_Z=(41.293,39.421)
TERRACE=[(-13.404,-40.960),(12.147,-40.96),(12.151,-32.713),(-13.404,-32.764)]
TERRACE_Z=Q.incline(-40.96,-32.713,39.334,39.462)


def lower(z,d=.053):
    a,b,c=Q.plane(z)
    return (a,b,c-d)


def assemble():
    p=Q.Site()
    def pad(name,frame,xy,h,outer=None,fade=1.945,depth=.053):
        p.clear(name,frame,xy)
        p.stamp(name,frame,outer or xy,lower(h,depth),fade)
        p.floor(name,frame,xy,h)
    p.clear('La Joyeuse',H,HOUSE)
    p.stamp('La Joyeuse',H,HOUSE,HOUSE_GRADE,1.763)
    pad('La Joyeuse · seuil',H,APRON,ENTRY,fade=1.15)
    p.clear('Tennis · annexe',B,HUT)
    pad('Tennis · accès',T,TENNIS_LINK,LINK_GRADE,fade=1.31)
    pad('Tennis · courts',T,TENNIS,TENNIS_Z,Q.rect(-19.032,-19.674,18.75,19.09),1.837)
    for points in TENNIS_FENCES:
        p.edge('Tennis · grillage',T,points,.094,88.591,92.084)
    for x,y in NETS:
        p.solid('Tennis · filet',T,Q.rect(x-6.428,y-.061,x+6.428,y+.061),88.971,90.26)
    for x,y in TENNIS_BENCHES:
        p.solid('Tennis · banc',T,Q.rect(x-.253,y-.943,x+.253,y+.943),88.91,90.1)
    # Only the playing surfaces are cleared. Keep trees in the verge.
    pad('Pichard-Goujon · terrain stabilisé',P,CLAY,BALL,
        Q.rect(-148.88,-37.1,-122.81,28.136),1.372)
    pad('Pichard-Goujon · entraînement',P,HAB,TRAIN,
        [(-123.29,-39.81),(-55.44,-39.81),(-55.03,42.58),(-91.03,49.34),
         (-100.46,48.26),(-117.66,45.11),(-123.29,45.11)],1.26)
    # Apply the lower stand terrace last. It adjoins the upper pitch and
    # must retain its grade beneath the three shelters.
    pad('Pichard-Goujon · honneur',P,PITCH,MAIN,
        [(56.4,-33.72),(56.48,-9.62),(58.92,-9.62),(58.92,11.55),
         (56.71,11.55),(56.83,35.71),(-57.39,36.75),(-57.39,13.07),
         (-60.21,13.07),(-60.21,-9.48),(-57.65,-9.48),(-57.72,-33.03)],1.38,.07)
    pad('Pichard-Goujon · tribune',P,TERRACE,TERRACE_Z,fade=1.23)
    pad('Rivery Santerre · rugby',R,BALL_PARK,RUGBY,
        [(-37.21,-65.54),(40.49,-64.19),(39.14,-18.9),(41.79,-18.89),
         (41.79,3.54),(38.81,3.52),(37.95,57.11),(-39.79,55.33)],1.476)
    for f,h,pts in RAILS:
        p.edge('Main courante · terrain',f,pts,.094,38.613,40.624)
    for h,x,y,a,w,goal,d in GOALS:
        q=P.local(x,y,a)
        p.solid('But de football · filet',q,Q.rect(-w*.5-.061,-d,w*.5+.061,.059),38.96,Q.height(h,x,y)+goal)
    for x,y,z in H_POSTS:
        q=R.local(x,y,H_YAW)
        for u in (-2.8,2.8):
            p.solid('Rugby · poteau',q,Q.disc(u,0.,.161,10),38.841,z+5.254)
    for f,h,x,y,a in MASTS:
        p.solid('Mât de stade',f,Q.disc(x,y,.158,10),38.816,55.92)
    for f,h,x,y,a,w in SHELTERS:
        p.solid('Abri de touche',f.local(x,y,a),Q.rect(-w*.5,-1.546,w*.5,-.057),38.816,41.257)
    for x,y in R_BENCHES:
        p.solid('Rugby · banc',R,Q.rect(x-.253,y-.946,x+.253,y+.946),38.81,40.16)
    a,b,c,d=STAND_X
    u,v=STAND_Y
    top,bottom=STAND_Z
    profile=Q.incline(u,v,top,bottom)
    p.floor('Tribune · gradins et escaliers',P,Q.rect(a,u,d,v),profile)
    for x in (a,d):
        p.solid('Tribune · joue',P,Q.rect(x-.071,u,x+.071,v),39.,top+.1)
    p.solid('Tribune · dossier',P,Q.rect(a,u-.124,d,u+.059),39.,top+.265)
    for x in STAND_UPRIGHTS:
        p.solid('Tribune · portique',P,Q.rect(x-.097,u-.049,x+.097,u+.136),39.,44.23)
    p.clear('Bâtiment des terrains',V,Q.rect(-15.245,-6.326,12.61,7.884))
    p.solid('Annexe latérale',V,Q.rect(-15.341,-2.86,-12.58,2.377),40.9,46.154)
    return p


if __name__=='__main__':
    assemble().write(OUT)
