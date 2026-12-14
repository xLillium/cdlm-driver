"""Les cinq immeubles entre l’avenue des Mistrais et le chemin des Fougerais.

Local horizontal axes are the ridge and its left normal. The IGN planes,
wall returns, BAN positions and ground strips are fitted independently.
Shared joinery is instanced procedurally. The entrances and both long faces
are laid out per building. All dimensions in metres.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from pavillon import *
from avenue import Avenue
import residence_abords

# BD TOPO id: X, Z, plinth datum, bearing, ends, wall planes, ridge, pitch,
# peak, first floor above datum, levels, sign of entrance side and numbers.
LOTS={
328645:(69.8,-670.655,85.3,-76.56072,-18.958,18.835,-5.028,5.414,.2,.698,14.45,2.139,3,1,[4,2]),
328646:(18.7314,-677.7814,82.1,51.781,-29.458,28.655,-5.574,4.872,-.42,.693,15.53,3.187,3,-1,[32,34,36]),
328689:(-33.2539,-638.4081,79.7,51.7973,-19.369,18.459,-5.89,4.368,-.76,.70,14.261,1.899,3,-1,[16,14]),
328704:(-6.0498,-610.4824,81.4,21.4687,-15.705,17.046,-6.14,4.338,-.919,.605,18.901,4.41,4,-1,[12,10]),
328766:(41.6201,-625.9153,85.,51.1718,-16.359,16.407,-5.873,4.722,-.631,.598,16.817,2.286,4,1,[6,8])
}
# Stacks on the low bars. Clusters above the roof planes do not repeat at
# uniform intervals. Top elevations exclude the terracotta terminal caps.
CHIMNEYS={
 328645:[(-14.211,2.41,.63,14.61),(-5.79,2.427,.61,14.638),(5.424,2.269,.71,14.619),(14.107,2.422,.614,14.568)],
 328646:[(-26.063,.537,.73,15.917),(-24.731,-2.889,1.82,16.018),(-16.308,-2.883,1.812,16.007),
         (-4.741,-2.673,1.88,15.941),(3.915,-2.883,1.81,15.925),(15.477,-2.91,1.771,15.988),
         (23.938,-2.903,1.813,15.972),(25.167,.563,.849,15.912)],
 328689:[(-14.628,-3.152,1.404,14.706),(-6.172,-3.132,1.543,14.693),
         (5.323,-3.208,1.739,14.688),(13.773,-3.148,1.46,14.699)]
}
ENCRE=0x323d40
CENDRE=0xbcb9ac
BRUN=0x904539
OCRE=0xe0b065
ROUGE=0xc45946
WHITE=0xfbfaf5
PVC=0xe0e1da

class Residence(Avenue):
    def shell(self,l,r,y,z,t,bays=(),c=1.,d=.355):
        # Bands sealed behind the openings. The sill, jambs and soffit use
        # different grades to keep the depth of the recess legible.
        p=l
        for x,v,w,h in sorted(bays):
            a=x-w/2;b=x+w/2
            assert a>=p-.002 and b<r+.002 and v>=z-.001 and v+h<=t+.001,(p,l,r,x,v,w,h,z,t)
            self.stripwall(p,a,y,z,t,'crepi',c,d)
            self.stripwall(a,b,y,z,v,'crepi',c,d)
            self.stripwall(a,b,y,v+h,t,'crepi',c,d)
            p=b
            if self.low:continue
            u=y+.333
            for side,q in [(-1,a+.003),(1,b-.003)]:
                ring=[(q,y,v),(q,u,v),(q,u,v+h),(q,y,v+h)]
                self.panel3(ring if side<0 else ring[::-1],'crepi',mod(c,.692))
            self.quad((a,y,v+h-.004),(a,u,v+h-.004),(b,u,v+h-.004),(b,y,v+h-.004),'crepi',mod(c,.527))
        self.stripwall(p,r,y,z,t,'crepi',c,d)
    def baie(self,bay,y,etat=None,frame=PVC,guard=0,style=0,light=False):
        x,z,w,h=bay
        rnd=self.rng
        f=etat if etat is not None else rnd.choice([0.,0.,0.,.042,.066,.138,.793,.985,.995])
        glass=rnd.choice([0x504f4c,0x484b4b,0x536069,0x716860,0x5d6869])
        if self.low:
            self.slab(x,y+.092,z+h/2,w,h,frame,'paint')
            self.slab(x,y+.088,z+h/2,w-.087,h-.144,0xd9d8d1 if f>.76 else glass,'glass')
            return
        self.block(x,y+.137,z-.021,w+.055,.374,.051,'beton',.97)
        self.block(x,y-.049,z-.023,w+.089,.038,.057,'iron',0xb7b5ab)
        self.slab(x,y+.303,z+h/2,w+.024,h+.034,frame,'paint')
        n=1 if w<.932 or h<.995 else 2 if w<1.993 else 3
        d=(w-.091)/n
        t=z+h-.079
        for i in range(n):
            u=x-w/2+.045+d*(i+.5)
            if f<.97:
                a=u-d*.5+.036;b=u+d*.5-.036
                gl=rnd.choice([0x99978f,0x8e8279,0xc0b398,0x837467,0x767a7b])
                c=mod(glass,rnd.uniform(.638,1.086));q=mix(c,0x7d919e,.38)
                self.slab(u,y+.291,z+h*.5,d-.048,h-.122,ENCRE)
                self.quad((a,y+.282,z+.078),(b,y+.282,z+.078),(b,y+.282,t),(a,y+.282,t),
                          'glass',[mod(c,.623),mod(c,.651),q,mod(q,.967)])
                if i:self.block(u-d*.5,y+.264,z+h/2,.049,.097,h,'paint',frame)
                if h>.97:
                    sign=1 if i%2 else -1
                    width=rnd.uniform(.104,.234) if rnd.random()<.571 else .032
                    for j in range(3):
                        p=u+sign*((b-a)*.5-width*(j+.5)/3)
                        self.slab(p,y+.274,z+h*.5,width*.336,h-.164,mix(c,gl,(.38,.68,.44)[j]),'glass')
                    if n==2 and i==0:
                        self.slab(b-.05,y+.267,z+h*.471,.017,.127,0x999a93)
            if light:self.slab(u,y+.24,z+h*.61,d-.059,.044,frame)
        if f>.021:
            fh=max(.038,h*f-.021)
            self.slab(x,y+.194,z+h-fh*.5,w-.02,fh,mod(0xdcdad4,rnd.uniform(.788,1.04)),'paint')
            if f>.34:
                for p in span(x-w/2+.051,x+w/2-.051,max(3,round(w/.072))):
                    self.slab(p,y+.189,z+h-fh/2,.0038,fh,0xbcbdb8)
            self.block(x,y+.184,z+h-fh+.015,w-.023,.042,.049,'iron',0xb5b6b3)
        self.block(x,y+.166,z+h-.034,w+.012,.145,.072,'paint',0xaaa99e)
        if guard:self.garde(x,y+.057,z+.029,w-.035,guard,style)
    def garde(self,x,y,z,w,h,style=0):
        """Straight balusters with twin rails, or the older lozenge panels."""
        c=ENCRE if not style else 0x9b998e
        self.block(x,y,z+h-.039,w,.061,.071,'iron',c,ch=.007)
        if self.low:return
        for s in (-1,1):
            self.block(x+s*(w/2-.009),y,z+h*.498,.032,.048,h*.963,'iron',c)
        if h<.47:return
        for v in ([.057,h-.21,h-.392] if not style else [.044]):
            self.block(x,y,z+v,w,.039,.033,'iron',c)
        if not style:
            n=max(4,round(w/.114))
            for u in span(x-w*.5,x+w*.5,n)[1:-1]:
                self.slab(u,y-.016,z+(h-.317)/2,.019,h-.415,c,'iron')
            return
        n=round(w/.17)
        for i in range(n):
            u=x-w*.5+(i+.5)*w/n
            for s in (-1,1):
                self.curve([(u+s*((j%2)-.5)*w/n,z+.056+(h-.131)*j/4) for j in range(5)],y-.018,.019,c)
    def entree(self,no,x,base,top,haut):
        street=self.terrain(x,-.624)
        z=street+.135
        w=1.547 if not haut else 1.613
        stone=OCRE if haut else 0xe6d7bf
        jamb=BRUN if haut else 0x606966
        # Gaps either side of the varying door level are filled by the two
        # plinth sections. Avoid burying the striking plates on the slope.
        self.block(x,.117,z-.103,w+.49,.913,.203,'beton',.924)
        self.floor(rectangle(x-w*.571,x+w*.571,-.338,.297),z,name='Seuil')
        # The whole approach uses the shared street TIN. The small square
        # ceramic insert against the concrete steps follows the same slope.
        if not haut:
            edge=1.654 if no in (32,34,36) else 1.858
            self.surface((x-.952,-edge),(x+.952,-edge),(x+.952,-.326),(x-.952,-.326),
                         'beton',.736,.025,dist=.245,seed=no)
            if not self.low:
                for i in range(-6,7):
                    y=x+i*.152
                    self.walk((y,-edge),(y,-.32),.008,'beton',.294,rise=.032)
                for j in range(1,10):
                    v=-.315-j*.153
                    if v>-edge:self.walk((x-.951,v),(x+.951,v),.009,'beton',.289,rise=.032)
                for u in (-.48,.46):
                    self.block(x+u,-.347,z-.092,.52,.025,.089,'iron',0x909284,.005)
                    for i in range(12):
                        self.slab(x+u-.218+i*.04,-.362,z-.093,.014,.066,0x444949)
        l=x-1.397;r=x+1.397
        self.shell(l,r,-.106 if haut else .034,min(street-.82,base-.541),top,[(x,z,w,2.673)],stone,.467)
        self.obstacle(l,r,.291,.492,street-.617,top,'Hall')
        self.slab(x,.254,z+1.344,w,2.694,0x273234,'glass',.527)
        self.block(x,.212,z+.316,w,.083,.614,'paint',jamb)
        if self.low:return
        self.frame(x,.186,z,w,2.647,.083,.127,jamb)
        for v in (.579,1.24,2.073):
            self.block(x,.147,z+v,w,.111,.077,'paint',jamb)
        self.block(x-.372,.114,z+1.036,.135,.125,2.041,'paint',jamb)
        self.block(x-.192,.055,z+1.026,.03,.067,.624,'iron',0xb5afa3)
        self.block(x-.386,.027,z+1.251,.112,.057,.287,'iron',0xa8a796)
        for i in range(6):self.slab(x-.389,-.004,z+1.167+i*.029,.059,.009,0x373a35)
        self.block(x+.979,-.127,z+1.704,.154,.059,.094,'paint',0x183055)
        self.lettering(str(no),x+.979,-.161,z+1.705,.101,.062,WHITE)
        self.block(x,-.023,z+2.921,.268,.203,.217,'paint',0xd8d4c3,.049,1)
        self.slab(x,-.149,z+2.926,.205,.168,0xffffed)
        for i in range(9):self.slab(x-.832+.181*i,-.342,z-.065,.039,.013,0x464949)
        if haut:
            self.block(x,-.518,z+3.077,2.132,1.044,.129,'crepi',0xd6ac6a,.039)
        else:
            pp=[(x-1.32,-.07),(x-1.32,-1.099)]
            pp.extend((x+1.32*t,-1.21-.224*(1-t*t)) for t in span(-1,1,16))
            pp.extend([(x+1.32,-1.099),(x+1.32,-.07)])
            self.prism(pp,z+3.091,z+3.18,'beton',.839)
            self.block(x,-.006,z+3.132,2.608,.388,.162,'crepi',0xd6c8b3)


    def balcon(self,x,w,level,colour,style,last):
        # Paired orange loggias have a party screen. The ochre balconies
        # are single, recessed at the corners, with a folded diamond railing.
        d=1.109 if style else 1.047
        a=x-w*.5;b=x+w*.5
        e=level+2.791
        self.block(x,.363,level-.057,w+.12,1.566,.138,'beton',.937)
        self.block(x,.496,level-.161,w+.045,1.298,.073,'crepi',.967)
        if last:self.block(x,.463,e-.032,w+.027,1.324,.093,'crepi',.979)
        for u in (a+.051,b-.051):
            self.block(u,.486,level+1.348,.114,1.286,2.77,'crepi',.957)
        self.garde(x,-.277,level+.031,w-.102,1.044,style)
        # Recesses are real openings down to the sliding tracks.
        bays=[]
        n=1 if w<4.27 else 2
        for i in range(n):
            u=x+w*((i+.5)/n-.5)
            bays.append((u,level+.064,1.31,2.283))
        self.shell(a,b,d,level-.105,e,bays,colour)
        for q in bays:self.baie(q,d)
        if n>1:
            self.block(x,.374,level+.889,.094,1.279,1.789,'paint',0xb7b9b1)
            self.block(x,-.26,level+.879,.071,.091,1.766,'iron',0x44484a)
        if self.low:return
        for i in range(n):
            u=x+w*((i+.5)/n-.5)
            if self.rng.random()<.297:
                self.block(u+.651,.518,level+.381,.621,.672,.769,'paint',0x8e9993,ch=.064)
                self.block(u+.651,.513,level+.753,.651,.68,.068,'paint',0xb3b4a5)
            if self.rng.random()<.271:
                self.block(u-.581,-.144,level+.913,.893,.262,.194,'matte',0x9a6549,ch=.043)
                for k in range(7):
                    self.foliage(u-.983+.142*k,-.199,level+1.011,.318,.304,0.,.09,0xb3d18c)
                for k in range(4):
                    self.disc_bloom(u-.88+k*.206,-.241,level+1.147)
    def disc_bloom(self,x,y,z):
        self.lathe(x,y,[(z-.043,.022),(z,.051),(z+.03,.031)],'matte',self.rng.choice([0xb14843,0xef924b,0xce626e]),6)
    def facade(self,L,d0,base,levels,nums,entrance,loggias):
        """Long face, outward normal -Y. Positive Z follows the height datum."""
        haut=levels==4
        top=d0
        count=len(nums);w=2*L/count
        centres=[-L+w*(i+.5) for i in range(count)]
        # Blank the foot of the wall behind the railings and the passage to
        # cellar gratings. Keep a separate body for each side of an entrance.
        bays=[];reserved=[];bal=[];doors=[]
        if entrance:
            for x,no in zip(centres,nums):
                t=min(base+3.163,self.terrain(x,-.624)+3.692) if haut else top
                doors.append((x,no,t))
                reserved.append((x-1.397,x+1.397,t))
        if loggias:
            for i in range(count+1):
                if haut and i not in (0,count):continue
                inside=i not in (0,count)
                b=7.231 if inside else (2.753 if haut else 3.557)
                mid=-L+i*w
                if i==0:mid=-L+b*.5+.384
                if i==count:mid=L-b*.5-.384
                bal.append((mid,b))
                reserved.append((mid-b*.5,mid+b*.5,base+levels*2.791))
        def add(x,z,w,h,guard=0,style=0,blind=None):
            bays.append(((x,z,w,h),guard,style,blind))
        for j in range(levels):
            z=base+2.791*j
            if not haut:
                for i,x in enumerate(centres):
                    if entrance:
                        # Two short paired windows flank each hallway. Only
                        # the inner room has the tall guarding on this level.
                        for s in (-1,1):
                            add(x+s*3.154,z+1.074,1.336,1.218)
                            if j:add(x+s*4.947,z+1.074,1.326,1.218)
                            if 0<=i+s<count:add(x+s*7.336,z+.089,1.326,2.204,1.015)
                    else:
                        for s in (-1,1):add(x+s*3.133,z+.128,1.316,2.145,1.013)
                        for dz in (.324,1.708):add(x,z+dz,1.214,.734,blind=0.)
                if entrance:
                    for i in range(1,count):add(-L+i*w,z+.812,1.327,1.477,.338)
            elif loggias:
                for i,x in enumerate(centres):
                    if j or not entrance:add(x,z+.635,1.29,.841,blind=0.)
                    for s in (-1,1):
                        nearCorner=i==0 and s<0 or i==count-1 and s>0
                        add(x+s*(3.174 if nearCorner else 3.555),z+.11,1.228,2.214,1.035,1)
                        if not nearCorner:add(x+s*6.163,z+.112,1.231,2.211,1.014,1)
            else:
                for i,x in enumerate(centres):
                    if not entrance and not j:add(x,z+1.084,1.227,1.199)
                    for s in (-1,1):
                        nearCorner=i==0 and s<0 or i==count-1 and s>0
                        u=4.028 if nearCorner else 4.251
                        add(x+s*(u-.831),z+1.057,1.381,1.193)
                        add(x+s*(u+.831),z+1.057,1.366,1.193)
                add(0,z+1.051,1.183,1.193)
        # Column slices stop at every masonry reveal. No caps over balcony
        # doors or solid faces across the stair recess.
        grid=sorted(set([-L,L]+[r for a,b,_ in reserved for r in (a,b)]+
                        [q[0]+s*q[2]*.5 for q,*_ in bays for s in (-1,1)]))
        assert grid[0]==-L and grid[-1]==L
        low=-2.75
        for a,b in zip(grid,grid[1:]):
            if b-a<.0001:continue
            u=(a+b)*.5
            gaps=[(q[1],q[1]+q[3]) for q,*_ in bays if q[0]-q[2]*.5<u<q[0]+q[2]*.5]
            porch=any(abs(u-x)<1.397 for x,_,_ in doors)
            if not porch:
                self.stripwall(a,b,.126,low,base-.12,'crepi',0xd1a968 if haut else 0xcac1ae,.477)
                self.stripwall(a,b,.073,base-.129,base-.079,'beton',.569,.371)
            for l,r,t in reserved:
                if l<u<r:gaps.append((base-.112,min(t-.003,top)))
            p=base-.107
            for z,t in sorted(gaps):
                assert p<z+.025,('intersecting openings',p,z,a,b,nums,entrance)
                self.stripwall(a,b,0.,p,z,'crepi',.976,.385)
                p=t
            self.stripwall(a,b,0.,p,top,'crepi',.976,.385)
        for q,g,t,f in bays:
            self.baie(q,0.,etat=f,guard=g,style=t)
        for x,no,t in doors:self.entree(no,x,base,t,haut)
        for x,b in bal:
            for k in range(levels):self.balcon(x,b,base+k*2.791,OCRE if haut else ROUGE,int(haut),k==levels-1)
        if self.low:return
        if not haut:
            pipes=[-L+2.863,L-2.861] if entrance else [-L+4.032,L-4.032]
            pipes.extend(-L+i*w+(-1.126 if entrance else 4.087) for i in range(1,count))
        else:
            pipes=[-L+3.539,L-3.54,.859] if loggias else [-L+2.073,L-2.074,1.092]
        for x in pipes:self.pipe(x,0.,self.terrain(x,-.18)-.113,d0-.057,.244)
        for x in centres:
            for t in (2.392,5.276,6.672,-3.231,-5.192):
                u=x+t
                if abs(u)>L-.38:continue
                self.slab(u,.11,base-.388,.461,.177,0x423e38)
                for k in range(3):self.slab(u,.102,base-.448+.06*k,.463,.011,0x887765)
            if entrance:
                for dx in (-5.172,5.29):
                    u=x+dx
                    self.beam((u,-.011,base+2.207),(u,-.144,base+2.237),.115,'paint',CENDRE,sides=8)
    def bout(self,W,base,levels,top,si):
        self.stripwall(-W,W,.087,-2.681,base-.106,'crepi',0xc69e5b if levels==4 else 0xc4bcad,.374)
        t=[]
        for i in range(levels):
            z=base+2.791*i
            t.append((si*1.651,z+1.067,1.339,1.183))
            if levels==3 and i==0:t.append((-1.913*si,z+1.041,.911,1.18))
        self.envelope(-W,W,0.,base-.112,top,t,'crepi',.985,.36)
        for i,k in enumerate(t):
            self.baie(k,0.,guard=.226 if levels==4 else 0)
            if not self.low and (i+int(si>0))%4==0:
                x,z,w,h=k
                self.block(x,-.134,z+.092,.842,.244,.157,'matte',0x7a5443,ch=.034)
                for j in range(6):self.foliage(x-.369+.15*j,-.13,z+.16,.334,.328,.04,.05,.97)
        if not self.low:
            self.block(-1.544,.047,base-.763,.943,.088,1.233,'paint',0x9b9c8c)
            self.block(-1.544,.012,base-.197,1.016,.138,.093,'beton',.893)


    def couverture(self,n,L,W,h,pitch,shift,dx,dy):
        """Four faces tied to a single ridge. Use downslope UVs on each hip."""
        l=L+.312;w=W+.376
        d=l-w
        front=h-pitch*(w+shift);back=h-pitch*(w-shift)
        rim=[(-l,-w,front),(l,-w,front),(l,w,back),(-l,w,back)]
        ridge=[(-d,shift,h),(d,shift,h)]
        for i,j in enumerate((0,1,1,0)):
            a=rim[i];b=rim[(i+1)%4]
            pts=[a,b,ridge[1-j],ridge[j]] if i in (0,2) else [a,b,ridge[j]]
            if i==2:pts=[a,b,ridge[0],ridge[1]]
            uv=[((x if i%2==0 else y)/3.08,(z-h)*math.hypot(1,1/pitch)/3.08) for x,y,z in pts]
            self.panel3(pts,'fibre',0xfff7ea if n==328645 else 0xd7dce3,uv)
            self.beam(a,ridge[j],.158,'iron',0x5a5a58,depth=.114,sides=7)
            self.beam(a,b,.094,'iron',0x686966,depth=.128)
        self.block(0,0,(front+back)*.5-.123,l*2,w*2,.157,'crepi',0xd8d7ce,skew=(back-front)/(2*w))
        self.beam(*ridge,.152,'iron',0x555552,sides=7)
        if self.low:return
        for sign,z in [(-1,front),(1,back)]:
            with self.local(0,w*sign,ang=pi if sign>0 else 0):
                self.block(0,0,z-.071,l*2,.138,.107,'iron',0x767871)
                self.block(0,-.071,z-.019,l*2,.024,.024,'iron',0xb9b7ac)
                for x in span(-l+.211,l-.211,round(l*2/.675)):
                    self.block(x,.013,z-.101,.029,.175,.094,'iron',0x9c9b96)
        for i,(x,y,depth,z) in enumerate(CHIMNEYS.get(n,[])):
            u=x-dx;v=y-dy
            bottom=h-(abs(v-shift)+depth*.54+.187)*pitch
            self.block(u,v,(z+bottom)*.5,.504,depth,z-bottom,'crepi',.931)
            self.block(u,v,z-.074,.568,depth+.092,.142,'beton',.831,ch=.018)
            count=2 if depth<1. else 5
            for j in range(count):
                p=v+depth*((j+.5)/count-.5)
                self.lathe(u,p,[(z,.094),(z+.091,.092),(z+.12,.102),(z+.173,.101)],'matte',0x935438,8)
                self.lathe(u,p,[(z+.172,.078),(z+.18,.073)],'matte',0x212120,8)
        if n==328645:self.aerial(5.43-dx,2.117-dy,14.119,2.953)
        elif n in (328646,328689):self.aerial(3.149,.161,h-.149,1.792)
        else:
            u=4.972-dx if n==328704 else -4.121-dx
            self.aerial(u,shift,h-.142,1.78)
            self.beam((u-.086,shift,h+.341),(u-.563,shift-.51,h+.497),.054,'iron',GRIS,sides=8)
            verts=[(u-.463,shift-.357,h+.555)]
            for t in span(0,tau,22,False):
                verts.append((u-.498+.373*cos(t),shift-.457+.175*sin(t),h+.575+.339*sin(t)))
            self.put(verts,[(0,i+1,(i+1)%22+1) for i in range(22)],'paint',0xb9b9b1,smooth=range(22))
        for sign,z in [(-1,front),(1,back)]:
            for i in range(1,round(l/3.75)):
                u=-l+6.156+(l*2-12.31)*i/round(l/3.75)
                v=sign*(w-.789)
                self.ridgevent(u,v,h-abs(v-shift)*pitch,-pitch*sign)
            if sign>0 and n in (328689,328646):
                for i in range(2 if n==328689 else 3):
                    self.velux((i-.5*(1 if n==328689 else 2))*18.789,v,h-abs(v-shift)*pitch,-pitch,.759,.649)

    def immeuble(self,n):
        x,z,Y,r,l,b,m,p,v,k,peak,base,levels,fs,nums=LOTS[n]
        L=(b-l)/2;W=(p-m)/2
        dx=(l+b)/2;dy=(p+m)/2
        self.rng=random.Random(n)
        top=peak-(W+.166)*k-.052
        rue='Allée Racan' if n==328645 else ('Avenue des Mistrais' if n==328646 else 'Chemin des Fougerais')
        groupe=f'{rue} · {min(nums)}–{max(nums)}'
        with self.house([n],x,z,Y,r),self.local(dx,dy):
            self.section(groupe,'Soubassement et pignons')
            self.zone(rectangle(-L-.913,L+.913,-W-.991,W+.991))
            self.obstacle(-L,L,-W+.047,W-.047,-2.62,top,'Immeuble')
            self.block(0,0,(top-2.67)*.5,2*L-.69,2*W-3.1,top+2.67,'crepi',.813)
            for s in (-1,1):
                with self.local(s*L,0,ang=pi*.5*s):
                    self.bout(W-.018,base,levels,top,s)
            for s in (-1,1):
                entrance=fs==s
                loggias=s!=fs if levels==3 else s<0
                tag='Halls, portes et baies' if entrance else 'Façade sur jardin'
                self.section(groupe,tag+(' · loggias' if loggias else ''))
                with self.local(0,s*W,ang=pi if s>0 else 0):
                    self.facade(L,top,base,levels,nums,entrance,loggias)
            self.section(groupe,'Croupes, égout et souches')
            self.couverture(n,L,W,peak,k,v-dy,dx,dy)

def build(low):
    S=Residence('residence',[21.,85.,-649.],210,low)
    for n in LOTS:S.immeuble(n)
    residence_abords.build(S)
    S.finish('Volumes, sens des pans et groupes de souches ajustés au LiDAR IGN. Cinq immeubles et onze entrées. Teintes, huisseries, stores, mobilier et parties cachées estimés.')

if __name__=='__main__':
    build(False)
    build(True)
