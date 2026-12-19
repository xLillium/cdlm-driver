"""Detour. Mix decisions use metres, dB, and seconds on the 48 kHz edit."""
from studio import *

# Motor, tyres, weather, positional sound. Hidden cars do not produce engine or road sound.
gains={
    'radiant': (-18,-31,-42,-42), 'needle': (-16,-32,-53,-54),
    'exhaust': (-15,-27,-45,-52), 'velvet': (-19,-27,-41,-40),
    'blitz': (-14,-21,-40,-49), 'ink': (-33,-42,-39,-34),
    'drop': (-20,-30,-41,-38), 'topcard': (-30,-39,-41,-35),
    'spirefront': (-22,-32,-42,-39), 'fastpan': (-16,-25,-41,-43),
    'push': (-19,-29,-42,-44), 'dash': (-21,-32,-42,-25),
    'rush': (-20,-29,-42,-24), 'fasttrain': (-90,-90,-37,-21),
    'sncf': (-90,-90,-38,-36), 'see': (-23,-30,-43,-35),
    'highschool': (-90,-90,-38,-38), 'lefur': (-19,-27,-42,-38),
    'orchestra': (-90,-90,-39,-35), 'octagon': (-32,-40,-37,-39),
    'vortex': (-22,-29,-40,-36), 'hymne': (-90,-90,-37,-38),
    'towers': (-90,-90,-36,-37), 'droplets': (-90,-90,-27,-43),
    'diner': (-20,-90,-31,-42), 'pull': (-14,-25,-36,-41),
    'cityhall': (-21,-28,-36,-38), 'run': (-21,-29,-36,-39),
    'slingshot': (-18.5,-19.5,-36,-38), 'leather': (-22.5,-30,-33,-36),
    'wheel': (-21,-24,-36,-38), 'beam': (-23,-29,-35,-39),
    'crown': (-22,-30,-36,-39), 'runoff': (-20,-28,-36,-38),
    'speed': (-17,-24,-36,-39), 'applause': (-23,-31,-34,-38),
    'hour': (-90,-90,-35,-43), 'doors': (-90,-90,-34,-39),
    'premiere': (-90,-90,-36,-40), 'daybreak': (-22,-30,-38,-37),
    'home': (-90,-90,-39,-35)
}
gains.update(accelerate=(-18,-26,-41,-40),crossing=(-22,-31,-42,-39),underpass=(-21,-30,-44,-24),
             time=(-24,-30,-43,-35),schoolwide=(-21,-28,-40,-38),reignite=(-20,-90,-31,-42),
             halls=(-20,-28,-36,-38),pilot=(-22,-29,-33,-36),ascend=(-22,-30,-36,-39),
             cinemascope=(-22,-29,-36,-39),anglade=(-90,-90,-34,-39))
handles={'accelerate':.3,'underpass':.27,'schoolwide':.25,'blitz':.316,'rush':.24,'dash':.13,'lefur':.28,'vortex':.23,
    'slingshot':.13,'speed':.28,'crown':.18,'daybreak':.36}
reflections={'dash':.67,'rush':.93,'slingshot':.41,'wheel':.65,'beam':.72,
    'leather':.58,'crown':.82,'runoff':.66,'speed':.71,'applause':.52}
reflections.update(underpass=.74,halls=.38,pilot=.61,ascend=.78,cinemascope=.64)
pops=[(1.562,.159),(1.691,.062),(3.654,.092),(15.874,.091),(23.413,.094),
      (35.666,.17),(35.763,.081),(40.033,.086),(44.149,.119),(55.418,.077)]
def perspective(key,t,pan,shape,dist):
    if key=='pilot':pan*=0
    if key=='time':shape*=curve(t,0,.14,.95,.43,1.52,1,1.99,.64)
    if key=='schoolwide':
        shape*=curve(t,0,.006,1.37,.04,1.86,.34,2.52,1,3.21,.23)
        pan=.57*np.tanh((t-2.437)*3.2)
    if key=='reignite':shape*=curve(t,.78,0,.974,.09,1.14,1.5,1.36,.95,1.67,.67,2.3,1)
    if key=='halls':
        shape*=curve(t,0,.07,1,.41,1.47,1.06,2,.81)
        pan=.45*np.tanh((t-1.42)*3.6)
    if key=='ascend':shape*=curve(t,0,1.12,.87,1.04,1.28,.44,1.96,.14)
    if key in ['needle','push','leather','rush']:pan*=0
    if key in ['blitz','cityhall','slingshot','speed']:
        shape*=((dist.min()+1.3)/(dist+1.3))**.81
    if key=='blitz':pan=-.88*np.tanh((t-.615)*9)
    if key=='fastpan':pan=-.74*np.tanh((t-.54)*6.8)
    if key=='speed':pan=.75*np.tanh((t-.439)*7)
    if key=='slingshot':pan=.48*np.tanh((t-.926)*3.1)
    if key=='drop':shape*=curve(t,0,.16,.38,.38,.99,.94,1.42,1.21)
    if key=='radiant':shape*=curve(t,0,.69,.188,.65,.3,1.05,.64,1)
    if key=='cityhall':pan=.54*np.tanh((t-.77)*5.5)
    if key=='see':shape*=curve(t,0,.17,.37,.59,.79,1,1.21,.56)
    if key=='lefur':
        shape*=curve(t,0,.31,.52,1,1.13,.97,1.76,.12)
        pan=.57*np.tanh((t-.727)*3.2)
    if key=='vortex':
        shape*=curve(t,0,.075,.78,.29,1.03,.86,1.63,1.1)
        pan=curve(t,0,.17,.81,-.64,1.25,-.16,1.75,.28)
    if key=='diner':shape*=curve(t,.78,0,.974,.09,1.14,1.5,1.36,.95,1.67,.67,2,.75)
    if key=='crown':shape*=curve(t,0,1.17,.54,1.07,.91,.44,1.43,.16)
    if key=='applause':shape*=curve(t,0,1.04,.67,1,1.6,.89,2.4,.28,3,.14)
    if key=='daybreak':
        shape*=curve(t,0,.003,.54,.022,.94,.18,1.36,.91,1.69,1.27,2.63,1.04,3.35,.84,3.93,.16)
        pan=curve(t,0,0,1,.62,1.73,0,3.28,-.04,4,.34)
    return pan,shape

# Peak, approach and release times, gain, direction across the mix, pitch.
air_cues=[
    (.738,.309,.22,.059,.4,1.8),(1.502,.24,.161,.064,-.6,1.45),
    (1.988,.38,.38,.071,.45,1.12),(2.548,.26,.38,.056,.69,.872),
    (3.882,.55,.872,.21,-.97,.78),(4.997,.39,.61,.038,.68,.82),
    (7.991,.76,.53,.071,-.64,1.24),(9.139,.79,.43,.115,.22,.71),
    (9.501,.34,.47,.044,.66,.68),(11.81,.577,.22,.102,-.77,1.13),
    (14.462,.52,.62,.089,-.53,1.04),(15.493,.35,.32,.038,.83,.94),
    (16.45,.42,.537,.095,.62,.73),(17.975,.363,.466,.081,.79,.67),
    (19.01,.535,.381,.043,.69,1.37),
    (21.495,.459,.55,.067,-.33,1.01),(23.04,.43,.39,.059,-.77,1.36),
    (23.641,.61,.54,.109,.88,.76),(24.388,.27,.25,.053,.71,1.32),
    (26.011,.38,.34,.043,-.66,1.05),(26.733,.48,.21,.076,.44,.71),
    (27.435,.36,.33,.079,-.84,1.36),(27.967,.332,.44,.068,.37,1.17),
    (28.472,.617,1.19,.079,.55,.72),(30.232,.68,.73,.041,-.44,.69),
    (31.979,.854,.564,.041,-.42,1.33),(35.441,.425,.221,.067,.47,1.22),
    (35.977,.204,.55,.087,-.67,.91),(36.868,.455,.54,.081,.71,1.22),
    (38.071,.39,.46,.046,-.49,1.2),(39.654,.4,.46,.119,.8,.82),
    (41.982,.245,.35,.052,.47,.91),(43.277,.486,.453,.08,.28,.76),
    (43.991,.412,.418,.078,-.58,1.11),(45.932,.48,.592,.069,.71,.93),
    (47.857,.57,.97,.081,-.31,.74),(48.959,.447,.272,.074,.44,1.04),
    (49.493,.26,.238,.068,-.77,1.77),(50.482,.418,.269,.064,.58,1.42),
    (51.973,.599,.893,.139,-.16,.65),(53.485,.642,.921,.082,-.65,.91),
    (54.928,.791,.792,.109,.84,.83),(55.94,.459,.911,.084,.57,.59)
]
def places(fx,room_send,click):
    # A distant four-part train chord. Approach pitch falls across the
    # bridge. Once on the platform the traction motor takes over.
    for at,v,d in [(14.128,.058,.64),(14.956,.031,.288)]:
        t=clock(d+.41)
        bend=1.054-.076*np.tanh((t-.495)*2.6)
        phase=tau*np.cumsum(bend)/R
        y=np.zeros_like(t)
        for k,r,amp in [(54,1,.57),(61,.997,.35),(66,1.001,.23),(69,1.003,.14)]:
            p=tone(k)*r*phase+.019*np.sin(tau*t*16.7)
            y+=amp*np.tanh(1.75*(np.sin(p)+.21*np.sin(p*2.001)+.25*np.sin(p*3.0004)))
        y=(y+.044*noise(t,230,3650))*sat(t/.077)*ex(np.maximum(t-d,0),.089)*v
        add(fx,at,y,1,.42);add(room_send,at,y,1.51,-.47)
    t=clock(2.04)
    phase=tau*(748*t-85*t*t+4.4*np.sin(.81*t))
    osc=.56*np.sin(phase)+.25*np.sin(phase*1.013)+.11*np.sin(2.005*phase)
    y=(.021*osc+.028*noise(t,112,580)+.011*noise(t,1700,4690)) * fade(t,.46,.49)
    add(fx,16.177,y,1,-.28);add(room_send,16.177,y,.65,.79)
    # The station clock and the cinema clock share an escapement.
    def tick(at,p,vol):
        t=clock(.11)
        y=noise(t,560,7800)*ex(t,.006)
        for hz,d,g in [(753,.017,.89),(1388,.019,.42),(2291,.008,.37),(4568,.014,.47)]:
            y+=np.sin(tau*(hz+91*p)*t)*ex(t,d)*g
        y*=fade(t,.0003,.023)*vol
        add(fx,at,y,1,p);add(room_send,at,y,.94,-p)
    for i,at in enumerate([19.514,20.012,20.51,21.01,21.51]):
        tick(at,.29*(-1)**i,[.034,.058,.142,.133,.071][i])
    # A cast bell. Its stretched partials cross the church-to-castle cut.
    t=clock(4.68)
    bell=np.zeros((len(t),2))
    for j,(r,v,d) in enumerate([(.501,.39,1.42),(1,.58,1.18),(1.2,.25,.89),
        (1.496,.29,.88),(2.005,.34,.68),(2.708,.22,.52),(3.001,.18,.39),
        (4.132,.17,.34),(5.27,.094,.24),(7.81,.06,.147)]):
        p=tau*t*tone(62)*r
        wave=(np.sin(p+.13*j)+.53*np.sin(p*1.002-.15*j))*ex(t,d)
        bell+=(v*wave)[:,None]*np.sqrt([.9+.45*np.cos(2.5*j),1-.45*np.cos(2.5*j)])
    bell*=fade(t,.005,.6)[:,None]
    add(fx,28.514,bell,.106,-.19);add(room_send,28.514,bell,.19,.14)
    add(fx,30.265,bell,.042,.32);add(room_send,30.265,bell,.069,-.29)
    # Wheel spray and tyre squeal stretch through the drift. The bend is
    # tied to the yaw peak rather than the loudest point of the engine.
    for at,d,v,pan in [(37.48,.395,.052,.56),(38.245,1.58,.075,-.31),
                      (42.014,.88,.069,.51),(44.23,.41,.059,-.55)]:
        t=clock(d)
        env=fade(t,d*.28,d*.45)
        spray=noise(t,249,7500,2)*.55+noise(t,187,941,2)*.42
        spray*=env[:,None]*(1+.12*np.sin(t[:,None]*97)) *v
        add(fx,at,spray,1,pan);add(room_send,at,spray,.45,-pan)
    t=clock(1.398)
    f=curve(t,0,555,.32,780,.69,701,.97,633,1.33,817)
    phase=tau*np.cumsum(f+noise(t,12,59)*19)/R
    squeal=.52*np.sin(phase)+.34*np.sin(phase*1.14)+.15*np.sin(phase*2.04)
    squeal*=fade(t,.305,.44)*(.75+.25*np.sin(t*35))*.081
    add(fx,38.316,squeal,1,.41);add(room_send,38.316,squeal,.74,-.39)
    # The last mechanical sound is a 24 fps intermittent film transport.
    # A short coast and a separate lamp relay expose the white solar disc.
    for i in range(5):tick(47.496+i*.5,.34*(-1)**i,[.035,.053,.08,.225,.147][i])
    click(49.504,-.29,.109);click(50.487,.38,.16);click(51.568,-.22,.205)
    t=clock(2.49)
    g=curve(t,0,0,.37,.31,.81,.76,1.55,1,1.862,1.13,1.928,.18,2.4,0)
    y=noise(t,101,454)*.34+noise(t,1080,5690)*.17
    y+=.44*np.sin(tau*(93*t-2.8*(1-ex(t,.084))))+.21*np.sin(1792*t)
    add(fx,49.94,y*g,.043,.15)
    for n in range(44):
        at=50.062+.04167*n+.078*(1-np.exp(-n*.27))
        t=clock(.033)
        a=.032+.052*sat((at-50.51)*.88)
        y=noise(t,450,7000)*ex(t,.0048)
        y+=.61*np.sin(tau*621*t+.341)*ex(t,.0093)
        y+=.3*np.sin(tau*1518*t)*ex(t,.0046)
        y*=fade(t,.00042,.005)*a*(1 if n%4 else 1.53)
        add(fx,at,y,1,-.14);add(room_send,at,y,.61,.41)
    # Sub harmonics live below the pitched engine sound.
    for at,k,amp in [(2,30,.091),(8.932,28,.087),(12,30,.106),(17.504,33,.083),
                    (24.5,33,.061),(26.764,28,.07),(30.252,33,.051),(36,38,.079),
                    (38.017,28,.107),(43.993,26,.093),(49.011,30,.095),(52,38,.116),(56,33,.072)]:
        t=clock(1.148)
        p=tau*(t*tone(k)+2.4*(1-ex(t,.038)))
        y=(np.sin(p)+.25*np.sin(2*p))*ex(t,.226)*fade(t,.0013,.27)
        add(fx,at,y,amp)

def dynamics(score,drive,fx):
    envelope(score,0,.98,1.81,.97,4,1,13.69,1,14.01,.92,14.52,1,14.81,1.13,
             15.26,1,16.91,1,17.51,.91,18.64,.96,20,1.08,23,1.08,23.71,.91,
             24.62,1.13,25.44,1,27.48,.99,28.5,.87,29.52,1,31.9,1,
             35.41,.94,36,1,43,.98,45.62,.92,46,1,49,1,51.47,.96,
             51.617,.39,51.884,.43,52.041,1,53.285,1,55.86,.89,56,1,60,1)
    envelope(drive,0,1.01,3.55,1.01,4,.93,6,1,13.96,1.21,14.74,.94,15.637,1,
             17.687,.94,18.964,.91,20.25,1.05,23.18,1,27.5,1.08,28.36,.94,28.61,.39,
             29.97,.41,30.24,.095,31.56,.087,31.95,.87,
             33,1.06,36,1,38.43,.97,39.6,1.12,40.5,1,45.67,1.14,46.18,.97,48.25,.78,
             51.51,.69,51.77,.16,52,.36,52.92,1,55.48,.94,56,.82,57.22,1)
    envelope(fx,0,.97,1,.92,3.5,1,4.2,.9,12,.94,19,.9,24,.98,28.45,.96,30,.87,
             32,.96,37,.97,40,.87,42,.96,48,1,51.66,1.11,52.1,.94,59,.97)
