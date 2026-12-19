"""The Long Way. A 30-bar original instrumental at 120 BPM. Run from the repo root."""
from studio import *

# Bass, compact string voicing, wide brass open fifths, and sequencer notes.
F=(30,[45,49,56,61,69],[42,49],[66,73,76,80,81])
D=(26,[45,50,54,61,64],[38,45],[66,69,73,76,81])
A=(33,[45,52,56,61,66],[45,52],[64,69,73,76,80])
E=(28,[44,47,54,59,64],[40,47],[64,71,76,78,80])
B=(35,[42,47,54,57,62],[35,42],[62,69,71,74,78])
C=(25,[44,49,52,59,64],[37,44],[64,68,71,76,80])
As=(33,[45,52,57,61,71],[45,52],[64,69,73,76,83])
song=[
 (0,F),(2,F),(4,D),(6,A),(8,E),(10,C),
 (12,F),(14,D),(16,A),(18,E),(20,F),(22,D),(24,A),(26,E),
 (28,D),(30,A),(32,B),(34,C),
 (36,D),(38,E),(40,F),(42,A),(44,D),(46,E),(48,F),(50,C),
 (52,D),(54,E),(56,As)]
hits=[0,2,4,8,12,16,20,24,28.5,32,36,40,44,48,52,56]
roots={t:ch[0] for t,ch in song}
onsets=[]
drums,roomdrums,tops,swells=timeline(),timeline(),timeline(),timeline()
keys,strings,bow,horns=timeline(),timeline(),timeline(),timeline()
bass,wide,arp,hook=timeline(),timeline(),timeline(),timeline()

@lru_cache(None)
def kick(f):
    t=clock(.5)
    phase=t*f+3.45*(1-ex(t,.021))+.433*(1-ex(t,.0022))
    body=np.sin(tau*phase+.15)*ex(t,.098)
    beat=np.tanh(2.4*body+.48*ex(t,.013)*np.sin(tau*(t*126+3*(1-ex(t,.026)))))
    return (beat+.13*noise(t,2400,10500)*ex(t,.004))*fade(t,.00044,.15)

def low(time,v=1,root=30):
    onsets.append(time)
    add(drums,time,kick(round(49*.69+tone(root)*.31,1)),v*.53)
    if v>=.8:
        drum(roomdrums,time-.001,'EthnicLargeMallet_hit_ff_1',.265*v,-7,0,1.3)

def backbeat(time,v=1,big=False):
    t=clock(.495)
    phase=t*183+1.23*(1-ex(t,.0125))
    s=np.tanh(1.7*np.sin(tau*phase)*ex(t,.044))
    skin=noise(t,1180,12000,2)
    clap=.63*ex(t,.015)+.4*ex(abs(t-.012),.007)+.83*ex(abs(t-.024),.014)+.35*ex(t,.071)
    smack=s[:,None]*.64+skin*clap[:,None]*.28
    add(drums,time,smack*fade(t,.00055,.2)[:,None],v*.32)
    drum(roomdrums,time-.003,'snare3_fff_1' if big else 'snare3_f_1',.44*v,-3.3 if big else -1.5,-.05,.87)
    drum(roomdrums,time+.011,'snare3_rimshot_ff_1',.29*v,-5.7,.16,.53)
    if big:drum(roomdrums,time-.002,'tenor_ff_2',.29*v,-2.5,-.24,1.1)

def hat(when,v=1,wide=False,pan=0):
    t=clock(.41 if wide else .137)
    n=noise(t,6900,15500,2)
    tail=ex(t,.081 if wide else .018)
    metallic=np.sign(np.sin(t*4265)*np.sin(t*8560)+.33*np.cos(t*15955))
    metal=eq(metallic,[6700,16000],'bandpass')
    h=(n+.61*metal[:,None])*(tail*fade(t,.001,len(t)/R*.31))[:,None]
    add(tops,when,h,.073*v,pan)
def crash(when,v=1):
    drum(swells,when-.002,'crash_hit_mp_loose',.28*v,-1,-.28,3.8)
    drum(swells,when+.007,'susp_hit_hardmall_mf',.205*v,-3,.29,4.7)
def tom(when,v,n=0,pan=0):
    name=['tenor_ff_2','tenor_fff_1','EthnicLargeMallet_hit_ff_2','EthnicLargeMallet_hit_ff_1'][n%4]
    drum(roomdrums,when-.003,name,.68*v,[1.5,-3,-4,-7.5][n%4],pan,1.23)
def bomb(when,v=1):
    drum(roomdrums,when,'bdrum3_fff_1',v*.647,-7.5,-.1,3.4)
    drum(roomdrums,when+.009,'EthnicLargeMallet_hit_ff_2',v*.53,-10,.08,2.1)
    t=clock(2.9)
    y=(np.sin(tau*(t*37+3.8*(1-ex(t,.071))))+.16*noise(t,32,123))*ex(t,.36)*fade(t,.002,.82)
    add(swells,when,y,v*.32)

# The lamp, rotating dial and wheel each trigger a different drum head.
for i,(when,vol) in enumerate([(0,.96),(.75,.92),(1.5,.87),(1.75,.5),(2,1.03),(3.25,.78),(3.625,.5),(4,.81)]):
    tom(when,vol,i%4,.21*(-1)**i)
for when in [0,2,4,8,12,16,20,24,28.5,32,36,40,44,48,52,56]:
    bomb(when,1.08 if when in [0,12,36,56] else .61 if when in [4,8,32] else .78)
for when in [0,2,8,10,12,16,20,24,28.5,36,40,44,48,52,56]:crash(when,1 if when in (12,36,44,52) else .58)
for target in [2,4,8,12,20,24,28.5,33.5,36,44,48,52,56]:
    drum(swells,target-.018,'crash_hit_pp_loose',.15 if target in (4,8,33.5) else .21,-2.8,.21,1.41,True)
for when in [0,2,3.25,8,8.75,9.5,10,10.75,11.25,28.5,32,33,33.75,34,34.75,35.5,52,53,54,54.75,55.25,56]:
    low(when,.72 if when in (8.75,9.5,11.25,33,33.75,54.75,55.25) else .89)
# A broken first eight beats, then a straight dance pulse and a final double-time fill.
for bar,(at,ch) in enumerate(song):
    if not (12<=at<28 or 36<=at<52):continue
    for i in range(4):
        offset=i/2
        if at in (14,18,38,46) and i==2:offset+=.125
        if at in (26,50) and i==3:continue
        low(at+offset,1 if i==0 else .87,ch[0])
    if at in (12,16,22,36,40,44,48):low(at+1.75,.61,ch[0])
    if at in (14,18,38,46):low(at+.751,.62,ch[0])
    for i in range(2):
        if at==50 and i==1:continue
        backbeat(at+.5+i+.006,.83 if at<20 else .96,at>=36 or at%4==2)
    if at in (14,22,26,38,42,46,50):backbeat(at+1.375,.32)
    for i in range(16):
        if at==50 and i>10:continue
        if i%2==1 and at<20 and i not in (7,13,15):continue
        vol=[.39,.24,.77,.32][i%4]*rng.uniform(.82,1.16)
        hat(at+i*.125+(.008 if i%2 else 0),vol,i%4==2 and (i%8==2 or at>=20),np.sin(i*2.35)*.33)
    for i in [3,6,9,13]:
        drum(tops,at+.125*i+.009,'snare3_click_1',.125*rng.uniform(.65,1.08),i-6,.45*(-1)**i,.22)
for at in [8,10,34,54]:
    for j in range(8):
        if at in (10,34,54) and j>=6:continue
        tom(at+j*.25,[.62,.25,.32,.49,.59,.22,.46,.39][j],(j+2)%4,math.cos(j*2.1)*.52)
for at in [11,15,19,23,27,35,39,43,47,51,55]:
    stop=.52 if at in (11,35,55) else .98
    for j in range(8):
        if j*.125>=stop or (at in (15,23,39,47) and j<4):continue
        if j in (1,5) and at not in (27,35,51):continue
        tom(at+j*.125,.68*(.83 if j%2==0 else .59)+j*.03,j//2,(j-3.5)*.136)
    if at in [19,27,35,43,51]:
        for j in range(6):
            drum(roomdrums,at+.571+j*.0625,'snare3_f_'+str(j%2+1),.115+.034*j,j*.5-2,.31*(-1)**j,.38)

print('Percussion printed',flush=True)
def piano(time,key,vol,len_=2.9,right=0):
    note(keys,'piano',time-.003,key,vol,len_,right,1 if vol<.24 else 2,attack=.005,release=min(1.2,len_*.53))
def arch(at,bank,key,vol,length,p,art=1):
    note(strings,bank,at-.057,key,vol,length+.28,p,art,attack=.169,release=.34)
def short(at,key,v,channel,violin=False,alt=1):
    note(bow,'vshort' if violin else 'cshort',at-.019,key,v,.31,channel,alt,attack=.008,release=.165)
def brass(at,key,vol,duration,pan=0):
    note(horns,'brass',at-.057,key,vol,duration+.15,pan,attack=.05,release=min(.29,duration*.54))
    note(horns,'horn',at-.04,key+12,vol*.63,duration+.22,-pan,attack=.061,release=min(.37,duration*.56),tune=-.035)

# An answering phrase, first played on the upright, sung by the lead at speed.
theme=[(0,73,.97),(.75,76,.47),(1.25,78,.97),(2.5,76,.46),(3,73,.52),(3.625,71,.34),
       (4,69,1.28),(5,68,.49),(5.5,66,.69),(6.375,68,.34),(6.75,69,.38),(7.25,73,.47)]
for start,gain in [(4,.48),(20,.21),(28.5,.45),(36,.22),(52,.53)]:
    for delay,k,d in theme:
        if start==28.5 and delay>=5.6:continue
        if start==52 and delay>=4:continue
        piano(start+delay,k,gain*(.76+d*.18),d+1.21,.08)
for t,k,d,v in [(0,42,2,.32),(.03,54,2,.21),(2,54,2,.27),(4,38,3.2,.29),(4.017,57,2.7,.29),
        (6,45,2.84,.29),(8,40,2.6,.24),(10,37,2.12,.22),(28.5,38,3.2,.28),(30,45,2.3,.24),
        (32,47,2,.27),(34,49,1.6,.24),(52,38,2.9,.26),(54,40,2.33,.23),(56,45,4,.37),
        (56.024,52,3.95,.26),(56.037,61,3.78,.31),(56.065,69,3.78,.46),(57.25,76,2.75,.219)]:
    piano(t,k,v,d,-.115)
for at,(rootkey,voices,fifth,steps) in song:
    duration=3.54 if at==56 else 2.45 if at==28 else 1.53 if at in [10,34] else 2
    gain=.58 if at<4 else .8 if at<12 else .92 if at<28 else .76 if at<36 else 1
    arch(at,'cello',rootkey+12,.21*gain,duration,.27)
    arch(at,'cello',voices[1],.122*gain,duration,.47)
    arch(at,'violin',voices[3],.134*gain,duration,-.31)
    arch(at,'violin',voices[4],.156*gain,duration,-.08)
    if at in (0,2,8,12,16,20,24,36,40,44,48,52,54,56):
        brass(at,fifth[0],.30 if at in (0,12,36,52) else .236,1.55 if at in (0,52,56) else .92,.24)
        brass(at+.007,fifth[1],.134,1.19,-.3)
    if at in (14,18,22,26,38,42,46,50):
        for x in [0,.75,1.5]:
            brass(at+x,fifth[0],.174,.31,.16)
    if at in (6,8,10,32,34) or (12<=at<28 or 36<=at<52):
        for i in range(8):
            if at in (10,34) and i>=6:continue
            base=[rootkey+12,fifth[1],rootkey+24,voices[1],rootkey+12,rootkey+24,fifth[1],voices[2]][i]
            gain=(.085 if at in (6,32) else .17)*[1.2,.6,.81,1.08,.7,.76,1,.6][i]
            short(at+.25*i,base,gain,.25,False,i%2+1)
            short(at+.25*i+.004,steps[[0,1,2,0,1,3,2,1][i]],gain*.83,-.35,True,i%2+1)
            if at in (10,18,26,34,42,50):
                short(at+.25*i+.125,steps[1 if i%2 else 0],gain*.55,.36,True,(i+1)%2+1)
print('Score ensemble printed',flush=True)
# Band-limited oscillators, stereo unison, moving low-pass, separated sub.
def oscillator(k,t,blend=.7,drift=.0008,vibrato=.001,glide=0):
    freq=tone(k)
    p=t*freq+(glide*freq*.043)*(1-ex(t,.043))
    p+=freq*vibrato*(1-np.cos(tau*5.15*t))/(tau*5.15)
    p+=freq*.003*(1-ex(t,.02))
    y=np.zeros((len(t),2),np.float32)
    for i,detune in enumerate([0,-4,4.6,-9.6,9,-14.5,15.2]):
        ph=p*2**(detune/1200)+rng.random()*.859
        ph+=drift*freq*np.sin(tau*(.61+.083*i)*t+rng.random()*tau)
        saw=2*(ph-np.floor(ph+.5))
        # Smooth the wrap discontinuity by a polynomial two-sample step.
        half=freq/R
        z=(1-abs(saw))/(2*half)
        saw-=np.sign(saw)*sat(1-z)**2
        value=saw*blend+(1-blend)*np.sin(tau*ph)
        pan=[0,-.42,.42,.8,-.81,-.95,.96][i]
        y+=value[:,None]*(1 if i==0 else .7)*np.sqrt([1-pan,1+pan])
    return y
def chorus(at,k,length,vol,pan,bright=1):
    t=clock(length+.25)
    y=oscillator(k,t,.88,.00067,.0018)
    base=eq(y,1090);high=eq(y,7100)
    cutoff=(.27+.25*ex(t,.165)+.39*sat(t/1.94))*bright
    y=base+(high-base)*cutoff[:,None]
    env=fade(t,.043,.34)*(.75+.25*ex(t,.19))
    add(wide,at,y*env[:,None],vol,pan)
def sub(at,k,length,gain=1,rip=.5):
    t=clock(length+.028)
    f=tone(k)
    phase=f*t+.19*(1-ex(t,.038))
    low=np.sin(tau*phase)
    octave=np.sin(tau*phase*2+.6)
    a=signal.sawtooth(tau*(phase*2+t*.63)+.28)
    b=signal.sawtooth(tau*(phase*2-t*.5)+.192)
    growl=np.tanh(2.2*(.49*a+.53*b+.53*low+.31*octave))
    buzz=eq(growl,226)+(.24+.63*ex(t,.056))*(eq(growl,2300)-eq(growl,226))
    env=fade(t,.005,.041)*(.71+.29*ex(t,.21))
    y=low*.72+.216*octave+(.22+.39*rip)*buzz
    add(bass,at,y*env,.305*gain)
def pluck(at,k,amp,dt=.28,pan=0):
    t=clock(dt+.15)
    y=oscillator(k,t,.748,.00021,.00081)
    op=eq(y,1140)
    y=op+(eq(y,7600)-op)*ex(t,.055)[:,None]
    env=fade(t,.004,.119)*ex(t,dt*.41)
    add(arp,at,y*env[:,None],amp,pan)
def lead(at,k,d,amp,glide):
    t=clock(d+.12)
    carrier=oscillator(k,t,.825,.00038,.0042,glide)
    octave=oscillator(k-12,t,.618,.00027,.0045,glide)
    grit=eq(carrier,4900)+.46*eq(octave,3100)
    top=eq(carrier,[1400,3200],'bandpass')
    y=np.tanh(grit*.74+top*.3)
    env=fade(t,.012,.175)*(.79+.21*ex(t,.22))
    add(hook,at,eq(y,6100)*env[:,None],amp)
for at,(rootkey,voices,fifth,steps) in song:
    drop=12<=at<28 or 36<=at<52
    gain=.65 if at<4 else .48 if at<12 else .78 if at<28 else .47 if at<36 else 1
    length=3.78 if at==56 else 1.53 if at in (10,34,50,54) else 2
    # Keep the top note open for the lead.
    for i,k in enumerate(voices[1:]):
        chorus(at+.003*i,k,length,.058*gain*(.85 if i==3 else 1),[-.17,.23,-.52,.47][i],.9 if drop else .41)
    if drop:
        rhythm=[(0,0,.37,1),(.375,0,.315,.84),(.75,12,.132,.52),(.888,0,.26,.88),
                (1.25,0,.21,.9),(1.5,7,.21,.78),(1.75,12,.185,.64)]
        if at in (14,18,38,46):rhythm=[(0,0,.65,.95),(.75,0,.337,1),(1.125,7,.21,.69),(1.375,0,.525,.94)]
        for t,h,d,v in rhythm:
            if at==50 and t>1.3:continue
            sub(at+t,rootkey+h,d,v,.98 if at>=36 else .74)
    else:
        sub(at,rootkey,length,.74 if at in [0,2,28,52,56] else .55,.34)
    if at not in (0,2,4,28,30,56):
        for i,k in enumerate([0,2,3,1,2,4,1,3,0,2,3,1,4,2,1,3]):
            if at in [10,34,50,54] and i>=12:continue
            if at in (6,32,52) and i%2:continue
            acc=[1,.47,.68,.83,.43,.68,.93,.58][i%8]
            pluck(at+.125*i,steps[k],(.096 if drop else .086)*acc,.255 if drop else .31,math.sin(i*1.72)*.66)
for start,gain in [(20,.085),(36,.149),(44,.166)]:
    prev=None
    for d,k,l in theme:
        if start==44 and d>=6.5:continue
        if start==44 and d==5.5:k=78
        lead(start+d,k,l,.92*gain,0 if not prev else .6*(2**((prev-k)/12)-1))
        if start>=36:
            arch(start+d,'violin',k,gain*.87,l,-.19)
        prev=k
for at,k,l in [(50,76,.32),(50.5,73,.34),(51,80,.51),(52,81,1.3),(53.5,78,.58),(54,76,.8),(54.87,71,.52)]:
    lead(at,k,l,.13,-.084)
print('Synths printed',flush=True)
# Stems are compressed together only after their individual release tails.
keys=eq(keys,87,'high')
strings=eq(strings,110,'high')
horns=eq(horns,64,'high')
bow=eq(bow,124,'high')
wide=eq(wide,146,'high')
arp=eq(arp,310,'high')
hook=eq(hook,178,'high')
bass=eq(bass,31,'high')
drums=eq(drums,29,'high')
roomdrums=eq(roomdrums,48,'high')
swells=eq(swells,28,'high')
for name in ['drums','roomdrums','tops','swells','keys','strings','bow','horns','bass','wide','arp','hook']:
    print(name,db(globals()[name]),db(globals()[name][sec(36):sec(52)]),flush=True)
for y,depth in [(bass,.81),(wide,.83),(arp,.44),(strings,.46),(hook,.39),(bow,.28),(horns,.37),(keys,.16)]:
    duck(y,onsets,depth,release=.087 if y is bass else .109)
air=room(keys*.72+strings*.43+bow*.22+horns*.32+hook*.42+wide*.15,3.8,194,7700)
club=room(roomdrums*.38+drums*.135+tops*.14+swells*.17+arp*.22+bow*.25,1.35,162,7000,.012)
returns=ping(arp*.68+keys*.76+hook,amt=.36,feedback=.48)
music=wide+keys+strings+bow+horns+arp+hook+returns+air
percussion=drums+roomdrums+tops+swells+club
# Short negative spaces ahead of the downbeats keep the engine audible.
envelope(music,0,.75,2,.75,3.4,.69,3.96,.47,4.5,1.1,7.5,1.12,8.48,1,
         11.46,1,11.63,.18,11.994,.14,12.027,1,27.7,1,28.42,.78,29.3,1.17,
         31.7,1,32,.8,33.2,.82,35.42,1,35.54,.12,35.992,.123,36.025,1,
         50.93,1,51.42,.78,51.625,.18,51.999,.16,52.07,1.08,55.44,1,
         55.65,.32,55.998,.33,56.055,1.16,57.88,1.04,59.42,.615,60,0)
envelope(percussion,0,1,3.36,.94,3.96,.48,4.26,.69,7.85,.75,8,1,
         11.49,1,11.72,.4,11.964,.39,12,1,28.7,1,31.9,.55,32,.75,
         34,1,35.43,1,35.64,.31,35.95,.35,36,1,51.42,1,51.65,.42,51.94,.45,52,1,55.76,.66,56,1,58,.69,60,0)
envelope(bass,0,.94,3.82,.8,4,.72,8,.93,12,1,28.31,1,28.82,.82,32,.71,35,1,36,1,56,.82,58,.63,59.94,0)
score=eq(music+percussion+bass,24,'high')
for i in range(0,60,4):print(i,db(score[sec(i):sec(i+4)]))
write('music',music)
write('rhythm',percussion+bass)
write('source-score' if os.getenv('CUT')=='odyssey' else 'score',score)
