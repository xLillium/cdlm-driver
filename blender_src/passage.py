"""Langeais — D 952 level crossing. Blender Z up, approach from negative Y."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from kit import *

S=Kit('passage')
b=S.block;t=S.beam
ink=0x232323;steel=0x8a8b86;red=0xc1291f;cream=0xeaeae4;blue=0x31393f
S.item('01 Pied et coffret','BrakeHousing')
b(0,0,.065,.66,.65,.16,'matte',0x969187,.043)
b(0,0,.164,.48,.46,.046,'iron',0x5e5c55,.023)
for x in [-.177,.177]:
    for y in [-.17,.17]:
        t((x,y,.17),(x,y,.208),.037,'iron',steel,sides=6)
b(0,0,.59,.312,.35,.814,'paint',0x655f59,.032)
b(0,.01,1.016,.428,.355,.441,'paint',0x655f59,.048)
b(0,.01,1.241,.45,.377,.036,'iron',steel,.033)
b(0,-.181,.57,.27,.012,.67,'paint',0x7d7772,.015)
for j in range(5):b(0,-.19,.76-j*.026,.157,.008,.013,'matte',ink)
b(.116,-.198,.455,.027,.039,.084,'iron',ink)
b(-.049,-.196,.472,.10,.018,.104,'paint',0xc4bda8)
t((0,-.267,1),(0,.255,1),.115,'iron',steel,sides=18)
t((0,-.221,1),(0,-.172,1),.203,'iron',ink,sides=20)
# Crossarm, hinge, stainless tabs, bolts, counterweight and prismatic reflectors.
S.item('02 Lisse articulée','CrossArm',(0,-.27,1))
b(-2.256,-.27,1,4.613,.078,.115,'paint',cream,.008)
b(.245,-.27,1,.54,.11,.14,'iron',steel,.01)
b(.409,-.27,.975,.238,.174,.26,'iron',blue,.017)
for end in (-.555,-.429,-.248,-.045,.082,.258):
    b(end,-.27,1,.035,.092,.121,'iron',steel,.007)
    t((end,-.337,1),(end,-.308,1),.031,'iron',ink,sides=8)
for i in range(6):
    x=-.82-i*.715
    b(x,-.27,1,.343,.08,.117,'paint',red,.005)
    for k in [-1,1]:
        b(x,-.27+k*.043,1,.287,.009,.057,'paint',0xe9412a,.003)
        for j in [-1,1]:b(x+.076*j,-.27+k*.05,1,.006,.003,.052,'paint',0xb82119)
t((0,-.339,1),(0,-.307,1),.134,'iron',0x747871,sides=16)
t((0,-.359,1),(0,-.338,1),.086,'iron',0x3e3b35,sides=6)
S.item('03 Signal et sonnerie','CrossSignal')
x=.32;y=-.61
S.lathe(x,y,[(0,.18),(.115,.18),(.19,.109),(.89,.106),(.95,.079),(2.82,.079),(2.86,.07)],'iron',steel,n=12)
for h in (1.09,1.24,2.38):S.lathe(x,y,[(h,.086),(h+.035,.086)],'iron',ink,n=12)
b(x,y-.092,1.46,.27,.156,.39,'paint',0xbfc4c1,.021)
b(x,y-.174,1.46,.24,.009,.33,'paint',0xd6d2c4,.004)
b(x,y-.183,1.49,.18,.009,.04,'paint',0x3c3934)
S.lathe(x,y,[(2.85,.04),(2.885,.058),(2.91,.132),(2.94,.131),(2.98,.116),(3.017,.055),(3.019,.008)],'iron',0x666560,n=22)
for sign in (1,-1):
    h=2.276
    def disc(a,b,d,c):
        t((x,y+sign*a,h),(x,y+sign*b,h),d,'paint',c,sides=32)
    disc(.081,.134,.637,0xe6e1d4)
    disc(.134,.147,.611,ink)
    disc(.147,.226,.329,0x35312e)
    disc(.226,.235,.281,ink)
    # Sheet-metal hood with a rolled edge.
    for i in range(14):
        a=pi*i/14;q=a+pi/14
        r=.169
        t((x+r*cos(a),y+sign*.283,h+r*sin(a)),(x+r*cos(q),y+sign*.283,h+r*sin(q)),.013,'paint',ink,depth=.224,ref=(0,1,0))
        t((x+r*cos(a),y+sign*.39,h+r*sin(a)),(x+r*cos(q),y+sign*.39,h+r*sin(q)),.012,'iron',blue,sides=6)
S.item('03 Signal et sonnerie','CrossLight')
for sign in (-1,1):
    t((x,y+sign*.235,2.276),(x,y+sign*.248,2.276),.25,'glass',0xeb2e17,sides=28)
S.write('Estimated steelwork dimensions. Opposed half barriers. 4.56 m rotating arm, local X. Real D 952 crossing location from IGN.')
