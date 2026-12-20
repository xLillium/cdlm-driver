"""Quarried track bed and rain-stained formwork concrete."""
import numpy as np
from materials import (dye, field, fractal, fracture, pixels, rng, runoff,
                       sandwich, save, settle, tint, unit)


def aggregate(n=768):
    # Crushed ballast. Split each tilted facet along a second cleavage
    # plane and bed the fragments in a mix of fines and iron dust.
    gap,k,u,v = fracture(n,48,50,.045)
    def sample():
        return rng.uniform(-1,1,2400).astype('f4')[k]
    edge = unit((gap-.03)*3.9)
    tilt = u*sample()+v*sample()
    facet = np.maximum(0,u*sample()+v*sample()-.093)
    rock = rng.standard_normal((n,n),dtype='f4')
    quartz = field(n,223)
    weather = field(n,9)
    palette = np.float32([[116,120,125],[143,130,117],[164,157,150],[115,110,110],
                          [101,102,107],[150,142,128],[139,132,137]])
    stone = palette[rng.integers(len(palette),size=2400)[k]]
    stone += tint((1,.99,.96),sample()*14+tilt*24-facet*35+quartz*10)
    color = dye(np.float32([66,61,57]),stone,edge)+tint((10,10,9),rock)
    height = edge*(1.85+.48*sample()+tilt*.62-facet*.78)+.084*rock+.096*quartz
    oxides = unit((weather+.53*quartz-.73)*1.31)*(1-.78*edge)
    color = sandwich(color,oxides,rock,((23,6,-6),(11,4,-3),(2,0,-2)))
    color = settle(color,height,weather,rock,1.31,.32)
    save('ballast',color,height,.86,223-29*edge+9*quartz+8*rock+12*oxides)


def concrete(n=1024):
    x,y = pixels(n)
    patch = fractal(n)
    laitance = fractal(n,9,6,.79)
    grit = rng.standard_normal((n,n),dtype='f4')
    sand = field(n,353)
    pores = unit((sand+.42*grit-1.38)*1.52)
    # Offset the mould in both directions so the tile border is interior.
    u = abs((x*4+.0013*laitance+.19)%1-.5)
    v = abs((y*3+.0021*laitance+.28)%1-.5)
    r = np.hypot(u,v*1.333)
    tie = unit((.024-r)*152)
    washer = unit((.005-abs(r-.031))*264)
    seam = unit((v-.495)*250)+.68*unit((u-.496)*355)
    board = field(n,137,19)
    water = unit((field(n,39,4)*.69+field(n,135,6)*.31+.25*patch-.61)*.93)
    color = np.float32([204,198,185])+tint((5,4,2),patch)+tint((3,4,6),laitance)
    color += tint((1,.97,.91),grit*6+board*3-11*seam-26*pores-39*tie+6*washer)
    color = dye(color,(129,128,112),water*.37)
    rust = (tie+.31*washer)*unit(.68+.32*patch+.19*sand)
    color = sandwich(color,rust,sand,((-11,-24,-27),(-4,-13,-22),(-1,-5,-11)))
    source = rust+seam*unit(board*.43+.16*patch-.41)
    color = runoff(color,source,field(n,24,9)*1.58+board*.44,104,.97)
    height = .08*patch+.07*laitance+.067*grit+.043*sand-.26*seam
    height += -.33*pores-.72*tie-.105*water+.12*washer
    save('concrete',color,height,.92,214+grit*6+patch*7+14*pores-15*water+10*tie)


if __name__=='__main__':
    aggregate()
    concrete()
