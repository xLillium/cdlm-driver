"""Touraine pavements, paint and edging. Y runs down the source bitmap."""
import numpy as np
from materials import (courses, dye, field, fractal, fracture, limestone,
                       pixels, rng, save, settle, tint, unit)


def setts(n=1536):
    # The 17 by 18 running bond is shared by the road and the older footpaths.
    d,k,_ = courses(n,17,18,1.14,10)
    grit = rng.standard_normal((n,n),dtype='f4')
    weather = fractal(n,6,7)
    grain = field(n,403)
    pits = unit((field(n,221)+.47*grain-1.11)*1.44)
    spall = unit((field(n,132)+.27*grit-.91)*1.47)
    d -= .64*grain+.31*grit+spall*4.8+.93*pits
    face = unit((d-.81)/2.54)
    bevel = unit((d-1.22)/6.43)
    polished = unit((d-4)/16)*unit(.87+.16*weather-.42*pits)
    lip = np.exp(-((d-5.7)/2.61)**2)
    slope = rng.standard_normal(17*18,dtype='f4')[k]
    height = bevel*(2-bevel)*1.16+face*(.27+.126*slope)+polished*.081
    height += .052*grit+.09*grain+.071*weather-.19*pits-.26*lip*spall
    stone = limestone(n,k,17*18,True)
    stone += tint((1,.97,.94),weather*6.4+grain*6+lip*8.4-14*pits-7*spall+3*polished)
    sand = np.float32([115,98,79])+tint((11,10,9),field(n,156))
    color = dye(sand,stone,face)+tint((6,6,6),grit)
    color = settle(color,height,field(n,38)+.42*weather,grit,.59,.78)
    rough = 234-33*face-23*polished+7*weather+5*grain+12*pits
    save('setts',color,height,.91,rough)


def marking(n=768):
    # Voids expose mineral asphalt. The glass beads sit in surviving resin.
    grit = rng.standard_normal((n,n),dtype='f4')
    wear = fractal(n,4,7,.71)
    grain = field(n,368)
    void = unit((.71*grain+.54*field(n,102)+.36*wear+.43*grit-1.49)*1.61)
    bead = unit((field(n,304)+.29*grit-1.24)*2.34)*(1-void)
    resin = np.float32([242,241,233])+tint((3,4,6),wear)+tint((5,5,6),grain)
    road = np.float32([83,83,81])+tint((17,13,9),field(n,234))
    color = dye(resin,road,void)+tint((7,7,8),grit)+tint((17,19,23),bead)
    height = .09*grit+.108*grain+.22*bead-.64*void
    save('marking',color,height,.73,174+7*wear+6*grain-53*bead+34*void)


def sidewalk(n=1024):
    # Match the three by two saw cuts used by the CPU surface raster.
    x,y = pixels(n)
    dx = abs((x*3+.5)%1-.5)*n/3
    dy = abs((y*2+.5)%1-.5)*n/2
    grit = rng.standard_normal((n,n),dtype='f4')
    grain = field(n,492)
    patch = fractal(n,6,7,.73)
    joint = unit((3.1-np.minimum(dx,dy)+.34*grain)*.74)
    gap,k,_,_ = fracture(n,215,215,.073)
    fleck = unit((gap-.08)*2.52)*unit(.63+.27*grain+.22*patch)
    palette = np.float32([[170,159,142],[146,150,152],[186,179,161],
                          [106,101,94],[119,116,111],[138,127,107]])
    mineral = palette[rng.integers(len(palette),size=215**2)[k]]
    color = dye(np.float32([130,126,118]),mineral,fleck)
    color += tint((6,5,4),patch)+tint((1,.98,.92),8*grit+9*grain-42*joint)
    height = .102*grit+.172*grain+.361*fleck+.071*patch-.81*joint
    color = settle(color,height,field(n,27),grit,.56,.47)
    save('walkway',color,height,.76,207+7*patch+6*grain-17*fleck+25*joint)


def curb(n=1024):
    # Mesh V: .030-.095 is the face, .095-.099 is the chamfer, then
    # .099-.134 across the top. Keep the four metre cuts at U = k / 4.
    x,y = pixels(n)
    v = 1-y
    grit = rng.standard_normal((n,n),dtype='f4')
    grain = field(n,404)
    weather = fractal(n,5,7)
    u = x*4+.0018*field(n,51)
    block = np.floor(u).astype('i4')%4
    local = u%1
    chip = unit((field(n,174)+grain*.37-1.08)*1.43)
    cut = (.5-abs(local-.5))*n/4-.42*grain-2.37*chip
    face = unit((cut-1.73)/2.92)
    bevel = unit((cut-1.94)/5.8)
    arris = np.exp(-((v-.097+.00088*grain)/.0048)**2)
    spall = arris*unit((field(n,99,47)+.47*grain-.47)*1.31)
    wear = np.exp(-((v-.109)/.019)**2)
    scuff = unit(1-((local-.46)/.37)**2)*np.exp(-((v-.078+.021*(local-.42))/.009)**2)
    scuff *= (block==2)*unit(.57+.23*field(n,19,293)+.12*grit)
    feldspar = unit((field(n,282)+.35*grit-1.13)*1.7)
    mica = unit((grain+.34*grit-1.11)*1.21)
    stone = np.float32([[181,175,166],[193,179,157],[170,169,168],[187,172,160]])[block]
    stone += tint((7,6,4),weather)+tint((16,12,8),feldspar)-tint((35,32,28),mica)
    stone += tint((1,.97,.93),8*grain+9*arris+6*wear-32*spall)
    stone = dye(stone,(64,63,61),scuff*.78)
    color = dye(np.float32([97,88,73]),stone,face)+tint((8,8,8),grit)
    height = 1.24*bevel*(2-bevel)+.07*weather+.11*grain+.093*grit-.19*mica
    height += .24*arris-.71*spall+.08*feldspar
    color = settle(color,height,field(n,34),grit,.69,.66)
    rough = 229-31*face-17*wear-15*arris+8*grain+18*spall-27*scuff
    save('kerb',color,height,.86,rough)


if __name__=='__main__':
    setts()
    marking()
    sidewalk()
    curb()
