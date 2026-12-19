"""Additional live instrument lines for the Detour cut. Run with CUT=odyssey."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from studio import *

if root.name!='odyssey':raise RuntimeError('Set CUT=odyssey before printing the new parts.')
original=read('source-score')
strings,room_bus,percussion,tail=[timeline() for _ in range(4)]
# A quiet response to the main piano phrase in the first wide shot. On
# the approach to the kiosque the same intervals become short bow strokes.
for at,k,v,d in [(4.73,54,.116,.61),(5.27,57,.15,.97),(6.51,56,.128,.52),
                 (7.02,52,.097,.87),(8.03,47,.165,1.36),(9.51,44,.115,.59)]:
    note(strings,'cello',at,k,v,d,.29,attack=.13,release=.22)
for j,(at,key) in enumerate([(19,52),(20,54),(21,54),(22,50),(23,50),(24,45),
                            (25,45),(26,52),(27,52)]):
    for i,interval in enumerate([0,7,12,7]):
        off=[-.007,.003,-.008,.004][i]
        note(strings,'cshort',at+.25*i+off,key+interval,.124*[1,.6,.81,.45][i],
             .277,-.39,1+i%2,.003,.121)
for j,(offset,k) in enumerate([(0,73),(.25,76),(.5,78),(.875,76),(1,73),(1.5,71),
                               (1.75,68),(2,71),(2.5,76),(3,80),(3.25,76)]):
    note(strings,'vshort',24.5+offset,k,.116,.36,.33,1+j%2,.004,.163)
    note(strings,'cshort',24.5+offset+.014,k-24,.107,.37,-.31,1+j%2,.005,.14)
# A restrained brass pickup over the movie house, then the open fifth
# on the cut to the sun. The quarter-note triplet counters the wheel pulse.
for at,k,v,d in [(45.96,47,.091,1.79),(47.96,49,.108,1.5),(49.99,44,.136,1.51),
                 (52,50,.184,1.92),(53.99,52,.124,1.58),(56.02,45,.109,3.54)]:
    note(room_bus,'horn',at,k,v,d,-.16,attack=.157,release=.29)
    note(room_bus,'horn',at+.016,k+7,v*.87,d,.25,attack=.20,release=.32,tune=.025)
for at,k,d in [(47.675,64,.28),(48,66,.68),(48.666,69,.65),(49.333,73,.61),
               (50,76,.53),(50.5,73,.51),(51,80,.453),(52,81,1.27),
               (53.5,78,.58),(54,76,.754),(54.835,71,.623),(56,69,2.73)]:
    note(strings,'violin',at-.019,k,.117,d,.184,attack=.091,release=.185)
    note(strings,'cello',at+.014,k-24,.089,d,-.28,attack=.067,release=.156)
# Single-shell drum accents, separated from the main kit.
for i,at in enumerate([.759,1.504,2.006,9.264,12.009,14.074,17.503,19.006,23.041,24.512,
                       26.004,26.764,27.509,35.241,36.008,38.007,39.757,42.01,43.017,
                       44.51,45.261,46.006,47.51,48.007,49.015,49.501,50.006,50.511,51.016,52,56]):
    heavy=at in [2.006,12.009,17.503,26.764,36.008,38.007,46.006,49.015,52,56]
    if heavy:drum(percussion,at,'bdrum3_fff_1',.144,-4,.04)
    drum(percussion,at,'EthnicLargeMallet_hit_ff_'+str(1+i%2),.098 if heavy else .069,
         -3-(i%3)*1.5,.34*(-1)**i)
for at,amp,d in [(4,.047,1.09),(17.504,.04,1.19),(26.754,.035,.87),(28.504,.053,.68),
                 (36.009,.052,.629),(45.99,.052,.83),(49,.032,.87),(51.485,.056,.964),(55.99,.058,.922)]:
    drum(percussion,at,'susp_hit_hardmall_mf',amp,-4,.043,d,True)
strings=eq(strings,139,'high')
room_bus=eq(room_bus,89,'high')
percussion=eq(percussion,33,'high')
tail=room(strings*.48+percussion*.37+room_bus*.53,2.77,166,7550)
extra=percussion+strings+room_bus+tail
envelope(extra,0,1,11,1,21,.93,25,1.06,28.46,.92,32,.54,35.1,1,46,.97,
         49,1,51.45,1.06,51.56,.04,51.97,.04,52.012,1.16,55.77,.82,56,1,59,1,59.94,0)
write('overture',extra)
write('score',original*.985+extra*.84)
