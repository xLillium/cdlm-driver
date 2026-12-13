"""Bridge banks and Piste du pont survey. EN offsets in metres, z in NGF.

The north coordinate frame uses the same lateral and longitudinal basis as
the bridge, with its zero at the end of the last span. The southern coordinate
frame faces away from the bridge. Stair Y is positive towards the retaining wall.
Write only the additional masks used by the road/terrain build, never GIS data.
"""
import sys,math
from pathlib import Path
from math import sin,cos,pi
sys.path.insert(0,str(Path(__file__).resolve().parent))
import landmark_site as Q

OUT=Q.ROOT/'blender_src'/'landmarks_approach_grounds.json'
NORTH=(-201.65865,-417.28144,46.2436)
SOUTH=(-35.3853,-736.5387,46.2101)
ANGLE=math.atan2(SOUTH[0]-NORTH[0],NORTH[1]-SOUTH[1])
N=Q.Frame(*NORTH[:2],ANGLE)
S=Q.Frame(*SOUTH[:2],ANGLE+pi)
STAIR=N.local(19.387,55.203,math.atan2(7.828,-5.061))
FIRST,LAST=-.452,6.319
SURVEY_HI=45.274
# Grading in the game places the upper kerb 0.66 m below this reading.
# The body of the staircase and return wall meet the playable upper surface.
LO,HI=40.942,44.613
Y0,Y1=-2.004,.716
STEPS=24
STAIR_PLANE=Q.ramp(FIRST,LAST,HI,LO)

# NGF elevations on measured copings, before any tie into the road surface.
# Values at the ring are adjusted independently to the conditioned road.
PARAPET=[
 (-33.44,52.83,45.695),(-30.84,52.84,45.712),(-27.94,53.08,45.777),(-25.02,53.39,45.822),
 (-21.96,54.13,45.868),(-19.16,54.83,45.834),(-17.54,55.24,45.817),(-16.07,55.68,45.823),
 (-14.50,56.43,45.811),(-12.93,57.31,45.803),(-9.86,59.23,45.771),(-8.12,60.25,45.794),
 (-6.75,60.97,45.805),(-4.11,61.83,45.713),(-2.61,62.38,45.694),(.80,62.64,45.674),
 (3.20,62.33,45.659),(4.76,61.78,45.688),(6.53,61.28,45.678),(8.41,60.41,45.7),
 (9.27,59.95,45.732),(11.15,58.45,45.781),(12.65,57.17,45.808),(13.76,56.05,45.831),
 (15.53,54.44,45.794),(17.24,53.47,45.771),(18.70,52.06,45.742)]
# The eastern bank has a low coping above the revetted slope. The last point
# ends before the turf access rejoins the top of the embankment.
QUAI=[
 (30.48,11.284,44.667),(35.438,10.474,44.67),(41.783,9.705,44.486),(47.694,8.874,44.321),
 (54.241,8.068,44.211),(60.26,7.23,44.081),(65.823,6.391,43.976),(69.216,5.984,43.939),
 (74.829,5.428,44.019),(83.968,4.207,44.041),(95.881,2.658,44.031),(102.382,1.955,44.044),
 (110.933,.902,44.027),(116.822,.189,44.038),(122.819,-.438,44.033),(132.271,-1.152,44.063),
 (140.973,-1.621,44.079),(146.944,-2.015,44.118),(153.297,-2.187,44.161),(160.03,-2.316,44.203)]
# Below the flared western sweep are two distinct limestone terraces and
# the unpaved towpath, not a second bridge approach.
WEST_LOWER=[
 (-37.182,8.281,42.823),(-33.316,8.383,42.884),(-29.128,8.546,42.987),(-26.61,8.651,43.025),
 (-24.638,8.305,43.087),(-21.048,7.418,43.158),(-19.061,6.734,43.216),(-16.687,6.013,43.306),
 (-14.796,5.467,43.448),(-12.856,4.962,43.617),(-10.579,4.165,43.761),(-8.914,3.54,43.833),
 (-6.512,2.819,43.904),(-4.804,2.632,43.948)]
WEST_UPPER=[
 (-34.62,19.718,43.164),(-25.08,19.898,43.261),(-19.831,20.025,43.651),
 (-16.244,20.388,44.423),(-14.271,20.752,44.682),(-12.566,20.751,44.787),
 (-10.462,20.269,44.928),(-8.571,19.723,45.097),(-7.015,18.717,45.291),
 (-6.063,17.619,45.434),(-5.312,16.426,45.572),(-4.851,15.292,45.688),
 (-4.571,14.078,45.776),(-4.396,12.919,45.863),(-4.119,11.486,45.934)]

# Guardrail values here are shoe heights, not handrail heights.
RAILS_N=[
 [(-4.026,11.496,45.989),(-4.236,13.119,45.894),(-4.504,14.718,45.811),
  (-5.146,16.119,45.689),(-6.026,17.375,45.477),(-7.06,18.584,45.332),
  (-8.531,19.548,45.128),(-10.425,20.192,44.941),(-12.535,20.718,44.862),(-13.879,20.761,44.751)],
 [(4.026,11.499,45.991),(4.092,14.763,45.86)]]
RAILS_S=[
 [(-4.026,11.5,45.983),(-4.012,16.414,45.821),(-3.976,19.717,45.741)],
 [(4.026,11.5,45.983),(4.136,15.673,45.83),(4.163,19.416,45.731)]]

# LiDAR sample medians on the red cycleway. The engine already renders the
# paved route from OSM 364904252, 27016817 and 171599803.
MEASURED_CYCLE=[
 (24.031,50.695,45.27),(29.881,50.804,45.11),(35.731,50.913,44.71),
 (47.431,51.13,43.71),(56.206,51.293,42.84),(62.056,51.402,42.33),
 (64.981,51.456,42.21),(66.599,52.928,42.16),(66.598,55.109,42.1),(63.998,56.281,42.03),
 (58.318,57.497,41.9),(49.799,59.322,41.71),(38.44,61.755,41.39),
 (27.08,64.188,41.11),(20.89,65.425,40.97),(14.699,66.663,40.81),
 (14.08,69.427,40.78),(13.462,72.192,40.66),(13.598,75.016,40.52)]
CYCLE_WALL=[
 (16.792,61.575,42.159),(17.417,63.749,42.201),(17.896,64.183,42.264),
 (22.489,63.181,42.489),(26.145,62.446,42.595),(31.069,61.287,42.674),
 (39.728,59.429,42.621),(47.267,57.878,42.283),(54.067,56.483,41.978)]


# The height at each foot of the concrete traffic divider follows the grade
# raster's mixed road surface. Explicit values keep Blender builds deterministic.
RING_BASE=[44.50,44.35,44.13,43.94,43.89,44.03,44.13,44.24,44.64,
           44.81,44.80,44.79,44.77,44.74,44.73,44.73,44.71,44.69,44.66,
           44.61,44.60,44.59,44.60,44.59,44.61,44.61,44.64]
ROAD_DIVIDER=[(x,y,h+.627)for (x,y,z),h in zip(PARAPET,RING_BASE)]
CYCLE=[(x,y,{0:44.522,1:44.721,2:44.594}.get(i,z))for i,(x,y,z)in enumerate(MEASURED_CYCLE)]
# The central gap between the two bent pipes is offset from the landing.
# The path remains clear to a pedestrian with a .31 m collision radius.
CYCLE_BLOCKS=[(-2.976,-1.975,.736),(-2.976,.681,.736)]
TOP_RETAINING=[(-.516,.977,44.771),(.732,.977,44.792),(3.487,.955,44.863),
               (6.19,.924,44.894),(8.075,.865,44.817),(10.649,.818,44.634),
               (12.609,.471,44.322),(14.269,-.059,43.914)]


def segments(P,frame,label,path,width,bottom,extra=0.,block=True,clear=.0):
    for (x,y,z),(u,v,w) in zip(path,path[1:]):
        if clear:
            P.clear(label,frame,Q.span((x,y),(u,v),clear))
        if block:
            base=bottom if bottom is not None else min(z,w)-.647
            P.solid(label,frame,Q.span((x,y),(u,v),width),base,max(z,w)+extra)


def bank(P,frame):
    south=frame is S
    label='Culée sud' if south else 'Culée nord'
    # Stamp only the lower ground below the span. Support geometry extends down
    # to this plane. The higher road mesh has its own deck contact elevation.
    # Bury the rasterised grade change inside the abutment. A vertical change
    # exactly at the face would produce 1 m saw teeth through the facing.
    h=39.38 if south else 39.61
    xy=Q.rect(-9.,-9.73 if south else -10.961,9.,1.576)
    P.stamp(label+' · passage en contrebas',frame,xy,h,1.65)
    P.solid(label+' · corps en pierre',frame,Q.rect(-5.154,-.011,5.154,11.347),34.9,45.311)
    P.clear(label+' · culée',frame,Q.rect(-5.43,-.25,5.43,11.75))
    # No generated trees can be placed in these measured 45-degree rock faces.
    for side in (-1,1):
        xa,xb=sorted((4.885*side,(8.192 if south else 7.756)*side))
        lo,hi=sorted((4.446*side,(8.452 if south else 7.988)*side))
        bench=43.397 if south else 43.653 if side<0 else 43.563
        P.stamp(label+' · glacis sous perré',frame,Q.rect(lo,-.216,hi,4.089),
                Q.incline(-.216,4.089,h-.334,bench-.479),1.724)
        P.solid(label+' · perré',frame,Q.rect(xa,.141,xb,4.237),38.487,43.534)
        P.clear(label+' · perré',frame,Q.rect(xa,-.06,xb,4.652))
    for path in (RAILS_S if south else RAILS_N):
        segments(P,frame,label+' · garde-corps',path,.064,None,1.046,clear=.939)
    if south:
        for side in (-1,1):
            xa,xb=sorted((5.067*side,7.925*side))
            P.stamp('Banquette latérale',S,Q.rect(xa,4.232,xb,11.319),43.37,1.168)
            path=[(side*4.881,11.331,45.945),(side*4.64,16.073,45.783),
                  (side*4.677,19.927,45.681)]
            segments(P,S,'Murs en aile',path,.513,43.075)
        return
    P.stamp('Banquette de la rive droite',N,[(-8.438,4.013),(-5.27,3.346),(-5.247,11.409),
             (-6.317,17.713),(-8.73,19.174),(-11.473,18.897),(-11.367,5.348)],
            (.043,.017,43.931),1.212)
    P.stamp('Perré du côté amont',N,Q.rect(5.393,4.737,7.097,9.614),
            (.0,.072,43.512),1.269)
    segments(P,N,'Mur de soutènement sur la Loire',WEST_LOWER,.571,39.331,clear=.837)
    segments(P,N,'Terrasse sous la courbe',WEST_UPPER,.516,42.214,clear=.916)
    segments(P,N,'Couronnement de la levée',QUAI,.476,40.46,clear=.721)
    segments(P,N,'Séparateur du giratoire',ROAD_DIVIDER,.402,None,clear=.606)


def cycle_plane(a,b):
    x,y,z=a;u,v,h=b
    k=(h-z)/((u-x)**2+(v-y)**2)
    A=k*(u-x);B=k*(v-y)
    return A,B,z-A*x-B*y


def cycle(P):
    for i,(a,b) in enumerate(zip(CYCLE,CYCLE[1:])):
        width=4.047 if i<6 else 3.765 if i<16 else 3.412
        # The stamp is wider than the surfaced path so that both edges have
        # sound footing in the game's one-metre terrain and two-metre colliders.
        dx,dy=b[0]-a[0],b[1]-a[1]
        k=.63/math.hypot(dx,dy)
        ring=Q.span((a[0]-dx*k,a[1]-dy*k),(b[0]+dx*k,b[1]+dy*k),width)
        P.stamp('Piste du pont · lacet '+str(i+1),N,ring,cycle_plane(a,b),1.55 if i<5 else 1.424)
    segments(P,N,'Mur de la piste cyclable',CYCLE_WALL,.422,40.041,clear=.674)
    segments(P,STAIR,'Escalier · soutènement haut',TOP_RETAINING,.484,39.991,clear=.814)
    S0=STAIR
    # The upper step sits at the roadside grade. The foot lands on the measured
    # cycle lane. The red pavement is rendered independently by the city meshes.
    label='Raccourci sous la voie ferrée'
    P.clear(label,S0,Q.rect(-3.64,-2.712,11.73,1.073))
    P.stamp(label+' · palier haut',S0,Q.rect(-3.886,-2.425,FIRST+.016,.999),
            Q.ramp(-3.886,FIRST,44.538,HI),1.23)
    P.stamp(label+' · palier bas',S0,Q.rect(LAST-.126,-2.341,11.717,1.029),
            Q.ramp(LAST,11.717,LO,40.823),1.268)
    a,b,c=STAIR_PLANE
    P.stamp(label+' · assise',S0,Q.rect(FIRST+.129,Y0-.33,LAST-.094,Y1+.576),
            (a,b,c-.377),1.051)
    P.floor(label+' · seuil haut',S0,Q.rect(-1.765,Y0,FIRST+.024,Y1),HI)
    P.floor(label+' · degrés',S0,Q.rect(FIRST-.006,Y0,LAST+.012,Y1),STAIR_PLANE)
    P.floor(label+' · seuil bas',S0,Q.rect(LAST-.02,Y0,8.118,Y1),LO)
    for name,y in (('main courante',Y1-.066),('garde-corps',Y0+.033)):
        P.solid(label+' · '+name,S0,Q.rect(FIRST-.264,y-.046,LAST+.319,y+.046),LO-.246,HI+1.063)
    for x,y,w in CYCLE_BLOCKS:
        P.solid('Barrière en U',S0,Q.rect(x-.048,y-w*.5,x+.048,y+w*.5),44.22,45.443)


def assemble():
    P=Q.Site()
    bank(P,S)
    bank(P,N)
    cycle(P)
    return P


if __name__=='__main__':
    assemble().write(OUT)
