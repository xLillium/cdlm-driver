"""Survey planes shared by the estate, parking, markings and footways.

u increases along the survey row, v to the right as seen from above.
Blender's local Y is -v. This file must work in standard Blender Python.
"""
from math import cos,sin,radians

class Grid:
    def __init__(self,x,z,degrees):
        self.x=x;self.z=z
        self.angle=radians(degrees)
        self.c=cos(self.angle);self.s=sin(self.angle)
    def p(self,u,v):
        return (self.x+u*self.c+v*self.s,self.z-u*self.s+v*self.c)
    def uv(self,x,z):
        return ((x-self.x)*self.c-(z-self.z)*self.s,(x-self.x)*self.s+(z-self.z)*self.c)
    def rect(self,a,b,i,j):
        return [self.p(u,v) for u,v in [(a,i),(b,i),(b,j),(a,j)]]
    def xy(self,x,y):
        a,b=self.p(x,-y)
        return a,-b

MIST=Grid(27,-674,51.781)
RACAN=Grid(88,-681,-76.56)
FOUG=Grid(-27,-633.5,51.7973)
BAS=Grid(-6,-592,21.4687)
HAUT=Grid(35,-633,51.1718)
EST=Grid(54.172,-649.874,-38.5)

# Frame, limits along the kerb, near and outer v, count, visual occupancy.
# Rows follow the paint breaks and planted islands, not a regular parking lot.
# Vehicle positions and paint wear are illustrative. A dot leaves a bay empty.
BAYS=[
 (MIST,-32.563,-11.762,3.54,8.743,8,'c..te.ct'),
 (MIST,-7.743,8.439,3.54,8.632,6,'.t.ccc'),
 (MIST,8.439,14.949,3.54,8.632,2,'..'),
 (MIST,17.274,29.363,3.54,8.753,5,'.e.tc'),
 (FOUG,-30.168,-16.89,4.914,9.913,5,'..cc.'),
 (FOUG,-16.89,-13.528,4.914,9.913,1,'.'),
 (FOUG,-13.528,17.974,4.914,9.913,12,'ct..e.tcc..t'),
 (RACAN,-37.862,-22.913,4.798,10.168,6,'e...tt'),
 (RACAN,-20.218,-5.178,4.817,10.277,6,'.c.te.'),
 (RACAN,23.591,43.621,4.826,10.321,8,'ccct..t.'),
 (BAS,-24.587,23.505,3.465,8.577,19,'e.c.c..e..tc.te.vc.'),
 (HAUT,-17.517,27.754,-3.522,-8.704,18,'..tt.cc.e.t.c..v..'),
 (EST,-5.834,3.737,-2.698,-7.762,4,'.cc.'),
 (EST,18.792,28.563,-2.667,-7.708,4,'.ecc')]
for frame,u,r,i,j,count,cars in BAYS:
    assert len(cars)==count and 2.3<(r-u)/count<3.38


PERIMETER=[(-64.75,-639.263),(-29.898,-666.792),(8.291,-696.221),
           (32.036,-712.945),(52.439,-725.846),(71.731,-735.871),
           (80.299,-702.166),(90.868,-656.407),(96.925,-630.751),
           (94.962,-625.112),(77.345,-622.437),(44.996,-605.393),
           (21.813,-590.322),(-28.35,-571.607),(-37.052,-576.252),
           (-41.735,-587.845),(-50.697,-608.935)]
