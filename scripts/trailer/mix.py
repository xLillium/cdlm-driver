"""Langeais. Sound edit, spatial mix and stereo mastering."""
from studio import *
import json,sys
from scipy.ndimage import maximum_filter1d
detour=os.getenv('CUT')=='odyssey'
if detour:from odyssey import sound as edit

gains={
# engine | road | weather | environment. Values are dB RMS before automation.
'halo':    (-17, -90,-42,-42), 'needle': (-16,-32,-53,-54),
'tread':   (-17, -24,-45,-52), 'green':  (-19,-28,-41,-40),
'flytight':(-14, -21,-40,-49), 'ink':    (-33,-42,-39,-34),
'inside':  (-19, -31,-52,-41), 'topcard':(-30,-39,-41,-35),
'poster':  (-23, -32,-42,-39), 'fastpan':(-17,-25,-41,-43),
'wire':    (-24, -31,-40,-38), 'bank':   (-21,-33,-42,-39),
'quai':    (-25, -30,-45,-43), 'train2': (-90,-90,-37,-22),
'tunnel2': (-21, -32,-44,-27), 'arch':   (-22,-30,-44,-24),
'swerve':  (-20, -21.5,-41,-40), 'oldtown':(-23,-29,-40,-37),
'village': (-24, -33,-40,-36), 'blue':   (-90,-90,-37,-34),
'beads':   (-90, -90,-27,-46), 'street': (-20,-90,-31,-42),
'red':     (-14, -25,-36,-41), 'wetroad':(-22,-29,-36,-39),
'drift':   (-19, -20,-36,-38), 'cabin':  (-23,-29,-33,-36),
'spray':   (-21, -24,-37,-37), 'streetlamp':(-24,-30,-36,-39),
'plume':   (-22, -30,-37,-39), 'hoodtown':(-25,-29,-37,-38),
'fromrain':(-24, -30,-38,-41), 'redarch':(-22,-31,-38,-37),
'flood':   (-24, -30,-36,-35), 'floor':  (-21,-26,-38,-44),
'redline': (-17, -34,-43,-46), 'fire':   (-15,-29,-36,-44),
'clock':   (-23, -31,-36,-40), 'home':   (-90,-90,-39,-35)}
if detour:gains=edit.gains
def level(a,d):return a*min(13,10**(d/20)/rms(a))
def place(a,pan):
    return stereo(a)*np.sqrt([1-pan,1+pan]).T
def dbgain(x):return 10**(x/20)
def record():
    motor,road,ambient,location,walls=[timeline() for _ in range(5)]
    at=0
    for take in json.loads((root/'cuts.json').read_text()):
        key=take['id'];n=take['n'];dur=n/60
        path=root/'master'/key
        if not (path/'buses.f32').exists() and '--partial' in sys.argv:break
        rows=json.loads((path/'telemetry.json').read_text())['rows']
        buses=np.fromfile(path/'buses.f32',np.float32).reshape(-1,4,2)
        assert np.isfinite(buses).all() and len(buses)==(n+41)*800
        t=np.arange(len(buses))/R-.25
        def track(k):return np.interp(t,np.arange(n)/60,[f[k] for f in rows])
        pan=np.clip(track('pan'),-1,1)*.18
        if key in ['needle','inside','cabin','flood','redline']:pan*=0
        dist=track('dist');shape=np.ones_like(t)
        if key in ['fastpan','flytight','swerve','drift']:
            shape*=((dist.min()+1.3)/(dist+1.3))**.81
            if key=='fastpan':pan=-.65*np.tanh((t-.787)*5.5)
            if key=='flytight':pan=-.8*np.tanh((t-.68)*8)
            if key=='drift':pan=.4*np.tanh((t-.74)*2.9)
        if key=='ink':shape*=curve(t,0,1.3,1,.6,3,.44)
        if key=='blue':shape*=0
        if key=='street':shape*=curve(t,.78,0,.974,.09,1.14,1.5,1.36,.95,1.67,.67,2,.75)
        if key=='halo':shape*=curve(t,.01,.58,.188,.55,.3,1.12,.62,1)
        if key=='clock':shape*=curve(t,0,.55,.256,.76,.9,1,1.43,1.25,2.52,1,3.54,.8,4,.28)
        if key=='topcard':shape*=curve(t,.1,.76,1.69,.99,2.18,1.88,2.37,1.35)
        if detour:pan,shape=edit.perspective(key,t,pan,shape,dist)
        # J and L cuts keep the bridge joints and Doppler tails from being gated.
        for j,bus in enumerate([motor,road,ambient,location]):
            stem=buses[:,j];target=gains[key][j]
            if target<-70:continue
            vol=min(15,dbgain(target)/rms(stem[12000:12000+800*n]))
            if j<2:
                left=.034 if key!='halo' else .005
                right=.056 if key not in ('flytight','fastpan','swerve','fire','train2','village','clock') else .345
                if detour:right=edit.handles.get(key,right)
                gain=shape*sat((t+left)/(.044 if at else .009))*sat((dur+right-t)/(right+.013))
                y=place(stem*vol,pan)*gain[:,None]
                reflection=.66 if key in ('tunnel2','arch','oldtown','plume','streetlamp','hoodtown') else .21
                if detour:reflection=edit.reflections.get(key,reflection)
                add(walls,at-.25,y,reflection)
            else:
                gain=np.sqrt(sat((t+.213)/.35)*sat((dur+.187-t)/.35))
                if key=='blue' and j==2:gain*=curve(t,0,.77,2,1.4,3.49,1.8)
                y=stem*(vol*gain)[:,None]
            add(bus,at-.25,y)
        at+=dur
    # Short reflections under the stone arches, longer ones over open water.
    motor=eq(motor,53,'high')
    motor+=eq(motor,[540,2450],'bandpass')*.22
    motor=.425*np.tanh(motor/.41)
    road=eq(road,65,'high')
    road=.48*np.tanh(road/.46)
    snd=motor+road+eq(location,62,'high')+eq(ambient,65,'high')
    snd+=room(walls,1.16,142,5200,.023)*.79
    add(snd,.086,eq(walls[:,::-1],4900),.32)
    add(snd,.153,eq(walls,3600),.17)
    write('drive',snd)
    return snd

def effects():
    fx=timeline();resonance=timeline()
    # Air displaced at the lens, with a pitch bend through the closest point.
    def rush(at,pre,post,vol,side,colour=1):
        t=clock(pre+post)-pre
        gain=sat(1+t/pre)**2.4*sat(1-t/post)**2.9
        pan=side*np.tanh(t*5/min(pre,post))
        v=1-.27*np.tanh(t*4.4/min(pre,post))
        phase=tau*np.cumsum(v*(122*colour))/R
        core=noise(t,55,427*colour)*.71+noise(t,475,1760*colour)*.28
        core+=.49*np.sin(phase)+.28*np.sin(phase*1.537+.7)+.09*np.sin(phase*3.4)
        y=place(core,pan)+noise(t,1400,9200,2)*.112
        y*=gain[:,None]*vol
        add(fx,at-pre,y);add(resonance,at-pre,y,.37)
    air_cues=[(.738,.309,.22,.059,.4,1.8),(1.502,.24,.161,.064,-.6,1.45),
        (1.988,.38,.38,.071,.45,1.12),(3.923,.52,.79,.193,-.94,.76),
        (4.997,.39,.61,.038,.68,.82),(7.941,.81,.41,.071,-.64,1.24),
        (9.501,.34,.47,.044,.66,.68),(11.81,.577,.22,.102,-.77,1.13),
        (14.791,.625,.773,.146,-.94,1.04),(16.21,.294,.252,.069,.81,1.42),
        (18.473,.55,.24,.044,-.4,1.42),(19.985,.778,.452,.086,.36,.78),
        (21.465,.381,.46,.066,-.7,1.22),(22.972,.38,.384,.067,.71,.89),
        (23.948,.61,.299,.085,-.52,1.01),(25.415,.541,.504,.082,.66,1.18),
        (28.412,.689,.937,.091,.54,.67),(31.979,.854,.564,.041,-.42,1.33),
        (35.441,.425,.221,.067,.47,1.22),(35.977,.204,.55,.087,-.67,.91),
        (39.412,.55,.44,.101,.71,1.21),(41.53,.21,.642,.077,-.63,1.59),
        (42.482,.245,.35,.052,.47,.91),(43.983,.34,.32,.045,-.41,1.43),
        (46.391,.412,.418,.078,-.58,1.11),(47.991,.473,.389,.072,.77,.94),
        (49.966,.32,.298,.092,-.94,1.18),(50.48,.223,.207,.063,.76,1.33),
        (51.014,.27,.25,.07,-.69,1.12),(51.502,.32,.34,.069,.69,.97),
        (51.991,.242,.768,.119,-.45,.62),(55.862,.464,.912,.088,.43,.67)]
    for cue in (edit.air_cues if detour else air_cues):rush(*cue)
    def click(at,p,v):
        t=clock(.246)
        for dt,depth,pan in [(0,1,p),(.033,.61,-p)]:
            y=noise(t,177,2800)*ex(t,.012)*.59+noise(t,2600,10600)*ex(t,.005)*.48
            y+=.8*ex(t,.039)*np.sin(tau*(147*t+.56*(1-ex(t,.002))))
            for freq,g in [(632,.26),(1712,.23),(2985,.14),(3711,.07)]:
                y+=np.sin(tau*freq*(1-.09*dt)*t)*ex(t,.041)*g
            y*=sat(t/.00045)*v*depth
            add(fx,at+dt,y,1,pan);add(resonance,at+dt,y,.67,pan)
    click(13/60,.234,.29);click(34.45,-.29,.287)
    click(.752,-.27,.118);click(1.533,.36,.113);click(35.498,.38,.153)
    if detour:edit.places(fx,resonance,click)
    else:click(51.5,-.35,.205)
    # Pairs of rail joints. Keep the tempo of the approaching train.
    for i in range(10):
        for lag in (0,.056):
            t=clock(.185);y=ex(t,.024)*noise(t,89,1450)*.79+np.sin(655*t)*ex(t,.056)
            add(fx,(14.61 if detour else 19.91)+i*.252+lag,y*fade(t,.001,.038),(.04+.027*np.sin(pi*i/10))*(1 if not lag else .63),.45-.095*i)
    # Distant rolling thunder blends into the low note of the piano.
    t=clock(4.3)
    y=noise(t,32,93,2)*.79+noise(t,50,239,2)*.31+noise(t,60,890,2)*.092
    y*=curve(t,0,0,.82,.16,1,.34,1.46,1,1.69,.46,1.96,.6,2.8,.24,3.93,0)[:,None]
    add(fx,29.571,y,.091)
    # Individual drops tick against the metal bonnet under the close lens.
    for i in range(154):
        t=clock(.083);k=rng.uniform(760,4920)
        y=(np.sin(tau*(t*k+.52*(1-ex(t,.00084))))+.67*noise(t,600,7040))*ex(t,rng.uniform(.003,.008))
        at=rng.uniform(31.87,35.65)
        add(fx,at,y*sat(t/.00045),rng.uniform(.016,.09)*min(1,(at-31.84)*2.4),rng.uniform(-1,1))
    # Tail pipe crack at the lift, and one distant echo across the river.
    pops=[(3.601,.121),(17.939,.104),(23.135,.121),(35.65,.192),(51.741,.31),(51.862,.138)]
    for at,v in (edit.pops if detour else pops):
        t=clock(.51)
        y=noise(t,130,4230)*ex(t,.023)+1.2*ex(t,.079)*np.sin(tau*(t*76+2.35*(1-ex(t,.022))))
        y*=sat(t/.0009)*v
        add(fx,at,y);add(resonance,at,y,.94)
    # A two-note glass harmonic at ignition, at the answering headlight and logo.
    for at,k,v in [(13/60,85,.03),(34.45,85,.035),(56.02,81,.047),(56.507,88,.03)]:
        t=clock(2.89)
        y=ex(t,.6)*fade(t,.017,.49)*v
        y*=np.sin(tau*t*tone(k))+.22*np.sin(tau*t*tone(k)*2.013)
        add(fx,at,y,1,-.28);add(resonance,at,y,1.57,.54)
    fx+=room(resonance,2.39,123,6200)*.65
    write('effects',fx)
    return fx

def master(drive,fx):
    score=read('score')
    # Let the car speak in the holes in the arrangement.
    envelope(score,0,.88,.66,.81,1.47,.74,2,.93,3.56,.81,4,1,8,.95,
        9.42,.97,11.3,1,14.24,1,14.78,.78,15.25,1,19.57,1,20,.89,23.99,.85,
        24.44,.78,25.39,.95,26.45,1,31.87,.88,34,.86,35.42,.87,36,1,
        37.82,1,38.67,.88,39.46,1,50.43,1,51.48,.72,52,1,55.58,.88,56,1,59.86,.94)
    envelope(drive,0,1.13,1.95,1.05,3.11,1.15,3.94,1.07,4.52,.83,7.86,.81,
        7.99,1.22,9.44,1.07,10,.88,11.8,.9,12.07,1.1,14,.91,14.8,1.13,15.5,.87,
        16.97,.91,17.35,1.09,19,.93,19.97,1.21,21.5,1,23.66,.97,24.5,1.16,
        25.76,.95,28.46,1,31.59,.98,32,1.17,33.78,1.23,35.99,1.16,36.16,.94,38.56,1,
        39.5,1.18,42.4,1,43,.88,44.31,1,46.6,.89,49.5,.91,50.57,1.21,51.9,1.09,52,.97,
        54.96,1.19,56,.83,59,.71,59.99,0)
    if detour:edit.dynamics(score,drive,fx)
    y=eq(score+drive+fx,26,'high')
    # Broad stereo image above the crossover. Keep bass mono.
    m=y.mean(axis=1)
    side=eq((y[:,0]-y[:,1])*.521,102,'high')
    y=np.stack([m+side,m-side],axis=1)
    y+=eq(y,[2300,8800],'bandpass')*.085
    envelope(y,0,0,.006,1,59.572,1,59.986,0)
    # Linked lookahead, multi-rate recovery, then a soft knee well below 0 dBFS.
    a=abs(y).max(axis=1)
    r=signal.lfilter([.001],[1,-.999],np.mean(y*y,axis=1))**.5
    c=np.minimum(1,(.241/(r+.00001))**.449)
    c=signal.lfilter([.00031],[1,-.99969],c-1)+1
    y*=c[:,None]
    a=maximum_filter1d(abs(y).max(axis=1),size=1393)
    p=np.minimum(1,.945/(a+.00001))
    p=signal.lfilter([.011],[1,-.989],p-1)+1
    y*=p[:,None]
    y=np.sign(y)*(.724*np.minimum(1,abs(y)/.724)+.19*np.tanh(np.maximum(0,abs(y)-.724)/.19))
    y*=float(sys.argv[sys.argv.index('--gain')+1]) if '--gain' in sys.argv else .805
    for i in range(0,60,4):
        s=slice(sec(i),sec(i+4))
        print(i,*(db(b[s]) for b in (score,drive,fx,y)))
    write('mix',y)
if __name__=='__main__':
    drive=read('drive') if '--reuse' in sys.argv else record()
    fx=read('effects') if '--reuse' in sys.argv else effects()
    master(drive,fx)
