"""Rue Carnot. Parking paint and the parked fleet share surveyed row axes.

The five north/south aisles and both entries remain the original OSM
routes. Measure the lines between them on IGN BD ORTHO in decimetres,
then keep the planted islands, lamp columns and trolley shelters free.
The number, models and colours of the cars are illustrative.
"""
from pathlib import Path
import math
import sys
sys.path.append(str(Path(__file__).resolve().parents[1]/'blender_src'))
from residence_site import Grid

F=Grid(1482,-826,30.9)
# u at the centre seam, v at the two ends of the stripes. Two noses
# meet at the seam. One letter per stall, '.' leaves the stall open.
# A missing side is a single row against the gallery or the east verge.
ROWS=[
    (-44.42,-54.78,-3.22,'','......c.....ctt.c.ec'),
    (-28.53,-56.84,-41.99,'..c..t','....t.'),
    (-13.27,-56.64,-41.92,'.c...t','......'),
    (-28.53,-36.47,-3.28,'..t..c..tec.e','..t.c...c.ett'),
    (-13.27,-36.38,-3.21,'tv.c.t....ct.','.e..c.....e.t'),
    (1.63,-35.92,-2.61,'..t..e....t..','c..c....tt...'),
    (16.71,-35.65,2.77,'..c..e....tc.c.','.t..c.....t.e..'),
    (31.7,-35.45,3.63,'...t..e....v..t','..e.c......ct.c'),
    (46.81,-35.21,4.49,'..v..c...t..e..','.....e..t..c...'),
    (62.02,-34.94,4.99,'.....c..c..t.t.',''),
]
WIDTH=4.93
TROLLEYS={-13.27:-17,16.71:-16.5,31.7:-16.5}
ISLANDS={-28.53:-25,-13.27:-30,1.63:-25,16.71:-30,31.7:-25,46.81:-25}
PAINTS=(0x73787b,0x354763,0x2d3946,0xc0c1ba,0xe6e1d7,0x813334,0x646b6b,0x273b50,
        0x273033,0xebe8de,0x972731,0xe9e5e0,0x446769,0x2e3336,0xc4c5c6)

def bays():
    for row,(u,a,b,left,right) in enumerate(ROWS):
        n=max(len(left),len(right))
        assert not left or not right or len(left)==len(right)
        for i in range(n):
            lo,hi=a+(b-a)*i/n,a+(b-a)*(i+1)/n
            skip=(u in TROLLEYS and lo<TROLLEYS[u]+2.72 and hi>TROLLEYS[u]-2.72 or
                  u in ISLANDS and lo<ISLANDS[u]+1.32 and hi>ISLANDS[u]-1.32)
            yield row,i,u,lo,hi,skip,left,right

def parked(place):
    for row,i,u,lo,hi,skip,left,right in bays():
        if skip:continue
        for sign,line in ((-1,left),(1,right)):
            if not line or line[i]=='.':continue
            k=line[i]
            angle=sign*math.pi/2+(math.pi if (row+3*i+sign)%7<2 else 0)
            paint=PAINTS[(row*7+5*i+sign*2)%len(PAINTS)] if k!='v' else 0xebe9df
            place(F,u+sign*WIDTH*.5,-(lo+hi)*.5,angle,k,paint=paint,private=True)

def paint(bar,white,faded):
    def stripe(a,b,w=.092,c=faded):bar([F.p(*a),F.p(*b)],w,c)
    for u,a,b,left,right in ROWS:stripe((u,a),(u,b),.082)
    for row,i,u,lo,hi,skip,left,right in bays():
        for sign,line in ((-1,left),(1,right)):
            if not line:continue
            far=u+sign*WIDTH
            if not i:stripe((u+sign*.043,lo),(far,lo))
            stripe((u+sign*.043,hi),(far,hi))
            if skip:
                stripe((far,lo),(far,hi))
                for j in range(3):
                    v=lo+(hi-lo)*(j+.5)/3
                    stripe((far-sign*.2,v+.27),(u+sign*1.52,v-.27),.126)
    # Access to the station and pedestrian zebra in front of the rotunda.
    for j in range(7):
        x,y=-6.66+j*.792,.71-j*.762
        stripe((x-.966,y-1.002),(x+.966,y+1.002),.44,white)
    for u in (-36.45,-20.56,-6.29,9.34,24.07,39.14,54.32):
        for d in ((1,) if u==-36.45 else (-1,1)):
            x=u-d*.673 if u!=-36.45 else u
            v=-17.4
            stripe((x,v+d*1.59),(x,v-d*1.372),.173,white)
            for sign in (-1,1):
                stripe((x+sign*.431,v+d*.622),(x,v+d*1.699),.19,white)
