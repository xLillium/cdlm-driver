"""Street-level stone and joinery, in metres in the façade's local frame.

The front lies on y=0. Positive y goes into the building. Negative y is the
street. Each frontage owns its own openings. Wall strips are tessellated only
in the remaining area, so shop displays and entrance reveals are real spaces.
"""
from landmark_lib import *
import random
from pathlib import Path
UV=json.loads((Path(__file__).parent/'gambetta_text.json').read_bytes())
MATS.update({
 'type':(None,1,0xffffff,.72,0.),
 'vitrine':(None,1,0xffffff,.079,.17),
 'lampes':(None,1,0xffffff,.32,.0),
 'piece':(None,1,0xffffff,.63,.03),
 'nuit':(None,1,0xffffff,.32,.03),
 'tissu':(None,1,0xffffff,.88,.0),
})
BLANC=0xefe9d9
CRAIE=0xe6d7bf
LIN=0xbeb8ac
CLAIR=0xddd8cc
FER=0x343233
ZINC=0x817e7b
LAITON=0xc5a775
CIEL=0x8cabbc
BLEU=0x23485c
BLEUNUIT=0x193649
BASALTE=0x333637
BORD=0x79594b
BRUN=0x62362e
BORDEAUX=0x67332f
VERRE=0x302c28
R=random.Random(59931)
class Rue(Scene):
    def mat(self,key):
        if key in self.mats:return self.mats[key]
        m=super().mat(key)
        m.use_backface_culling=False
        if key!='type' or self.low:return m
        nt=m.node_tree;link=nt.links.new
        im=nt.nodes.new("ShaderNodeTexImage")
        im.image=bpy.data.images.load(str(BUILD/'landmark_textures/facades-type.png'),check_existing=True)
        im.location=(-320,60)
        step=nt.nodes.new('ShaderNodeMath');step.operation='ROUND'
        step.location=(45,50)
        link(im.outputs['Alpha'],step.inputs[0]);link(step.outputs[0],nt.nodes['Principled BSDF'].inputs['Alpha'])
        return m
    def label(self,key,x,d,z,w,h,col=BLANC,ang=0):
        if self.low:return
        left,bottom,right,top=UV[str(key)]
        with self.local(x,d,z,ang):
            self.put([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[(0,1,2,3)],
                'type',col,[[(left,bottom),(right,bottom),(right,top),(left,top)]])
    def slab(self,x,y,z,w,h,col,mat='matte',tone=None):
        # Front-only trim, normally recessed inside a wall.
        if w<.001 or h<.001:return
        p=[(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)]
        if tone:col=[mod(col,tone),mod(col,tone),tint(col),tint(col)]
        self.put(p,[(0,1,2,3)],mat,col)
    def curve(self,path,d,width,col=FER):
        # One strip through a scrolled ironwork centreline. Geometry keeps the
        # hand-forged profile legible below the pixel width of a round tube.
        pts=[];faces=[]
        for i,(x,z) in enumerate(path):
            a=path[max(i-1,0)];b=path[min(i+1,len(path)-1)]
            u,v=b[0]-a[0],b[1]-a[1]
            ratio=width*.5/max(.0001,math.hypot(u,v))
            pts.extend([(x+v*ratio,d,z-u*ratio),(x-v*ratio,d,z+u*ratio)])
            if i:faces.append((2*i-2,2*i,2*i+1,2*i-1))
        self.put(pts,faces,'iron',col)
    def strip(self,x,d,z,w,h,col,mat='paint',rr=.018):
        self.block(x,d,z,w,rr,h,mat,col)
    def rail(self,x,y,z,w,h=.79,c=FER,fancy=True):
        if self.low:
            self.slab(x,y,z+h/2,w,h*.71,mod(c,1.2),'iron')
            return
        self.block(x,y,z+h,w+.038,.049,.043,'iron',c,ch=.007)
        self.block(x,y,z+.042,w,.034,.029,'iron',c)
        for t in (x-w/2,x+w/2):
            self.block(t,y,z+h*.5,.033,.039,h,'iron',c)
        if fancy:
            divisions=max(1,round(w/.53));a=w/divisions
            self.slab(x,y-.019,z+h-.101,w,.016,c,'iron')
            for i in range(divisions):
                p=x-w*.5+a*(i+.5)
                self.slab(p,y-.021,z+h*.5,.018,h-.041,c,'iron')
                for s in (-1,1):
                    # two symmetric, counter-wound scrolls
                    for top in (False,True):
                        cz=z+(.66*h if top else .29*h)
                        ox=p+s*.231*a
                        points=[]
                        for t in span(0,1.,11):
                            angle=-pi+.2+1.66*pi*t
                            radius=1-.6*t
                            points.append((ox+s*.221*a*radius*cos(angle),cz+(-1 if top else 1)*h*.185*radius*sin(angle)))
                        self.curve(points,y-.027,.018,c)
                if i:self.slab(p-a/2,y-.027,z+h*.50,.016,h-.05,c,'iron')
        else:
            for t in span(x-w/2,x+w/2,max(2,int(w/.36))):
                self.slab(t,y-.023,z+h*.5,.016,h-.04,c,'iron')
            a=x-w/2;b=x+w/2
            self.curve([(a,z+.06),(b,z+h-.042)],y-.018,.019,c)
            self.curve([(b,z+.06),(a,z+h-.042)],y-.018,.019,c)
    def panel(self,x,y,z,w,h,c,mat='paint',deep=True):
        # Mitred sunken panel and its fine edge highlights.
        b=min(.049,w*.139,h*.13)
        self.strip(x,y,z,w,h,mod(c,.68),mat)
        if w<.10 or h<.12 or self.low:return
        if deep:
            for s in [-1,1]:
                self.strip(x+s*(w-b)*.5,y-.018,z,b,h,c,mat,.029)
                self.strip(x,y-.019,z+s*(h-b)*.5,w-2*b,b,mod(c,1-.08*s),mat,.025)
        self.slab(x,y-.014,z,w-2.6*b,h-2.6*b,c,mat)
    def pot(self,x,y,z,r,h,c):
        self.lathe(x,y,[(z,r*.66),(z+h*.077,r*.69),(z+h*.926,r*.967),(z+h*.93,r),(z+h,r),(z+h,r*.886),(z+h*.853,r*.84)],'matte',c,n=14)
        self.lathe(x,y,[(z+h*.91,r*.879),(z+h*.928,r*.878)],'matte',0x3c3029,n=14)
    def lantern(self,x,y,z,h=.61,arm=.42):
        r=h*.294
        if self.low:return
        self.beam((x,y,z+h*.20),(x,y+arm,z+h*.34),.034,'iron',FER,sides=7)
        self.lathe(x,y,[(z-.61*h,.018),(z-.57*h,.035),(z-.52*h,.025),(z-.44*h,r*.63),(z-.4*h,r*.69)],'iron',FER,n=4,phase=pi/4,soft=False)
        self.lathe(x,y,[(z-h*.406,r*.669),(z+h*.26,r)],'lampes',0xf3dbba,n=4,phase=pi/4,soft=False)
        self.lathe(x,y,[(z+.25*h,r*1.14),(z+.295*h,r*1.14),(z+.51*h,r*.19),(z+.576*h,.011)],'iron',FER,n=4,phase=pi/4,soft=False)
        for i in range(4):
            t=i*pi/2+pi/4;dx=cos(t)*r;dy=sin(t)*r
            self.beam((x+dx*.69,y+dy*.69,z-h*.43),(x+dx*1.01,y+dy*1.01,z+h*.27),.017,'iron',FER)

class Front:
    def __init__(self,S,name,site):
        self.S=S;self.name=name;self.site=site
        self.W=site['length']
        self.H=min(min(a,b) for l,r,a,b in site['outline'])
        self.relief=[]
        self.tint=.97
        self.facing='stone'
    def ground(self,x):
        d=self.site['ground']
        return float(np.interp(x,np.linspace(.05,self.W-.05,len(d)),d))
    def cut(self,x,z,w,h,depth=.193,c=.89,liner='mineral',sill=True):
        S=self.S
        a=x-w*.5;b=x+w*.5;l=z;u=z+h
        assert -.012<a and b<self.W+.012,(self.name,'beyond façade',a,b,self.W)
        assert h>.06 and w>.05
        self.relief.append((a,b,l,u))
        if depth<.003:return
        # Return jambs, soffit and threshold. The stone returns are shaded
        # towards the back, leaving no paper-thin or unsupported apertures.
        for j in [a,b]:
            S.block(j,.5*depth,.5*(u+l),.024,depth+.003,h+.022,liner,c,
                vary=lambda X,Y,Z: max(.45,1-.51*Y/depth))
        # Project the soffit lip beyond the facade. Set the ceiling back
        # behind that edge, leaving its depth and the room height intact.
        S.block(x,.5*depth-.003,u,w+.01,depth+.006,.021,liner,mod(c,.70))
        if sill:S.block(x,depth*.5,l,w+.017,depth+.015,.021,liner,c)
    def finish(self,plinth=True,course=True,pipe=True):
        S=self.S;W=self.W;H=self.H;mat=self.facing
        S.section('02 · Tuffeau et enduits',self.name+' · maçonnerie')
        # Break wall strips at the edges of all holes and the surveyed eaves.
        Rf=self.relief;lo=-.75
        for sl,sr,sy,ey in self.site['outline']:
            if sr-sl<.0009:continue
            def top(x):return lin(sy,ey,(x-sl)/(sr-sl))+.012
            cuts=sorted({sl,sr}|{t for row in Rf for t in row[:2] if sl<t<sr})
            for a,b in zip(cuts,cuts[1:]):
                if b-a<.0005:continue
                q=(a+b)*.5
                holes=sorted((l,u) for left,right,l,u in Rf if left<q<right)
                def write_wall(l,r,cap=False):
                    al,bl=top(a),top(b)
                    if min(al,bl)<l+.001:
                        if max(al,bl)<=l+.001:return
                    h1,h2=min(al,r),min(bl,r)
                    p=[(a,0,l),(b,0,l),(b,0,max(l+.001,h2)),(a,0,max(l+.001,h1))]
                    def lum(x,z):
                        v=max(0,z-self.ground(x))
                        shade=.68+.32*min(v/1.65,1)
                        if v>3:shade*=min(1,.70+max(0,top(x)-v)*.42)
                        return mod(self.tint,shade)
                    if min(h1,h2)>l+.001:
                        self.wall(p,mat,[lum(x,z) for x,y,z in p])
                    elif max(h1,h2)>l+.01:
                        m=lin(a,b,(l-h1)/(h2-h1))
                        p=[(a,0,l),(m,0,l),(a,0,h1)] if h1>l else [(m,0,l),(b,0,l),(b,0,h2)]
                        self.wall(p,mat,[lum(x,z) for x,y,z in p])
                k=lo
                for l,u in holes:
                    if l-k>.002:write_wall(k,l)
                    k=max(k,u)
                write_wall(k,40,True)
                if plinth:
                    e=min(.42,*[e[0] for e in holes],1.)
                    if e>-.08:
                        self.base_course(a,b,e)
        if course and H>4.1:
            self.eaves()
        if pipe and not S.low and H>2:
            self.pipe(W-.077 if pipe==True else float(pipe))
    def pipe(self,x):
        S=self.S;H=self.H
        S.lathe(x,-.116,[(-.33,.059),(.77,.059),(.80,.069),(.83,.069),(.85,.052),(H-.36,.052),(H-.24,.070),(H-.18,.078)],'iron',ZINC,n=9)
        for k in np.arange(.71,H-.12,1.82):
            S.lathe(x,-.116,[(k-.025,.069),(k+.025,.069)],'iron',0x535250,n=8)
            S.block(x,-.048,k,.163,.115,.024,'iron',0x645f5a)
    def base_course(self,a,b,e):
        self.S.block(.5*(a+b),-.012,(e-.45)/2,b-a,.036,e+.45,'damp',.92)
    def wall(self,points,mat,colour):
        self.S.put(points,[tuple(range(len(points)))],mat,colour)
    def eaves(self):
        S=self.S;H=self.H;W=self.W
        for dz,out,h,c in [(-.30,.060,.16,.926),(-.172,.104,.09,.91),(-.095,.148,.063,.95)]:
            S.block(W/2,-out*.5,H+dz,W+.018,out+.01,h,'mineral',c)
    def band(self,h,w=.106,d=.09,c=.97):
        self.S.block(self.W/2,-d*.5,h,self.W+.011,d+.007,w,'mineral',c,ch=.006)
    def plate(self,n,x,z=3.12):
        if self.S.low:return
        self.S.block(x,-.037,z,.233,.071,.156,'paint',BLEUNUIT,ch=.007)
        self.S.label(n,x,-.075,z,.067 if int(n)<10 else .133,.098)
    def quoins(self,x,upper=None,off=.316):
        hh=upper if upper else self.H-.26
        for i in range(math.ceil(hh/.326)):
            h=hh/math.ceil(hh/.326)
            w=off*(1 if i%2 else 1.48)
            self.S.block(w/2 if x==0 else self.W-w/2,-.028,i*h+h/2,w,.073,h-.004,'stone',.86+R.random()*.14)
    def shade(self,x,z,w,h,c,kind='slat',side=0):
        S=self.S
        if side:
            with S.local(x+side*(w*.5+.043),-.073,z,ang=-side*(.56 if kind=='half' else .034)):
                self.leaf(side*w*.25,0,0,w*.486,h,c,kind)
        else:
            self.leaf(x-w*.25,.014,z,w*.491,h,c,kind)
            self.leaf(x+w*.25,.014,z,w*.491,h,mod(c,.92),kind)
    def leaf(self,x,d,z,w,h,c,kind):
        S=self.S
        S.block(x,d,z+h*.5,w,.054,h,'paint',c,ch=.006)
        if S.low:return
        if kind in ('slat','half','louvre'):
            n=1 if kind=='louvre' else 2
            for i in range(n):
                low=h*i/n+.062;high=h*(i+1)/n-.056
                if kind=='louvre':low=h*.67
                S.slab(x,d-.028,z+(low+high)*.5,w-.090,high-low,mod(c,.36),'paint')
                for j in np.arange(low+.014,high,.054):
                    S.slab(x,d-.033,z+j,w-.093,.031,mod(c,1.04),'paint')
        else:
            for u in (-.299,-.10,.10,.299):S.slab(x+w*u,d-.028,z+h*.5,.009,h,mod(c,.35),'paint')
        for u in [.14,.846]:
            if kind=='bois':S.block(x,d-.041,z+h*u,w+.01,.034,.058,'paint',mod(c,.88))
            if kind=='iron':S.block(x,d-.04,z+h*u,w*.79,.025,.032,'iron',FER)


    def glazing(self,x,y,z,w,h,col,mat,tone=None,dormer=False):
        self.S.slab(x,y,z,w,h,col,mat,tone)
        return False

    def window(self,x,z,w=1.05,h=1.70,c=CLAIR,shutter=None,bar=0,grid=3,arc=0.,trim=.12,
               pediment=False,blind=False,volet=None,depth=.217):
        S=self.S
        self.cut(x,z,w,h,depth)
        d=depth-.03
        l=x-w*.5;r=x+w*.5
        solid=shutter in ('slat','closed','bois','louvre','iron')
        if not solid:
            # Ebonised or pale timber, real muntins and graded, dark glass.
            glass=R.choice([0x3e4543,0x344351,0x333333,0x423e39,0x3d474e,0x2d3e4c])
            mapped=self.glazing(x,d+.016,z+.5*h,w+.022,h+.023,glass,'nuit' if R.random()>.48 else 'glass',.33)
            if not S.low:
                if blind:
                    v=R.choice([.12,.28,.96,.8])
                    S.slab(x,d-.003,z+h*(1-v*.5),w,h*v,0xccc6c0)
                    for a in np.arange(z+h-h*v,z+h,.042):
                        S.slab(x,d-.011,a,w,.008,0x988a83)
                elif R.random()>.42:
                    # A split curtain catches a thin strip of reflected skylight.
                    for side in (-1,1):
                        for k in range(5):
                            width=w*.036
                            q=x+side*(w*.464-width*k)
                            # Maintain the street's seeded night schedule even when
                            # the curtain is part of the projected room.
                            shade=mod(0x877b73,.52+.32*R.random())
                            if not mapped:S.slab(q,d+.012,z+h*.5,width,h*.935,shade,'matte',.55)
                for pos in (l+.032,r-.032,x):
                    S.block(pos,d-.008,z+h*.5,.071 if pos==x else .074,.064,h,'paint',c)
                for a in span(.038,h-.044,grid):
                    S.strip(x,d-.023,z+a,w,.069 if a<.07 or a>h-.069 else .032,c,'paint',.043)
                if grid>3:
                    for side in (-1,1):S.strip(x+side*w*.25,d-.018,z+h*.5,.026,h,c,'paint')
                if shutter:
                    for q in (-1,1):self.shade(x,z,w,h,volet or c,shutter,q)
        else:
            S.slab(x,d,z+.5*h,w,h,0x352f30,'matte')
            self.shade(x,z,w,h,volet or c,shutter)
        self.surround(x,z,w,h,trim,arc,c,pediment)
        if not S.low and bar:
            S.rail(x,-.197,z+.023,w+.171,.69 if bar==1 else .82,FER if bar!=3 else LIN,bar!=1)
            for s in (-1,1):
                S.block(x+s*(w*.5+.086),-.094,z+(.71 if bar==1 else .84),.038,.222,.037,'iron',FER)
    def surround(self,x,z,w,h,trim,arc,c,pediment):
        S=self.S;l=x-w*.5;r=x+w*.5
        S.block(x,-.063,z-.063,w+.224,.264,.141,'mineral',.88,ch=.011)
        if not S.low:
            S.block(x,-.049,z-.136,w+.147,.176,.049,'mineral',.67)
            if trim>0:
                for t in (l-trim*.47,r+trim*.47):
                    S.block(t,-.024,z+h/2,trim,.065,h+.05,'stone',.981,ch=.004)
                    S.slab(t+math.copysign(trim*.369,x-t),-.06,z+h*.5,.014,h,.73,'mineral')
                if arc<=.01:
                    S.block(x,-.028,z+h+trim*.665,w+2.03*trim,.073,trim*1.35,'stone',1.,ch=.006)
                    if pediment:
                        S.block(x,-.102,z+h+trim*1.55,w+2.9*trim,.21,.091,'mineral',.88,ch=.008)
                        S.block(x,-.063,z+h+trim*1.85,w+2.2*trim,.117,.127,'mineral',.96)
                else:self.voute(x,z+h,w,arc,trim,c,False)
    def voute(self,x,z,w,drop,trim,c,fill=True):
        S=self.S
        n=6 if S.low else 12
        if fill:S.block(x,.027,z+.013,w,.025,.048,'stone',1.)
        # Segmental lintel with radiating voussoirs, wedge-shaped keys.
        for i in range(n):
            def corner(f,outer=0.):
                xloc=(f-.5)*(w+2*outer*trim)
                return (x+xloc,z+outer*trim-((f-.5)*2)**2*drop)
            a=i/n;b=(i+1)/n
            shape=[corner(a),corner(b),corner(b,1),corner(a,1)]
            S.prism(shape,-.065,.145,'mineral',.82+.17*R.random(),1)
            if not S.low:
                p=corner(a);q=corner(a,1)
                S.curve([p,q],-.066,.006,0xa99f8c)
    def stair(self,x,w,z,steps):
        S=self.S
        s0=self.ground(x)
        for i in range(steps):
            t=(steps-i)*.289
            top=lin(s0,z,(i+1)/steps)
            S.block(x,-t*.5+.009,s0-.205+(top-s0)*.5,w+.128,t+.06,top-s0+.41,'mineral',.88,ch=.021)
            S.block(x,-t+.006,top-.037,w+.147,.121,.078,'stone',.918,ch=.012)
    def frame(self,x,w,z,h,arc,c):
        S=self.S
        if arc:self.voute(x,z+h,w,arc,.17,c)
        if not S.low:
            for a in (-1,1):
                S.block(x+a*(w*.5+.086),-.012,z+h*.5,.175,.064,h,'stone',.97)
            if not arc:S.block(x,-.029,z+h+.099,w+.37,.086,.2,'stone',.98,ch=.008)
    def door(self,x,w=1.02,h=2.49,c=BRUN,z=None,style='raised',d=.169,arc=0,transom=.32,steps=0):
        S=self.S
        if z is None:z=self.ground(x)+.078
        self.cut(x,z,w,h,d)
        if steps>0:self.stair(x,w,z,steps)
        self.frame(x,w,z,h,arc,c)
        if style=='gate':
            S.block(x,d,z+h*.5,w,.036,h,'paint',mod(c,.64))
            if S.low:return
            for i in range(round(w/.135)):
                part=w/round(w/.135)
                S.block(x-w*.5+part*(i+.5),d-.033,z+h*.5,part-.005,.042,h-.013,'paint',mod(c,.80+.24*R.random()))
            self.gate_fittings(x,d,z,h,c)
            return
        S.block(x,d+.016,z+h*.5,w,.062,h,'paint',c)
        if S.low:return
        f=d-.021
        clear=h-transom
        if transom>.11:
            S.slab(x,f,z+h-transom*.5,w-.096,transom-.077,VERRE,'glass')
            for g in (-.166,.16):S.strip(x+g*w,f-.005,z+h-transom*.5,.018,transom,c)
        pairs=2 if w>1.45 else 1
        for i in range(pairs):
            span=w/pairs;u=x-w*.5+span*(i+.5)
            if style=='bois':
                for t in np.arange(u-span*.5+.047,u+span*.49,.133):
                    S.slab(t,f,z+clear*.5,.009,clear,mod(c,.38))
            else:
                S.panel(u,f,z+.36,span*.812,.489,c)
                if style in ('vitre','grille'):
                    gw=span-.183;gh=clear-.85
                    S.slab(u,f,z+.734+gh*.5,gw,gh,0x343b40,'glass',.37)
                    S.strip(u,f-.022,z+.734+gh*.5,.032,gh,c)
                    if style=='vitre':
                        for j in (1,2):S.strip(u,f-.016,z+.734+gh*j/3,gw,.027,c)
                    else:
                        for k in (-1,1):
                            v=u+k*gw*.243
                            S.strip(v,f-.024,z+.734+gh*.5,.017,gh,FER,'iron')
                            for turn in (-1,1):
                                path=[(v+gw*.182*cos(t*pi*4),z+.734+gh*(.53+.47*t*turn)) for t in np.linspace(0,1,18)]
                                S.curve(path,f-.043,.016,c)
                else:
                    for k in (-1,1):S.panel(u+k*span*.204,f,z+.695+(clear-.77)*.5,span*.367,clear-.789,c)
            self.pull(u,f,z,span)
    def gate_fittings(self,x,d,z,h,c):
        S=self.S
        S.block(x,d-.078,z+h/2,.063,.071,h,'paint',c)
        S.block(x-.111,d-.108,z+1.12,.04,.031,.18,'bronze',LAITON)
        S.block(x+.218,d-.111,z+.86,.316,.044,.054,'iron',FER)
    def pull(self,u,f,z,span):
        S=self.S
        S.block(u-.29*span,f-.047,z+1.018,.035,.045,.243,'bronze',LAITON,ch=.005)
        S.block(u-.29*span+.039,f-.101,z+1.07,.129,.054,.03,'bronze',LAITON,ch=.009)
        S.block(u,f-.068,z+.709,.297,.044,.037,'bronze',LAITON)
    def auvent(self,x,z,w,depth,c,label=None,text=BLANC,light=False):
        S=self.S
        fall=min(.61,.11+depth*.247)
        hx=w*.5
        S.block(x,-.225,z,w+.148,.232,.149,'iron',0x635f55,ch=.036)
        if S.low:count=1
        else:count=max(3,round(w/.57))
        for i in range(count):
            l=x+(i/count-.5)*w;r=l+w/count
            color=mod(c,1+R.uniform(-.041,.039))
            S.prism([(-.24,z),(-depth,z-fall),(-depth,z-fall-.027),(-.24,z-.027)],l,r,'tissu',color,0)
            if not S.low and i>0:S.beam((l,-.23,z+.005),(l,-depth,z-fall+.005),.007,'tissu',mod(c,.86))
        S.block(x,-depth,z-fall-.104,w,.048,.215,'tissu',c,ch=.007)
        S.block(x,-depth-.024,z-fall-.201,w,.008,.009,'tissu',mod(c,1.27))
        if not S.low:
            for t in (x-hx+.09,x+hx-.09):
                S.beam((t,-.211,z-.41),(t,-depth+.04,z-fall-.067),.034,'iron',0x878580)
                S.beam((t,-.225,z-.39),(t,-depth*.64,z-fall*.70-.026),.025,'iron',0x99978c)
            if label:S.label(label,x,-depth-.028,z-fall-.109,min(3.21,w*.86),.151,text)
    def board(self,x,z,w,h,c,label,tc=BLANC,scale=.77,d=-.189,rebate=True):
        S=self.S
        S.block(x,d+.084,z,w,.16,h,'paint',c,ch=.012)
        if not S.low and rebate:
            for v in [-1,1]:S.block(x,d+.033,z+v*(h*.5-.021),w+.018,.136,.049,'paint',mod(c,1+v*.12),ch=.008)
        if label:S.label(label,x,d-.012,z,w*scale,h*.456,tc)
    def placard(self,x,z,w,h,bg,key,c=BLANC,d=.0):
        S=self.S
        S.block(x,d,z,w,.034,h,'paint',bg,ch=.009)
        S.label(key,x,d-.022,z,w*.832,h*.68,c)
    def blade(self,x,z,w,h,color,key,vertical=False):
        S=self.S
        if S.low:return
        S.block(x,-w*.5-.09,z+h*.5+.084,.052,w+.31,.052,'iron',FER)
        S.block(x,-.078,z+h*.5,.074,.129,.63,'iron',FER)
        with S.local(x,-w*.5-.238,z,pi/2):
            S.block(0,0,0,w,.096,h,'paint',color,ch=.016)
            for angle in [0,pi]:
                with S.local(ang=angle):
                    if vertical:
                        inc=(h-.16)/len(key)
                        for i,j in enumerate(key):
                            S.label(j,0,-.054,(len(key)*.5-i-.5)*inc,w*(.203 if j=='I' else .51),inc*.834)
                    else:S.label(key,0,-.054,0,w*.739,min(h*.50,w*.397))
            for u in (-w*.38,w*.38):S.block(u,0,h*.5+.04,.018,.018,.137,'iron',FER)


    def bay(self,x,w,h=2.62,c=BLEU,n=4,door=None,z=None,plinth=.41,recess=.07,stock='cafe',
            base=None,posts=True,rail=.081,light=False):
        S=self.S
        if z is None:z=max(.023,self.ground(x)+.024)
        left=x-w/2;right=x+w/2
        if isinstance(door,int):door=[door]
        if door==None:door=[]
        if isinstance(n,int):n=[w/n]*n
        else:n=[w*k/sum(n) for k in n]
        room=R.uniform(1.72,2.38)
        # Recessed display windows, angled returns into shop entries and
        # weatherproof stone floor reaching the actual street threshold.
        self.cut(x,z,w,h,room,.52,'mineral')
        S.block(x,-.018,(z-.46)*.5,w+.08,.261,z+.46,'mineral',.77,ch=.013)
        S.slab(x,room+.009,z+h*.5,w+.025,h+.045,0x58483b,'piece',.38)
        S.block(x,room*.5,z+.013,w,room,.036,'matte',0x584b46)
        if S.low:
            S.slab(x,.09,z+h*.5,w,h,0x333532,'glass')
            for j in span(left,right,len(n)):S.strip(j,.026,z+h*.5,.087,h,c)
            S.block(x,.015,z+plinth*.5,w+.023,.104,max(.071,plinth),'paint',c)
            return
        S.block(x,room*.5+.007,z+h-.009,w,room-.014,.023,'piece',0x8e8070)
        if posts:
            for j,s in [(left,-1),(right,1)]:
                q=j+s*.045
                S.block(q,-.031,z+h*.5,.20,.223,h+.069,'paint',c,ch=.017)
                S.panel(q,-.146,z+h*.55,.151,h*.711,c)
                for k,v,b in [(.10,.24,.209),(.252,.25,.067),(h-.084,.247,.137),(h+.006,.31,.05)]:
                    S.block(q,-.066,z+k,v,.245,b,'paint',mod(c,.94 if k<.2 else 1.15),ch=.013)
        t=left
        for i,width in enumerate(n):
            centre=t+width*.5
            entry=i in door
            # Door panel set back behind adjacent display faces.
            depth=recess+(.328 if entry else 0)
            threshold=.13 if entry else plinth
            j=c if base==None or entry else base
            if threshold>.025:
                S.panel(centre,depth-.037,z+threshold*.5,width-.014,threshold,j)
            S.slab(centre,depth,z+.5*(h+threshold),width,h-threshold,CIEL,'vitrine')
            if i==0:S.block(t,depth-.023,z+h*.5,rail,.102,h,'paint',c)
            S.block(t+width,depth-.023,z+h*.5,rail,.102,h,'paint',c)
            S.block(centre,depth-.027,z+h-.038,width,.082,.073,'paint',c)
            S.block(centre,depth-.023,z+threshold,width,.085,.057,'paint',c)
            if entry:
                for s in (-1,1):
                    edge=centre+s*width*.5
                    S.block(edge,recess+.139,z+h*.5,.043,.363,h,'paint',mod(c,.83))
                    S.block(edge,recess-.018,z+h*.5,rail+.018,.136,h,'paint',c,ch=.011)
                    S.block(edge-s*.061,depth-.064,z+h*.475,.051,.056,h*.93,'paint',c)
                S.block(centre,depth-.01,z+h-.347,width,.108,.071,'paint',c)
                S.block(centre+width*.319,depth-.097,z+1.12,.032,.029,.39,'bronze',LAITON)
                for v in (.948,1.29):S.block(centre+width*.319,depth-.058,z+v,.041,.117,.032,'bronze',LAITON)
                S.slab(centre,room-.012,z+1.091,width*.82,2.14,0x2d2823)
            else:
                if light:S.block(centre,depth-.034,z+h-.411,width,.092,.046,'paint',c)
                S.block(centre,room-.094,z+h-.401,width*.96,.17,.045,'matte',0x745a41)
                S.block(centre,.78,z+h-.118,.153,.153,.074,'lampes',0xffd898,ch=.018)
                self.stock(centre,z,width,room,h,stock,threshold)
            t+=width
        if stock=='cafe':
            S.block(x,room-.279,z+.525,w-.21,.423,1.05,'piece',0x473634)
            S.block(x,room-.331,z+1.072,w-.157,.512,.061,'matte',0x302724)
    def stock(self,x,z,w,d,h,kind,sill):
        S=self.S
        with S.local(x,0,z):
            if kind in ('cafe','vins','beaute','local','fromagerie','boucher','boulanger','pause'):
                small=kind in ('local','beaute')
                food=kind in ('fromagerie','boucher','boulanger','pause')
                if food:
                    S.block(0,.82,.526,w-.042,.699,.93,'piece',0x85694d,ch=.022)
                    S.block(0,.809,1.015,w-.023,.761,.077,'iron',0xb7b0a5)
                    S.block(0,1.165,1.249,w-.027,.039,.461,'matte',0x654732)
                    for k in range(2):
                        v=.969+.035*k
                        S.block(0,.655+.28*k,v,w-.044,.271,.068,'piece',0x604e3c)
                        for i in range(max(1,round(w/.26))):
                            u=-w*.5+(i+.5)*w/round(w/.26)
                            if kind=='fromagerie':
                                S.lathe(u,.649+.28*k,[(1.052+.05*k,.102),(1.132+.05*k,.106)],'piece',
                                    R.choice([0xd4ad60,0xe3ce98,0xb38a5b]),n=8)
                            else:
                                S.block(u,.655+.28*k,1.073+.057*k,.195,.213,.088,'piece',
                                    R.choice([0xb0664a,0xd18e62,0x975338,0xcca669]),ch=.032)
                for i in range(2 if food else 3):
                    a=d-.27 if kind!='vins' else .74
                    H=(1.34 if food else 1.083 if kind=='cafe' else .45)+i*(.385 if food or kind=='cafe' else .55)
                    S.block(0,a,H,w-.067,.354,.047,'piece',0x9a8061)
                    if kind=='cafe' or kind=='vins':
                        count=max(1,int(w/.161))
                        for j in range(count):
                            if R.random()>.87:continue
                            u=(j+.5)*w/count-w*.5
                            c=R.choice([0x293628,0x454b29,0x604333,0x344237,0x5d4031])
                            S.lathe(u,a-.013,[(H+.024,.043),(H+.208,.046),(H+.244,.019),(H+.30,.019)],'glass',c,n=6)
                            S.slab(u,a-.062,H+.124,.077,.101,R.choice([0xc3b79a,0x847465,0xe7d1aa]),'piece')
                            S.slab(u,a-.035,H+.28,.033,.055,0x812d27,'paint')
                    else:
                        count=max(1,int(w/.163))
                        for j in range(count):
                            u=(j+.5)*w/count-w*.5;v=R.uniform(.092,.216)
                            S.block(u,a,H+v*.5+.021,min(.134,w*.82/count),.115,v,'piece',
                                R.choice([0xb89c68,0x8d685d,0x9d8b7b,0xaaa79c,0x636657,0xb9a892]))
                if small:
                    S.block(0,.695,.32,w-.18,.491,.64,'piece',0xd1bb9d)
                    S.block(0,.72,.68,w-.134,.52,.057,'matte',0x8b7c63)
            elif kind in ('robes','divine','coiffure'):
                # Display bust, timber plinth, heel plates, pleated skirt and rack.
                S.block(0,.75,.19,w-.096,.57,.32,'piece',0x917456,ch=.026)
                for i in range(max(1,int(w/.76))):
                    u=(i+.5)*w/max(1,int(w/.76))-w*.5
                    S.block(u,.688,.408,.344,.267,.038,'iron',0x73706a)
                    S.block(u,.699,.546,.034,.029,.255,'iron',0x989289)
                    c=R.choice([0xb38868,0xbac0aa,0xdacc9f,0x983e35,0x605954,0x9aafbf,0xc0ad9d])
                    S.lathe(u,.70,[(.669,.252),(.841,.238),(1.219,.151),(1.339,.119),(1.523,.17),(1.599,.179),(1.646,.054)],'tissu',c,n=10,aspect=.681)
                    S.lathe(u,.70,[(1.642,.048),(1.725,.044),(1.735,.081),(1.844,.087),(1.91,.039)],'matte',0xd4c19e,n=8)
                    S.block(u,1.42,1.613,.282,.116,.116,'lampes',0xd69e68)
            elif kind=='galerie':
                S.block(0,.598,.504,w*.816,.401,.924,'piece',0x8c806c,ch=.016)
                for i in span(-w*.26,w*.27,2):
                    H=R.uniform(.26,.41)
                    S.lathe(i,.63,[(.962,.09),(1.04,.119),(.96+H*.66,.077),(.96+H,.056)],'glass',
                        R.choice([0x7bb5bb,0x8b603e,0x818171]),n=9)
                S.block(0,d-.081,1.661,w*.674,.05,.80,'paint',0xb59860)
                S.slab(0,d-.113,1.659,w*.62,.73,0x8e9984,'piece')
            else:
                S.block(0,.92,.452,w-.121,.652,.799,'piece',0x777066)
                S.block(0,.939,.881,w-.086,.751,.072,'piece',0xc2b39c)
                S.block(-.018,1.091,1.175,.439,.052,.25,'matte',0x333638)


    def lucarne(self,x,y,z,w=1.44,h=1.72,frame=0x9b8a78,style='renaissance',shutter=False):
        S=self.S
        with S.local(x,y,z):
            c=.967;stem=w*.65
            S.block(0,.881,h*.50,w,1.96,h,'stone',.972,ch=.012)
            # Slate cheeks and recessed, leaded dormer, set above the cornice.
            for s in [-1,1]:
                S.block(s*w*.50,.927,h*.5,.019,1.795,h-.037,'slate',.92)
            S.block(0,-.071,.029,w*1.12,.32,.113,'mineral',.901,ch=.015)
            S.block(0,-.098,.124,w*1.052,.273,.096,'mineral',.932,ch=.009)
            self.glazing(0,-.105,h*.505,stem,h*.785,0x263344,'glass',.69,dormer=True)
            for s in [-1,1]:
                u=s*stem*.5
                S.block(u,-.142,h*.51,w*.059,.082,h*.792,'paint',frame)
                v=s*w*.42
                S.block(v,-.161,h*.51,w*.151,.175,h*.814,'mineral',.976,ch=.016)
                if style=='renaissance' and not S.low:
                    for j in (-1,0,1):
                        S.slab(v+j*w*.039,-.251,h*.51,.012,h*.701,0x998e7c)
                    for step in [.111,h-.15]:
                        S.block(v,-.196,step,w*.206,.175,.125,'mineral',.97,ch=.014)
            for i,t in enumerate(span(.133,h-.123,4 if shutter else 3)):
                S.block(0,-.129,t,stem,.081,.038 if i in (1,2) else .055,'paint',frame)
            S.block(0,-.138,h*.5,.063,.071,h*.82,'paint',frame)
            if shutter:
                for s in (-.25,.25):S.block(s*stem,-.138,h*.5,.028,.041,h*.81,'paint',frame)
            S.block(0,-.069,h-.006,w*1.12,.494,.141,'stone',.928,ch=.008)
            if style=='shed':
                S.block(0,.831,h+.123,w*1.31,2.528,.121,'slate',.966,skew=.061)
                for dx in span(-w*.536,w*.536,8):
                    S.beam((dx,-.407,h+.081),(dx,.597,h+.127),.043,'oak',.731)
                return
            rise=w*(.376 if style=='renaissance' else .282)
            S.prism([(-.561*w,h+.051),(.561*w,h+.051),(0,h+rise+.061)],-.218,1.796,'mineral',1.,1)
            for s in [-1,1]:
                u=s*w*.611
                v=rise+.123
                S.prism([(u,h+.063),(0,h+v),(0,h+v+.048),(u,h+.111)],-.312,2.129,'slate',.841,1)
                S.beam((u,-.213,h+.022),(0,-.213,h+v-.019),.131,'mineral',.92,depth=.104)
                if style=='renaissance':
                    S.lathe(s*w*.513,-.098,[(h+.036,.066),(h+.221,.065),(h+.376,.012)],'mineral',.934,8)
            S.block(0,-.221,h+.083,w*1.13,.207,.097,'mineral',.937,ch=.007)
    def brisis(self,left,right,z0,z1,front=-.315,inset=-.023,mat='slate'):
        S=self.S
        # A steep, slate-clad apron over the LiDAR envelope. Its triangular
        # end returns fill the narrow space up to the party wall.
        if right-left<.01:return
        S.prism([(front,z0),(inset,z1),(inset+.303,z1-.052),(inset+.297,z0)],left,right,mat,.938,0)
        S.block((left+right)*.5,front,z0,right-left,.135,.093,'iron',0x696b6b,ch=.011)
        S.block((left+right)*.5,front+.037,z0-.091,right-left,.151,.093,'mineral',.781)
    def oeil(self,x,y,z,r):
        S=self.S
        S.beam((x,y+.081,z),(x,y-.059,z),r*2.15,'iron',0x686865,sides=22)
        S.beam((x,y-.057,z),(x,y-.077,z),r*1.72,'glass',0x233145,sides=22)
        for t in (0,1):
            S.block(x,y-.092,z,r*1.851 if t else .042,.032,.034 if t else r*1.851,'iron',ZINC)
        if not S.low:
            S.curve([(x+cos(t)*r*1.26,z+sin(t)*r*1.26)for t in span(-.18,pi+.18,14)],y-.117,.057,ZINC)
            S.lathe(x,y,[(z+r*1.056,.059),(z+r*1.433,.072),(z+r*1.71,.016)],'iron',ZINC,n=7)
        S.block(x,y,z-r*1.101,r*3.1,.38,.064,'iron',0x736e67)
