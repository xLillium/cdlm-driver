"""Gare de Langeais. Axes of the passenger building in Lambert-93 metres.

U runs parallel to the tracks towards Tours. V increases towards the platforms.
The moving car, kerbs, paint, buildings and planting share these coordinates.
"""
import math
from residence_site import Grid
R=Grid(354.5,62.3,math.degrees(math.atan2(11.7,26.5)))
DATUM=43.85
ANNEXE=21602528
ARBRES=[(-73.422,-10.161),(-64.158,-10.233),(-55.072,-10.286),(-45.69,-10.441)]
JEUNES=[(-28.727,-25.796),(-20.963,-26.041),(-13.897,-26.076),(-6.035,-26.023)]
# start, end, outer edges in v and representative occupancy.
# Surveyed paint has gaps at the grass tongues and the bicycle entrances.
RANGS=[
    (21.076,59.113,-19.879,-14.659,'vt.c.cect.t.cec'),
    (49.043,59.159,-8.163,-3.279,'cct.'),
    (61.884,84.452,-8.254,-3.351,'et.tcc.ct'),
    (87.132,106.891,-8.427,-3.575,'ct.c..te'),
    (80.695,103.157,-24.731,-19.931,'v.cc.ce.c'),
    (80.695,103.157,-19.913,-15.065,'t.ct..t.e'),
    (105.564,130.518,-24.812,-19.97,'c..c....t.'),
    (105.564,130.518,-19.962,-15.033,'t..c......'),
    (71.254,108.581,-36.693,-31.579,'t.c..ectct.t.vc'),
    (111.106,130.935,-36.777,-31.656,'.tc...c.')]
# Parallel to the forecourt, then perpendicular to the western fence.
PARALLELES=(-33.075,4.729,-22.373,-19.941,'ect.ctt')
OUEST=[(-24.195,-14.879,'ct.c'),(-10.91,4.125,'cc..te')]
def recul(v):return -91.357+.033*v
