"""Solid, combed silhouettes. Displacement and texture coordinates share a flow field."""
from resident_kit import *


def volume(w,name,rings,poles):
    # The tucked edge and the crown are part of the same manifold as the waves.
    n=len(rings[0])
    pts=[p for row in rings for p,uv in row]
    uv=[q for row in rings for p,q in row]
    h=len(pts)
    pts.extend(poles)
    uv.extend([(.5,.965),(.5,.025)])
    faces=[]
    for i in range(n):
        j=(i+1)%n
        for r in range(0,h-n,n):
            faces.append((r+i,r+j,r+j+n,r+i+n))
        faces.extend([(h,j,i),(h+1,h-n+i,h-n+j)])
    ob=w.mesh(name,pts,faces,'Hair mid',closed=True)
    bm=bmesh.new()
    bm.from_mesh(ob.data)
    assert all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True)>0
    bm.free()
    # Store per-vertex coordinates for the custom exporter and a matching
    # loop map in the editable master. The wrap seam runs behind the head.
    chart=ob.data.uv_layers.new(name='Comb')
    for loop in ob.data.loops:
        chart.data[loop.index].uv=uv[loop.vertex_index]
    return ob


def swept_hair(head):
    w,k=head.w,head.k
    long=k in (4,6)
    top={1:1.746,2:1.740,4:1.753,6:1.750}[k]
    part={1:-.45,2:-.23,4:-.32,6:-.39}[k]
    width={1:.086,2:.084,4:.094,6:.098}[k]
    front={1:.108,2:.105,4:.112,6:.111}[k]
    depth={1:.103,2:.107,4:.111,6:.116}[k]
    def outline(a):
        u=abs(a)
        if long:
            # A diagonal fringe turns continuously around each temple. The
            # bob curls below the ear, the longer cut fans onto the scarf.
            brow=(1.661 if k==4 else 1.65)+.012*bell((a-part)/.26)-.023*ease((a+.18)/.86)
            brow-=.022*ease((-a-.36)/.49)
            side=1.453+.009*sin(7*a+.5)+.011*cos(4*a)+.019*cos(a) if k==4 else 1.528-.021*cos(a)+.0027*sin(6*a)
            return mix(brow,side,ease((u-(.666 if k==4 else .73))/.39))
        brow=1.664+.007*bell((a-part)/.24)-.014*ease((a+.15)/.82)
        if k==2:brow-=.019*ease((a+.29)/1.)+.007*ease((-a-.3)/.45)
        else:brow-=.005*bell((a-.08)/.31)
        temple=1.596 if k==1 else 1.61
        temple-=.018*bell((u-1.22)/.11)
        temple+=.011*bell((u-1.57)/.25)
        z=mix(brow,temple,ease((u-.59)/.76))
        return mix(z,1.547 if k==1 else 1.56,ease((u-1.66)/.91))+.002*sin(6*a+.4)

    def point(a,t):
        hem=outline(a)
        z=hem+(top-hem)*sin(t*pi/2)
        r=clamp((z-1.634)/(top-1.634))
        dome=max(0,1-r**2.55)**.5
        # The long side of the part sweeps outward across the forehead.
        # Return the comb towards the ear, then follow the S bend at the nape.
        h=ease((z-1.602)/.121)
        wing=cos(a*.5)**2
        p=a-part
        bend=(1.06 if k==1 else .91)*h*wing
        if k==2:
            bend+=.48*sin(a)*ease((z-1.547)/.111)
        if k in (1,2):
            bend+=.43*wing*ease((z-1.632)/.073)
        if long:
            bend+=(.125 if k==4 else .062)*sin(42*(z-1.49)+2*a)*ease((1.68-z)/.1)
        flow=a+bend+.026*sin(4*a+11*z)
        amp=.77+.23*sin(5*flow+3*z)
        ridge=(.0032*cos(14*flow+.58*sin(5*flow))+.0014*cos(26*flow+.7*sin(4*flow))+
               .00063*sin(38*flow+1.2))*amp
        if k==2:ridge*=1.12
        # A scalloped forelock fans out of the side part, fading into the
        # same cheek-framing surface below; no independent strips.
        fringe=bell((p-.81)/.86)*bell((z-1.672)/.052)
        ridge+=fringe*(.0017*cos(15*flow+.21)+.00074*sin(29*flow+.3))
        parting=bell((p+.09*r)/.084)*ease((z-1.637)/.053)
        roll=bell((p-.59)/.75)*bell((z-1.693)/.052)
        relief=ridge+(.009 if k==1 else .011)*roll-.007*parting
        relief*=ease(t*12)*ease(dome*2.35)
        fall=ease((1.633-z)/.10)
        if long:
            curl=(.009*sin(43*(z-1.45)+2.4*a)+.007*ease((1.552-z)/.07) if k==4
                  else .005*bell((z-1.585)/.055)-.012*ease((1.562-z)/.049))
            relief+=curl*fall
        else:
            relief-=.013*fall
        # Round under at the hairline, avoiding an exposed cut edge.
        inset=(.004 if long else .006)*(1-ease(t*14))
        rad=relief-inset
        x=.006*r-(mix(depth,front,ease((cos(a)+1)/2))*dome+rad)*cos(a)
        y=(width*dome+rad)*sin(a)
        if long:
            y+=(.003 if k==6 else .006)*sin(a)*fall
            # Keep the inside turn monotonic where the temple drops into
            # the shoulder-length wave, then let the ends curl freely.
            swing=ease((abs(a)-.69)/.65) if k==4 else 1
            x+=fall*swing*(.008 if k==6 else .011)*sin(34*(z-1.518)+.76*a)
        z+=relief*r*.48
        if k in (1,2):
            y+=.009*r*r
            z+=.003*sin(a)*r*dome
        v=(top-z)/(top-(1.42 if k==4 else 1.495))
        return V((x,y,z)),(.5+.139*flow,.042+.89*v)

    az=steps(128,-pi,pi)[:-1]
    if long:
        # Keep quads short where the sweep curves down around each cheek.
        az=sorted(az+[(a+pi/128) for a in az if .615<abs(a)<1.17])
    outer=[[point(a,t) for a in az] for t in steps(31 if long else 25)[:-1]]
    # Filter only sub-strand aliasing at grazing angles on the two temples.
    cloud=np.array([[p for p,uv in row] for row in outer])
    for _ in range(2):
        delta=sum(np.roll(cloud,d,axis=axis)-cloud for d in (-1,1) for axis in (0,1))
        cloud[1:-1]+=.145*delta[1:-1]
    outer=[[(V(cloud[i,j]),uv) for j,(p,uv) in enumerate(row)] for i,row in enumerate(outer)]
    inner=[]
    for offset,lift in [(.027,.041),(.014,.007),(.006,-.001)]:
        row=[]
        for a,(p,uv) in zip(az,outer[0]):
            row.append((p+V((offset*cos(a),-offset*sin(a),lift)),(uv[0],.95+lift*.35)))
        inner.append(row)
    volume(w,'Root and crown',inner+outer,[(.003,0,1.667),(.006,.009 if k in (1,2) else 0,top)])
    if k==2:
        # A low gathered chignon with a continuous spiral and a tucked centre.
        bun=[]
        for t in steps(20,.04,pi-.04):
            row=[]
            for a in steps(80,-pi,pi)[:-1]:
                phi=a+.67*t
                radius=(.054+.0029*cos(10*a)+.0011*cos(19*a))*sin(t)
                row.append(((.113-.049*cos(t)-.009*bell((pi-t)/.37),radius*cos(phi),
                             1.633+radius*sin(phi)),(.5+.144*a,.05+.9*t/pi)))
            bun.append(row)
        volume(w,'Coiled chignon',bun,[(.064,0,1.633),(.153,0,1.633)])
        w.ring('Knit ribbon',(.092,0,1.633),(1,0,0),.05,.004,'Scarf',32,6)
