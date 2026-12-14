"""Shared survey frames for the hillside school and sports centre.

Use system Python to emit terrain stamps and pedestrian collision outlines.
All dimensions are metres, horizontal positions relative to the game's local
Lambert-93 origin. Constant heights here are NGF-IGN69, not local mesh Z.
"""
from pathlib import Path
import math,sys
from math import cos,sin,pi
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmark_site as Q

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'blender_src'/'landmarks_school_grounds.json'
ANCHORS={'college':(165.,719.,86.20),'gymnase':(150.,867.,86.28)}
COVERED={'college':(*range(328964,328972),329118,329119,20062938),
         'gymnase':(*range(328463,328468),328633)}
F=Q.Frame(158.22,773.87,math.atan2(.252,.968))
N=F.local(-34.055,-19.807,.1761)  # white covered courtyard
A=F.local(-10.40,-10.48,.1686)    # administration facade, +Y faces street
GATEWAY=(.0023,.0043,86.951)
WALK=[(3.127,20.697),(8.44,21.714),(21.72,43.545),(32.29,43.937),
      (32.38,46.283),(26.87,46.46),(34.57,62.76),(34.54,65.53),
      (14.018,65.277),(14.018,48.146),(-2.328,48.124),(-2.227,45.249),
      (15.977,45.43)]
SIDEWALK=[(44.337,26.917),(46.147,27.298),(40.874,43.422),(41.913,47.621),
          (41.76,51.363),(46.93,52.235),(47.163,55.551),(36.317,55.512),
          (35.411,46.321),(31.317,46.363),(31.304,44.109),(38.138,43.809)]
SIDEGRADE=(.00107,-.0031,87.237)
# Pavement grades fitted to classified ground points within the relevant polygons.
YARD=(.00324,.00137,87.25867)
COURT=(.00155,.00119,86.33389)
SKATE=(.00333,.00093,86.55535)
FIELD=(.00046,.00067,86.924)
CARPARK=(.00366,-.00662,86.986)
ENTRY=(.00403,-.01497,87.213)
APRON=[(-13.938,-.024),(23.764,-.024),(24.342,2.524),(18.114,3.994),
       (3.143,4.189),(2.916,6.117),(-13.939,6.117)]
SCHOOL=[(-49.48,-82.41),(-43.13,-82.42),(-43.22,-88.47),(-12.72,-88.31),
        (-7.92,-86.05),(22.91,-86.23),(25.91,-82.33),(25.91,-76.63),
        (16.71,-76.20),(12.48,-65.91),(1.59,-60.69),(-6.19,-45.88),
        (-6.35,-35.34),(-10.27,-15.71),(-10.4,-10.48),(-50.61,-17.29)]
PARK=[(21.,-26.09),(57.02,-20.47),(57.09,-3.3),(62.34,-2.14),
      (62.64,4.35),(55.48,4.2),(55.19,.33),(42.76,-1.69),(40.02,.64),
      (19.92,-3.64),(19.85,-8.25),(22.61,-8.55)]
BASKET=Q.rect(-65.67,21.69,-22.08,50.69)
CAGE=Q.rect(-62.16,57.22,-34.96,70.63)
CAGE_WALL=[(-59.94,59.86),(-56.86,57.91),(-40.04,57.91),(-36.88,59.86),
           (-36.88,67.63),(-40.05,69.91),(-56.89,69.91),(-59.94,67.63)]
COURT_BASKETS=[(x,y,di) for x in (-57.36,-31.37) for y,di in [(22.62,1),(50.05,-1)]]
COURT_GOALS=[(-64.27,35.88,1),(-24.68,36.57,-1)]
TRACK_GOALS=[(-45.,96.67,1),(-46.5,164.99,-1)]
T=F.local(-46.46,130.23,.017)
RADIUS=28.185
STRAIGHT=23.53
CANOPY_LEGS=[(5.0133*k+offset,side*4.884,5.0133*k+offset*2.83)
             for k in (-2,0,2) for offset in (-1.287,1.287) for side in (-1,1)]
TREES=[(-43.26,-29.89,6.20),(-37.39,-29.30,6.47),(-32.71,-28.39,6.05),
       (-43.07,-37.49,6.18),(-38.58,-36.92,5.98),(-32.49,-36.76,5.37),(-29.26,-36.16,4.92)]
TABLES=[(-38.66,-42.18),(-31.59,-42.),(-38.62,-51.91),(-31.37,-51.82)]
BENCHES=[(-43.489,-47.632),(-42.057,-61.883),(-42.661,-70.287),(-42.773,-78.573)]
SCHOOL_LIGHT=(15.68,6.244)
MAIN_COLS=[(x,y) for x in (1.744,6.738,11.727,16.826) for y in (-5.703,5.703)]
DINING_COLS=[-56.226+i*(-26.87+56.226)/7 for i in range(8)]
COSEC_COLS=[-2.446,4.684]
PAVILION_COLS=[47.842+i*(62.791-47.842)/4 for i in range(5)]
GYM_BOLLARDS=((11.14,25.094),(17.212,36.591),(21.873,43.976))
GYM_LIGHTS=((13.513,42.167),(30.062,48.276),(11.419,25.275))
CYCLES=[30.302+i*(33.274-30.302)/4 for i in range(5)]
CAGE_GOALS=((-59.94,1),(-36.88,-1))
BOUNDARY=[(-47.9,-82.25),(-47.92,-92.96),(66.45,-93.14),(77.69,-74.55),(79.39,-32.43)]
GATE=[(-10.14,-9.41),(-4.81,-9.41)]
GATE2=[(-2.31,-9.41),(-.32,-9.41)]



def track(r=RADIUS,n=32):
    return [(r*cos(a),side*STRAIGHT+r*sin(a)) for side,start in ((1,0),(-1,pi))
            for a in [start+i*pi/n for i in range(n+1)]]


def envelope(ring,padding):
    # For nearly rectangular sports courts the perimeter is padded just past
    # the edge of the paving, protecting vertices on the 1 m terrain raster.
    x,y=zip(*ring)
    return Q.rect(min(x)-padding,min(y)-padding,max(x)+padding,max(y)+padding)


def campus():
    p=Q.Site()
    def pad(name,frame,xy,h,outer=None,fade=2.35):
        p.clear(name,frame,outer or xy)
        p.stamp(name,frame,outer or xy,h,fade)
        a,b,c=Q.plane(h)
        p.floor(name,frame,xy,(a,b,c+.053))
    pad('Collège · cour et préau',F,SCHOOL,YARD)
    pad('Collège · stationnement intérieur',F,PARK,CARPARK)
    pad('Collège · parvis',A,APRON,ENTRY,fade=1.38)
    pad('Mistrais · plateau sportif',F,BASKET,COURT,envelope(BASKET,1.18),2.04)
    pad('Mistrais · city stade',F,CAGE,SKATE,envelope(CAGE,1.02),2.05)
    pad('Mistrais · piste et terrain',T,track(),FIELD,track(RADIUS+1.47),2.55)
    pad('Mistrais · ligne droite',T,Q.rect(25.179,-44.902,30.514,10.48),FIELD,
        Q.rect(24.67,-45.88,31.482,11.74),2.28)
    pad('Mistrais · entrée du COSEC',F,WALK,GATEWAY,fade=1.67)
    pad('Mistrais · allée annexe',F,SIDEWALK,SIDEGRADE,fade=.92)
    p.floor('Mistrais · seuil',F,Q.rect(36.131,54.127,55.014,55.544),87.351)
    p.solid('Mistrais · collecteurs',F,Q.rect(36.848,53.113,39.839,53.989),87.053,88.466)
    p.solid('Mistrais · borne',F,Q.rect(38.533,52.151,39.051,52.597),87.052,88.379)
    for x,y,tip in CANOPY_LEGS:
        p.solid('Préau · appui acier',N,Q.span((x,y),(x+.54*(tip-x),y),.149),86.65,90.13)
    for x,y,h in TREES:
        p.solid('Cour · érable',F,Q.disc(x,y,.166,8),86.63,87.05+h)
    for x,y in TABLES:
        p.solid('Cour · table',F,Q.rect(x-.763,y-1.37,x+.763,y+1.37),86.65,87.98)
    for x,y in BENCHES:
        p.solid('Cour · banc',F,Q.rect(x-.061,y-.989,x+.368,y+.989),86.62,Q.height(YARD,x,y)+.556)
    for x,y in MAIN_COLS:
        p.solid('Cour · poteau de galerie',F,Q.disc(5.401+x,-72.838+y,.142,8),86.817,91.46)
    for y in DINING_COLS:
        p.solid('Restaurant · poteau de galerie',F,Q.rect(-48.998,y-.077,-48.856,y+.077),86.717,89.824)
    p.solid('Parvis · lampadaire',A,Q.disc(*SCHOOL_LIGHT,.108,8),86.8,91.569)
    for line,frame in ((BOUNDARY,F),(GATE,A),(GATE2,A)):
        for a,b in zip(line,line[1:]):
            p.solid('Collège · clôture',frame,Q.span(a,b,.09),85.72,89.43)
    for x,y,d in COURT_BASKETS:
        p.solid('Plateau · panneau',F,Q.disc(x,y,.123,8),85.8,90.02)
    for x,y,d in COURT_GOALS:
        p.solid('Plateau · filet',F,Q.rect(x-.819*d,y-1.54,x+.056*d,y+1.54),85.8,88.39)
    for x,y,d in TRACK_GOALS:
        p.solid('Piste · filet',F.local(x,y,.017),Q.rect(-3.052,-.881*d,3.052,.057*d),86.62,89.07)
    for i,(a,b) in enumerate(zip(CAGE_WALL,CAGE_WALL[1:]+CAGE_WALL[:1])):
        # Small access gaps in the side barriers.
        if i in (0,4):continue
        p.solid('City stade · palissade',F,Q.span(a,b,.129),86.18,89.82 if i in (3,7) else 87.62)
    for x,d in CAGE_GOALS:
        p.solid('City stade · filet',F,Q.rect(x-1.128*d,62.415,x+.058*d,65.507),86.18,88.62)
    for x in COSEC_COLS:
        p.solid('COSEC · auvent',F,Q.disc(19.553+x,63.041,.131,8),87.135,89.94)
    for y in PAVILION_COLS:
        p.solid('Pavillon · auvent',F,Q.rect(-1.808,y-.06,-1.674,y+.06),86.975,89.211)
    for x,y in GYM_LIGHTS:
        p.solid('COSEC · lampadaire',F,Q.disc(x,y,.107,8),86.853,Q.height(GATEWAY,x,y)+4.898)
    for x,y in GYM_BOLLARDS:
        p.solid('COSEC · borne',F,Q.rect(x-.14,y-.14,x+.14,y+.14),86.921,Q.height(GATEWAY,x,y)+.268)
    for x in CYCLES:
        p.solid('COSEC · arceau à vélos',F,Q.rect(x-.032,60.644,x+.032,61.533),86.913,87.997)
    return p


if __name__=='__main__':
    campus().write(OUT)
