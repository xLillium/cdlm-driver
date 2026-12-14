"""Limestone steps, vent returns and rainwater shoes, Rue Gambetta.

The street grade and openings come from the parent elevation. Wear depths,
bead sections and missing corners are estimates in metres. No background
random draws here, so adding a chip cannot change any shop or upper window.
"""
from math import sin,cos,exp,pi,hypot
from random import Random
from landmark_lib import mod,span


def stair(front,x,w,z,steps):
    S=front.S
    cellar=front.name=='cave'
    ground=front.ground(x)
    rise=(z-ground)/steps
    assert rise>0
    run=.289
    start=steps*run+.021
    # Four broad steps then the narrower stone doorstep at the cave.
    # Do not change the outer edge, rise, door recess or pavement grade.
    if cellar:run=(start-.115)/(steps-1)
    rng=Random(round(1000.*x)+7011*steps)
    for i in range(steps):
        front_y=i*run-start
        back_y=front_y+run+.018 if i<steps-1 else .018
        top=ground+rise*(i+1)
        w0=w+.137-.004*i
        sill=cellar and i==steps-1
        radius=min(.021 if cellar else .017,.16*rise)
        # One closed stone per riser. The arris softens and retreats locally
        # on the walking line. Preserve sharp cut edges at the two returns.
        dip=rng.uniform(-.13,.14)
        damage=[(rng.uniform(-.48,.48),rng.uniform(.021,.071),rng.uniform(.007,.03)) for j in range(4)]
        chips=[v[0]+u*v[1] for v in damage for u in (-1,0,1)]
        samples=sorted({*span(-.5,.5,13 if cellar else 9),-.483,.485,
                        *(v for v in chips if -.491<v<.491)})
        samples=[t for j,t in enumerate(samples) if j==0 or t-samples[j-1]>.005]
        vertices=[];faces=[];uv=[];tones=[]
        phase=1.998*i+.691
        scale=1.99 if cellar else 2.4
        for a,t in enumerate(samples):
            polish=exp(-((t-dip)*3.95)**2)
            chip=max(0.,max(d*(1.-abs(t-p)/r) for p,r,d in damage))
            miss=chip*(1. if cellar else .65)
            slope=.013*polish if not sill else .007*polish
            edge=max(0.,abs(t)-.472)/.028
            toe=front_y+.011*polish+.009*edge+.0012*sin(21*t+i)
            nose=toe+.31*miss+.003*edge
            base=ground-.205
            bright=.051*polish+.02*sin(17*t+i)+rng.uniform(-.059,.056)
            top0=top-slope-.004*edge
            # (local depth, elevation, reflectance factor)
            profile=[(toe+.007,base,.36),(toe,top-rise+.024,.526+bright),
                     (nose,top0-radius-miss,.63+bright),
                     (nose+.21*radius,top0-radius*.39-miss*.74,.709+bright),
                     (nose+.88*radius+.53*miss,top0-.13*miss,.90+bright),
                     (nose+.068,top-slope*.68,.847+bright),
                     (back_y,top+.001,.769+bright),(back_y,base,.44)]
            n=len(profile)
            # UVs follow the rounded nose continuously, including both bevels.
            v=0.
            row=[]
            for j,(y,h,factor) in enumerate(profile):
                if j:v+=hypot(y-profile[j-1][0],h-profile[j-1][1])
                row.append(((w0*t+phase)/scale,(v+phase*.31)/scale))
                vertices.append((x+w0*t,y,h))
                tint=(1.,.945,.931) if cellar else (1.,.979,.941)
                tones.append(mod(tint,factor*(.82 if abs(t)>.494 else 1.)))
                if a:
                    lo=(a-1)*n
                    m=(j+1)%n
                    faces.append((lo+j,lo+n+j,lo+n+m,lo+m))
            if a:
                for j in range(n):
                    m=(j+1)%n
                    uv.append([prior[j],row[j],row[m],prior[m]])
            prior=row
        faces.extend([tuple(range(n-1,-1,-1)),tuple(range(len(vertices)-n,len(vertices)))])
        uv.extend([[(vertices[j][1]/scale,vertices[j][2]/scale) for j in face] for face in faces[-2:]])
        S.put(vertices,faces,'mineral',tones,uv)

def vents(S,x,z,w,h,depth):
    # Small iron bars sit well back from the chipped lip. The masonry
    # already contains the rectangular opening cut by the main builder.
    rings=[(.002,.003,.98),(.018,-.012,.92),(.048,-.015,.805),
           (.074,-.015,.66),(depth,-.015,.13)]
    vertices=[];tones=[];faces=[]
    for j,(d,inset,tone) in enumerate(rings):
        for i,(a,b) in enumerate(((-1,-1),(1,-1),(1,1),(-1,1))):
            vertices.append((x+a*(w*.5+inset),d,z+h*.5+b*(h*.5+inset)))
            tones.append(mod((.888,.744,.586),tone))
            if j:
                l=(j-1)*4;k=(i+1)%4
                faces.append((l+i,l+k,l+k+4,l+i+4))
    S.put(vertices,faces,'mineral',tones)
    for u in (-.27,0,.27):
        S.beam((x+u*w,.16,z),(x+u*w,.16,z+h),.018,'iron',0x342f2b,sides=6)
    S.block(x,.186,z+.76*h,w,.019,.016,'iron',0x49443e)


def portal(S,x,z,w,h,drop,choice):
    """Sweep a continuous architrave into a pair of tapered jambs."""
    arch=z+h
    foot=arch-drop
    lower=z<0
    reveal=.139 if lower else .166
    tone=(.99,.80,.62) if lower else (1.,.951,.85)
    # The unobtrusive upper door has one fillet. The other portal has
    # a stepped drip mould and a dark recessed groove just outside it.
    profile=[(-.008,.141,.56),(-.009,-.008,.74),(.019,-.026,.96)]
    if lower:
        profile+=[(.48,-.026,.91),(.58,-.045,.95),(.67,-.049,1.),
                  (.75,-.044,.86),(.785,-.022,.51),(.906,-.026,.85)]
    else:
        profile+=[(.84,-.03,.96),(.91,-.037,.899)]
    profile+=[(1.,-.021,.945),(1.,.013,.65)]
    n=len(profile)
    def stone(path,shade):
        verts=[];col=[];faces=[]
        for i,k in enumerate(path):
            for t,y,f in profile:
                a,b=k(t)
                verts.append((a,y,b))
                col.append(mod(tone,f*shade))
            if i:
                for j in range(n):
                    a=(i-1)*n+j;b=(i-1)*n+(j+1)%n
                    faces.append((a,b,b+n,a+n))
        faces.extend([tuple(range(n-1,-1,-1)),tuple(range(len(verts)-n,len(verts)))])
        S.put(verts,faces,'mineral',col)
    count=round((h-drop)/.303)
    for sign in (-1,1):
        for j in range(count):
            def upright(v):
                return lambda u:(x+sign*(w*.5+u*reveal),z+(foot-z)*v/count)
            shade=(.71+.27*min(1.,j*.58) if lower else .93)+.052*sin(j*4.1+sign)
            stone([upright(j+.003),upright(j+1-.003)],shade)
    # A flat back, just behind the curved face, closes each corner of
    # the rectangular reveal. Entire opening and glass positions are fixed.
    def radial(frac):
        theta=frac*pi*.5
        return lambda u:(x+sin(theta)*(.5*w+u*reveal),foot+cos(theta)*(drop+u*reveal))
    for sign in (-1,1):
        curve=[radial(sign*k/18)(0.) for k in range(19)]
        S.prism([*curve,(x+sign*.5*w,arch+.019),(x,arch+.019)],.002,.155,'mineral',mod(tone,.92),1)
    # Small lime courses between the curved stones.
    for i in range(12):
        def voussoir(t):return radial(-1.+(i+t)/6)
        stone([voussoir(.006),voussoir(.50),voussoir(.994)],.846+.139*choice())

def downpipe(S,x,H,foot):
    # Socket, shoe, two lead shoulders, zinc run and standing seam.
    z=foot
    d=-.086
    S.lathe(x,d,[(z-.176,.052,.57),(z+.026,.052,.76),(z+.218,.052,.894),
        (z+.235,.063),(z+.264,.063),(z+.271,.051),(z+.80,.051),
        (z+.819,.065),(z+.858,.065),(z+.894,.046)],'iron',0xb6977d,n=12)
    S.lathe(x,d,[(z+.885,.044,.55),(z+.933,.044,.86),(z+.959,.051),(z+.98,.051),
        (z+.99,.047),(H-.326,.047),(H-.264,.074),(H-.187,.074)],'iron',0x948a82,n=12)
    S.block(x+.014,d-.044,.5*(z+H+.664),.009,.008,H-z-1.337,'iron',0x776a5d)
    for h in (.291,.795,1.137,2.788,4.622,6.574,8.231):
        if z+h>H-.35:continue
        S.lathe(x,d,[(z+h-.017,.059),(z+h+.017,.059)],'iron',0x7d695b,n=12)
        S.block(x,-.034,z+h,.159,.079,.031,'iron',0x574b3d)
        for side in (-1,1):
            S.beam((x+side*.071,-.059,z+h),(x+side*.071,-.091,z+h),.018,'iron',0x7f6f57,sides=6)

def cellar(S):
    # Service hatch to the right of the tread and the two shallow leaves
    # at the return. The joinery is a visual approximation.
    for x,z,w,h in ((1.556,.344,.328,.408),(4.974,.229,.208,.626)):
        S.block(x,-.012,z,w,.049,h,'paint',0xb5a898,ch=.009)
        S.block(x,-.042,z,w-.025,.022,h-.026,'paint',0xd1c2a8,ch=.007)
        S.block(x+.371*w,-.061,z,.016,.026,.057,'iron',0x6a6158)
        for u in (-1,1):
            S.block(x-w*.476,-.048,z+u*h*.319,.022,.037,.048,'iron',0x9e8d76)


def ring(S,x,y,z,r,col):
    # Small cast loop with a shadow gap against the painted timber.
    pts=[(x+r*cos(a),y-.012*(1.-sin(a)),z+.88*r*sin(a)) for a in span(0,2*pi,14)]
    for p,q in zip(pts,pts[1:]):
        S.beam(p,q,.009,'iron',col,sides=5,caps=False)

def knocker(S,x,d,z):
    S.beam((x,d-.014,z),(x,d-.039,z),.086,'iron',0x624f40,sides=10)
    S.beam((x,d-.038,z),(x,d-.068,z),.052,'iron',0x978573,sides=8)
    S.beam((x,d-.017,z-.106),(x,d-.046,z-.106),.036,'iron',0x745e4c,sides=8)
    ring(S,x,d-.057,z-.054,.055,0x927c65)

def bank(S):
    # A shallow recessed round vent and the flashing beneath it. No light.
    x=2.18
    S.block(4.626,-.102,3.349,6.404,.206,.023,'iron',0x68594d,ch=.005)
    S.beam((x,-.011,3.451),(x,-.053,3.451),.181,'mineral',.95,sides=16)
    S.beam((x,-.054,3.451),(x,-.062,3.451),.139,'iron',0x423e3d,sides=16)
    for k in range(-2,3):
        S.block(x,-.067,3.451+.022*k,.12-abs(k)*.012,.013,.008,'iron',0x93806a)
    # The tiny freestanding letters above the cash machine.
    for j,a in enumerate((0,.1,.19)):
        S.block(3.008+a,-.06,2.553,.014,.026,.097,'iron',0xe8e3d4)
        S.block(3.036+a,-.061,2.504,.061,.025,.014,'iron',0xe8e3d4)
        if j==1:S.block(3.036+a,-.060,2.603,.061,.026,.014,'iron',0xe8e3d4)

def shutter(S,x,d,z,w,h,c):
    for j,t in enumerate((.17,.48,.795)):
        # Horizontal ledges, painted hinges and small dark iron heads.
        h0=z+h*t
        S.block(x,d-.046,h0,w-.017,.043,.066,'paint',mod(c,1.077),ch=.008)
        for u in (-.394,.393):
            S.beam((x+w*u,d-.068,h0),(x+w*u,d-.077,h0),.014,'iron',0x514f48,sides=6)
        if j!=1:
            edge=x-(1 if x>0 else -1)*(.5*w-.016)
            S.beam((edge,d-.046,h0-.048),(edge,d-.046,h0+.048),.027,'iron',0x71665d,sides=6)
            S.block(edge*.64,d-.071,h0,.143,.012,.024,'iron',mod(c,.64))


def carriage(S,x,d,z,h):
    # The access door stops at the ghost of a former cross rail. Keep the
    # letterbox and handle at street height, in front of the actual planks.
    c=0x6e3a34
    S.block(x,d-.081,z+h/2,.079,.063,h-.015,'paint',c,ch=.008)
    l=x-.95
    S.block(l,d-.079,z+.938,.037,.039,1.824,'paint',0x542a24,ch=.006)
    S.block(x-.483,d-.078,z+1.81,.928,.031,.044,'paint',0x542b26,ch=.006)
    S.block(x-.489,d-.079,z+.047,.903,.047,.061,'oak',0x67423b,ch=.011)
    for t in (l+.095,x-.139):
        for v in (1.819,.051):
            S.beam((t,d-.071,z+v),(t,d-.103,z+v),.018,'iron',0x9b7663,sides=7)
    S.block(x-.121,d-.074,z+.956,.091,.029,.094,'iron',0x47372d)
    S.beam((x-.121,d-.083,z+.965),(x-.121,d-.105,z+.965),.035,'bronze',0x967863,sides=10)
    S.beam((x-.462,d-.071,z+.977),(x-.462,d-.122,z+.977),.086,'iron',0x665145,sides=12)
    S.beam((x-.462,d-.11,z+.977),(x-.462,d-.16,z+.977),.047,'iron',0xaaa49a,sides=12)
    # A short grey cast box, folded top and dark slot. No occupant labels.
    u,v=x-1.228,z+.965
    S.block(u,d-.139,v,.287,.166,.286,'paint',0xb7aa9e,ch=.009)
    S.block(u,d-.144,v+.135,.302,.179,.033,'paint',0x887667,ch=.012)
    S.block(u,d-.224,v+.064,.181,.009,.023,'matte',0x413730)
    S.block(u,d-.231,v+.087,.219,.026,.021,'paint',0x887e77)
    S.beam((u+.105,d-.211,v-.033),(u+.105,d-.233,v-.033),.019,'iron',0x726454,sides=8)
    u=x+.433
    S.block(u,d-.086,z+1.113,.216,.031,.061,'bronze',0x98725a,ch=.01)
    S.block(u,d-.103,z+1.117,.179,.021,.029,'matte',0x39211b)
    S.block(u,d-.108,z+1.139,.206,.026,.013,'bronze',0xb28972)
    # A short section of cable and the old staple over the lintel.
    S.curve([(x-.29,3.126),(x+.11,3.118),(x+1.22,3.14),(x+1.51,3.123)],-.025,.014,0x645046)
    S.curve([(x+1.219,3.141),(x+1.204,3.103),(x+1.21,2.833)],-.211,.012,0x695045)
