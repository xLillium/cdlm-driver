"""Original residential finishes for the hillside, at physical UV scales.

Run with Python in the project environment. No sampled photographic input.
"""
import numpy as np
from PIL import ImageFile
ImageFile.MAXBLOCK=max(ImageFile.MAXBLOCK,8388608)
import landmark_materials as m

def crepi():
    m.begin(1024,4330)
    # Sprayed fine render. Droplets, pitting, trowel marks and dull speckle.
    F,N=m.field,m.noise
    blot=F([4,8,19,43],[.38,.29,.26,.17])
    grain=N(1024)
    pit=np.clip((.46*N(441)+grain*.87)-1.12,0,1.3)
    streak=N(158,7)*.28+N(511,23)*.45
    body=.91+.047*blot+.015*streak+.043*grain-.098*pit
    rgb=m.tint((246,242,233),body)
    m.export('crepi',rgb,.21*streak+.27*blot+.63*grain-.82*pit,.89+.07*grain,2.38)
def brut():
    m.begin(1024,4830)
    F,N,C=m.field,m.noise,m.clamp
    grain=N(1024);whorls=F([4,18,55,98],[.57,.29,.17,.1])
    streaks=.69*N(113,6)+.38*N(252,13)+.18*N(490,26)
    pock=C(N(560)*.58+grain*.32-.86)
    sand=F([412,761,1024],[.33,.16,.50])
    v=1-whorls*.055+grain*.061+streaks*.046-pock*.36
    rgb=m.tint((181,175,161),v)+m.tint((5,8,8),whorls)
    m.export('beton',rgb,sand*1.52+whorls*1.8-2.32*pock,.83+.118*grain,2.7)

def muret():
    m.begin(1024,1290)
    N,C,F=m.noise,m.clamp,m.field
    flour=F([8,34,168,740,1024],[.22,.13,.11,.41,.42])
    vertical=N(72,3)*.51+N(22,4)*.36+N(162,7)*.21+N(353,11)*.17
    stains=C(vertical*.91+.53*N(6)-.04+flour*.21)
    # The eaves of low boundary walls catch algae and grey runoff.
    pc=np.minimum(m.y,1-m.y)
    lip=C(.73+N(17)*.2-pc*2.96)
    stain=C(stains*.82+lip*.45+flour*.103)
    pits=C(N(415)-1.66)
    luma=1+.1*flour-stain*.385-pits*.19
    col=m.tint((198,189,172),luma)+m.tint((6,12,4),stain)
    m.export('muret',col,flour*1.32-pits*1.85+1.4*N(12),.89-.11*stain,2.61)

def shingle():
    m.begin(1024,6330)
    N,C,F=m.noise,m.clamp,m.field
    # 22 cm fibre-cement slate with a straight 15.4 cm exposed course.
    rows=20;cols=14
    y=m.y*rows+.004*N(225)+.006*N(77)
    j=np.floor(y)
    x=m.x*cols+.5*(j%2)+.005*N(38)+.003*N(103)
    i=np.floor(x);y%=1;x%=1
    v=m.rng.standard_normal((rows,cols))[j.astype(int)%rows,i.astype(int)%cols]
    vein=F([3,5,13,51,193,512],[.4,.28,.16,.23,.23,.17])
    micro=N(1024)
    lip=C(y*15)*C((1.-y)*34)
    edge=C(np.minimum(x,1.-x)*43)
    age=C(vein*.71+N(147)*.21+N(431)*.17-.24+micro*.1)
    l=(.49+.51*lip)*(.6+.4*edge)*(1+v*.061+vein*.09+micro*.117)
    color=m.tint((81,79,79),l)+m.tint((22,20,12),age)
    color+=m.tint((16,16,16),C(1.-abs(y-.937)*42))
    m.export('fibre',color,3.8*lip+edge*1.39+y*1.42+vein*.7+.27*micro,.763+age*.12+v*.058,3.08)
def jardin():
    m.begin(1024,8826)
    N,C,F=m.noise,m.clamp,m.field
    dry=F([2,4,9,21,52],[.47,.36,.19,.16,.16])
    fibre=N(734,512)*.52+N(1024)*.57
    stripes=N(9,3)*.061
    spot=C(dry*.67+.18+fibre*.14+N(164)*.26)
    y=.965+fibre*.184+stripes+N(201)*.075+N(27)*.04
    col=m.tint((102,126,60),y)+m.tint((58,35,27),spot)
    m.export('pelouse',col,1.63*fibre+dry*4.04,.91+.08*fibre,4.14)

if __name__=='__main__':
    for fn in (crepi,brut,muret,shingle,jardin):
        fn()
        print(fn.__name__,flush=True)
