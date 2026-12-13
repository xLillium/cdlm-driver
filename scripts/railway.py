"""Langeais · voie ferrée, ponts-rails et quais. Editable with the Blender importer."""
from trackway import *
from meshpack import MeshPack
from solids import Tiles,colour,prism

BED=-.232
CONCRETE=0xe6e1d8
STAIN=0xc4bfb8
DARK=0x383432
RUST=0x684940
GALVA=0x939597
STEEL=0x5b5753
WIRE=0x53493b

def civil(L,T):
    for k,g,u,f,profile in L.spans():
        width,span,skew,base,n,l=profile
        concrete=T.get(f.x,f.z,'concrete','street',590)
        iron=T.get(f.x,f.z,'galvanised','street',410)
        detail=T.get(f.x,f.z,'detail','street',185)
        low=g['floor']-f.y-.4
        # The skew of the road opening is important at Rue François Villon.
        # The two faces of its portal are 1.97 metres out of line.
        top=-.27
        f.box(concrete,CONCRETE,0,(n+l)*.5,(top-base)*.5,span*2,l-n,top+base,3.8)
        for side in (-1,1):
            d=n if side<0 else l
            f.box(concrete,0xbfb8ae,0,d+side*.021,-.51,span*2+.05,.22,.52,3.2)
            f.box(concrete,0xd3cbbc,0,d+side*.039,-.214,span*2+.12,.30,.15,3.2)
            f.box(iron,DARK,0,d+side*.143,-.414,span*2,.032,.05)
            # Round rails and fine vertical pickets across the abutments.
            for h in (.28,.72,1.02):
                f.box(iron,STEEL,0,d,h,span*2+.60,.042,.044)
            for s in np.linspace(-span-.23,span+.23,math.ceil(span*1.04)+1):
                f.post(iron,STEEL,s,d,-.17,.053,1.217,6)
                f.box(detail,DARK,s,d,-.13,.14,.12,.061)
            for a in (-1,1):
                # Wing wall drops towards the pavement. Chamfer the cap and put
                # a dark expansion joint where it meets the principal wall.
                v=width*a
                def h(t,offset,r):
                    return f.p(t*skew+v+offset*a,t,r)
                e=d+side*2.7
                rim=[h(d,0,low),h(d,.48,low),h(e,1.16,low),h(e,.67,low),
                     h(d,0,low+1.79),h(d,.48,low+1.79),h(e,1.16,low+1.1),h(e,.67,low+1.1)]
                if a*side<0:rim=[rim[i] for i in [1,0,3,2,5,4,7,6]]
                prism(concrete,rim,STAIN,3.2,5,colour(CONCRETE))
                cap=rim[4:]+[(x,y+.108,z) for x,y,z in rim[4:]]
                prism(concrete,cap,CONCRETE,2.4)
                for off in (.08,.44):
                    f.box(detail,0x676059,v+(off+.06)*a+skew*d,d+.02*side,-base-.08,.071,.04,.055)
        for a in (-1,1):
            v=width*a
            t=.80 if k==4 else .61
            def col(b,off,r):return f.p(b*skew+v+a*off,b,r)
            for b,d in [(-.09,l),(n,-.09)]:
                q=[col(b,0,low),col(b,t,low),col(d,t,low),col(d,0,low),col(b,0,-base),col(b,t,-base),col(d,t,-base),col(d,0,-base)]
                if a<0:q=[q[i] for i in [1,0,3,2,5,4,7,6]]
                prism(concrete,q,0xb8b4ad,3.65,5,colour(0xe4ddcd))
                q=[col(b,0,-base-.29),col(b,t,-base-.29),col(d,t,-base-.29),col(d,0,-base-.29),
                   col(b,-.54,-base),col(b,t+.40,-base),col(d,t+.40,-base),col(d,-.54,-base)]
                if a<0:q=[q[i] for i in [1,0,3,2,5,4,7,6]]
                prism(concrete,q,0xcac5be,3.1)
                # Footing with a shallow stone lip.
                mid=(b+d)*.5
                for off,j,h in [(-.047,.18,.7),(-.019,.12,.84)]:
                    f.beam(concrete,0xa69c90,(v+skew*b+off*a,b,low+h*.5),(v+skew*d+off*a,d,low+h*.5),j,h,3.1)
            if k==4:
                for s in np.arange(n+1.36,l-.34,2.55):
                    f.box(iron,DARK,v+skew*s-.107*a,s,-base-.53,.19,.32,.15)
                    f.box(detail,0xd9bf83,v+skew*s-.21*a,s,-base-.53,.03,.24,.085)
        # Condensation lines at concrete joints, modelled on the underside.
        for j in np.arange(n+.65,l-.55,1.76):
            f.box(detail,0x70695e,0,j,-base-.004,span*2-.25,.035,.01)

def bed(L,T):
    rng=np.random.default_rng(952)
    # Continuous swept rail profiles with polished heads and rusty webs.
    step=np.linspace(0,L.length,math.ceil(L.length/3.2)+1)
    step=np.sort(np.r_[step,L.cross-8.5,L.cross+8.5])
    for s,t in zip(step,step[1:]):
        if t-s<.003:continue
        p=L.at(s);q=L.at(t)
        fill=T.get(p.x,p.z,'ballast','rail',525)
        dark=T.get(p.x,p.z,'detail','rail',190)
        steel=T.get(p.x,p.z,'railhead','rail',320)
        if abs(.5*(s+t)-L.cross)>8.5:
            for a,b,y,v in [(-4.89,-3.38,-.64,BED),(-3.38,3.38,BED,BED),(3.38,4.89,BED,-.64)]:
                fill.face([p.p(0,a,y),p.p(0,b,v),q.p(0,b,v),q.p(0,a,y)],colour(0xcac2c1),
                          [(a/2.5,s/2.5),(b/2.5,s/2.5),(b/2.5,t/2.5),(a/2.5,t/2.5)])
        for k in (-1,1):
            for r in (-.754,.754):
                a=p.width*k*.5+r;b=q.width*k*.5+r
                def face(batch,w1,h,w2,h2,c):
                    batch.face([p.p(0,a+w1,h),p.p(0,a+w2,h2),q.p(0,b+w2,h2),q.p(0,b+w1,h)],colour(c))
                face(steel,-.037,.001,.037,.001,0xdbd6c9)
                face(dark,-.079,-.152,.079,-.152,RUST)
                for side in (-1,1):
                    face(dark,side*.037,.0,side*.037,-.046,0x865b49)
                    face(dark,side*.016,-.046,side*.016,-.155,RUST)
    for s in np.arange(2,L.length,.616):
        if abs(s-L.cross)<8.7:continue
        f=L.at(s)
        sleepers=T.get(f.x,f.z,'concrete','rail',160)
        for k in (-1,1):
            d=k*f.width*.5
            v=round(rng.random()*24+143)
            f.box(sleepers,colour((v,v-5,v-13)),0,d,-.225,.249,2.54,.133,2.1,5)
    # Rubber infill panels and expansion joints through the level crossing.
    f=L.at(L.cross)
    slab=T.get(f.x,f.z,'concrete','rail',390)
    thin=T.get(f.x,f.z,'detail','rail',190)
    for i in range(-9,9):
        for j,(a,b) in enumerate([(-4.27,-2.681),(-2.532,-1.167),(-1.003,1.003),(1.167,2.532),(2.681,4.27)]):
            y=(a+b)*.5
            x=i+.5
            mix=abs(x-y*.54+.42)
            if mix<5.44:
                f.box(slab,0xb5b6b2 if j%2==0 else 0x918c84,x,y,-.066,.991,b-a,.127,2.41,5)
                for edge in (a+.084,b-.084):
                    f.box(thin,0x585352,x,edge,-.001,.932,.033,.004,0,5)
            else:
                f.box(slab,0x766f64,x,y,-.282,1,b-a,.15,2.41,5)

def power(L,T):
    for sign,group in zip([-1,1],L.src['masts']):
        wires=[]
        for i,(s,d,measured) in enumerate(group):
            near=min(L.src['gaps'],key=lambda g:abs(g['s']-s))
            if not measured and abs(near['s']-s)<near['width']+2.2:
                s=near['s']+near['width']+2.6
            f=L.at(s)
            metal=T.get(f.x,f.z,'galvanised','street',605)
            detail=T.get(f.x,f.z,'detail','street',190)
            concrete=T.get(f.x,f.z,'concrete','street',590)
            # Alternating lateral stagger. Compression arms, insulator bells,
            # masts, tensioner beams and counterweights are all separate solids.
            a=sign*f.width*.5+(.16 if i%2 else -.16)
            height=8.39 if measured else 8.19
            f.box(concrete,STAIN,0,d,-.49,.77,.71,1.4,2.2)
            f.box(metal,STEEL,0,d,.29,.45,.4,.16)
            for x in (-.1,.1):
                f.box(metal,STEEL,x,d,height*.5,.033,.235,height)
            f.box(metal,0x6a6561,0,d,height*.5,.20,.045,height)
            f.box(metal,GALVA,0,d,height+.024,.25,.275,.049)
            tip=a-.45*sign
            upper=7.13
            f.beam(metal,0x847e76,(0,d,upper),(0,tip,upper),.079)
            f.beam(metal,0x817e78,(0,d,7.99),(0,a,upper),.049)
            f.beam(metal,0x8c8172,(0,d,5.04),(0,a+sign*.43,upper),.083)
            f.beam(metal,0x7d7770,(0,a,upper),(0,a,5.55),.038)
            f.beam(metal,0x766d64,(0,d,5.98),(0,a,5.55),.042)
            for j in range(6):
                f.box(detail,0x473a34,0,d-sign*(.24+j*.075),upper,.18,.038,.18)
            for h in (1.45,3.9,5.01,upper):
                f.box(detail,GALVA,0,d,h,.29,.27,.078)
            if i%13==0 and abs(s-L.cross)>30:
                for j in range(11):
                    f.post(detail,0x635e51,.36,d,1.29+j*.123,.30,.103,8)
                f.beam(metal,STEEL,(.36,d,2.47),(.36,d,7.96),.045)
                f.box(metal,STEEL,.16,d,7.9,.51,.21,.17)
            wires.append((s,a,d))
        for (start,a,d),(end,b,e) in zip(wires,wires[1:]):
            p=L.at(start)
            count=math.ceil((end-start)/6.7)
            pts=[]
            for j in range(count+1):
                frac=j/count
                s=start+(end-start)*frac
                f=L.at(s)
                w=a+(b-a)*frac
                high=7.13-.83*4*frac*(1-frac)
                q=f.xy(0,w)
                feed=f.xy(0,d+(e-d)*frac)
                pts.append([(*q,f.y+5.545),(*q,f.y+high),(*feed,f.y+8.12-.78*4*frac*(1-frac))])
            for j,(q,r) in enumerate(zip(pts,pts[1:])):
                b0=T.get(q[0][0],q[0][1],'galvanised','rail',360)
                for k,th in enumerate([.027,.023,.024]):
                    # Two perpendicular ribbons for long, subpixel wires.
                    x,z,y=q[k];u,v,w=r[k];t=th*.5
                    b0.face([(x,y-t,z),(u,w-t,v),(u,w+t,v),(x,y+t,z)],colour(WIRE))
                    b0.face([(x,y,z-t),(u,w,v-t),(u,w,v+t),(x,y,z+t)],colour(WIRE))
                x,z,y=q[0];u,v,w=q[1]
                b0.face([(x-.009,y,z),(x+.009,y,z),(u+.009,w,v),(u-.009,w,v)],colour(WIRE))
def platforms(L,T):
    for plat in L.src['platforms']:
        a,b,k=plat['start'],plat['end'],plat['side']
        steps=np.linspace(a,b,math.ceil((b-a)/2.2)+1)
        for s,t in zip(steps,steps[1:]):
            f=L.at(s);q=L.at(t)
            batch=T.get(f.x,f.z,'concrete','street',590)
            paint=T.get(f.x,f.z,'detail','street',185)
            for d,e,h,c in [(3.47,3.79,.41,0xf5ecd9),(3.79,4.12,.41,0xc2bdb2),(4.12,4.59,.41,0xf1e8ce),
                            (4.59,7.69,.41,0x958f87)]:
                x,y=sorted((d*k,e*k))
                batch.face([f.p(0,x,h),f.p(0,y,h),q.p(0,y,h),q.p(0,x,h)],colour(c),
                           [(x/3,s/3),(y/3,s/3),(y/3,t/3),(x/3,t/3)])
            for d in (3.47,7.68):
                batch.face([f.p(0,k*d,-.82),f.p(0,k*d,.41),q.p(0,k*d,.41),q.p(0,k*d,-.82)],colour(0xbdb7ac))
            for d in (3.77,4.62):
                paint.face([f.p(0,k*(d-.032),.417),f.p(0,k*(d+.032),.417),q.p(0,k*(d+.032),.417),q.p(0,k*(d-.032),.417)],
                           colour(0xe0d5ae),flip=k<0)
            for j in (0,1):
                f.box(paint,0x6d645a,(t-s)*.5*j,3.99*k,.413,.023,1.03,.009)
        # Small platform luminaires on the actual long platform edge.
        for s in np.arange(a+5,b-3,27):
            if k<0 and -83<s-L.src['stop']<-19:continue
            f=L.at(s)
            m=T.get(f.x,f.z,'galvanised','street',410)
            f.post(m,0x71777a,0,k*6.37,.37,.146,4.7,8,.090)
            f.box(m,0x717779,0,k*6.26,5.1,.98,.44,.126)
            f.box(m,0xece7df,0,k*6.24,5.018,.88,.36,.065)
def main():
    rail=Line();pack=MeshPack('railway');T=Tiles(151)
    civil(rail,T);power(rail,T);platforms(rail,T)
    T.emit(pack)
    bed(rail,T)
    T.emit(pack)
    pack.save()
if __name__=='__main__':main()
