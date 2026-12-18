"""Architectural kit for the houses on the Mistrais plateau.
Axes in each local house are right along the frontage, in towards its
rear garden, up. The diagram of every lot stays in survey metres.
"""
from faubourg import Rue
from landmark_lib import *
import random
from math import atan2, hypot

MATS.update({
 'crepi':('crepi',2.38,0xe2ddd5,.89,.0),
 'beton':('beton',2.70,0xb5afa1,.82,.0),
 'muret':('muret',2.61,0xaaa18d,.88,.0),
 'fibre':('fibre',3.08,0x514f4f,.71,.0),
 'pelouse':('pelouse',4.14,0x747f3c,.92,.0),
})
BLANC=0xf6f5eb
PERLE=0xe6e4de
GRIS=0x9ca5a7
ZINC=0x909597
OMBRE=0x2d3030
FONTE=0x272b2c
PVC=0xe0e2e0
JOINT=0x434240
POT=0x9e5939
LAME=0x77736c

def rectangle(x0,x1,y0,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
def rounded(r):
    return [round(float(z),4) for z in r]
def rgb(value):
    return tuple(np.clip(tint(value),0,1))

class Quartier(Rue):
    return_coat=0.
    grid_path='plateau_sol'
    def __init__(self,name,origin,distance,low):
        super().__init__(name,low)
        self.asset=name
        self.origin=origin
        self.ids=[]
        self.clear=[];self.solids=[];self.floors=[];self.trees=[];self.ceilings=[]
        self.distance=distance
        self.rng=random.Random(13790)
    def survey(self,x,y,z=0.):
        a,b,c=self.world(x,y,z)
        return a+self.origin[0],self.origin[2]-b,c+self.origin[1]
    def ring(self,p):
        return [rounded(self.survey(x,y)[:2]) for x,y in p]
    def zone(self,ring):
        self.clear.append(self.ring(ring))
    def tree(self,x,y,z,h,r,style=0):
        a,b,c=self.survey(x,y,z)
        self.trees.append([*rounded([a,b,c,h,r]),int(style)])
    def solid(self,ring,bottom,top,name='Mur'):
        self.solids.append(dict(name=name,ring=self.ring(ring),base=round(self.survey(0,0,bottom)[2],4),
                                top=round(self.survey(0,0,top)[2],4)))
    def obstacle(self,x0,x1,y0,y1,bottom,top,name='Clôture',*,symbol=None):
        self.solid(rectangle(x0,x1,y0,y1),bottom,top,name)
        if symbol:self.solids[-1]['symbol']=symbol
    def floor(self,ring,height,grade_x=0.,grade_y=0.,name='Allée',*,symbol=None):
        a,b,c=self.survey(0,0,height)
        u=grade_x*self.c-grade_y*self.s
        v=-grade_x*self.s-grade_y*self.c
        w=c-u*a-v*b
        self.floors.append(dict(name=name,ring=self.ring(ring),plane=[round(float(t),8) for t in (u,v,w)]))
        if symbol:self.floors[-1]['symbol']=symbol
    def sign_text(self, text, x, y, z, w, h, ink=0xffffff, mat='lampes', align='CENTER', depth=0.0, shear=0.):
        """Crisp 3D font-outline signage facing local -Y (zero external texture atlas)."""
        if self.low:
            return
        if not hasattr(self, 'glyphs'):
            self.glyphs = {}
        if text not in self.glyphs:
            f = bpy.data.curves.new('SiteGlyph', 'FONT')
            f.body = text
            f.resolution_u = 3
            f.fill_mode = 'FRONT'
            obj = bpy.data.objects.new('SiteGlyphObj', f)
            bpy.context.scene.collection.objects.link(obj)
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
            A = np.array([v.co[:2] for v in mesh.vertices], dtype=np.float64)
            span_xy = np.maximum(np.ptp(A, axis=0), 1e-5)
            A = (A - (A.max(axis=0) + A.min(axis=0)) * 0.5) / span_xy
            F = [tuple(p.vertices) for p in mesh.polygons if len(p.vertices) >= 3]
            self.glyphs[text] = (A, F)
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.meshes.remove(mesh)
            bpy.data.curves.remove(f)
        A, F = self.glyphs[text]
        x += {'LEFT': 0.5, 'RIGHT': -0.5, 'CENTER': 0.0}[align] * w
        verts = [(x + w * u + shear * h * v, y, z + h * v) for u, v in A]
        valid = []
        for poly in F:
            p0, p1, p2 = verts[poly[0]], verts[poly[1]], verts[poly[2]]
            ux, uz = p1[0] - p0[0], p1[2] - p0[2]
            vx, vz = p2[0] - p0[0], p2[2] - p0[2]
            if abs(ux * vz - uz * vx) * 0.5 > 1e-8:
                valid.append(poly)
        if valid:
            self.put(verts, valid, mat, ink)
        if depth > 0.002 and valid:
            back = [(x + w * u + shear * h * v, y + depth, z + h * v) for u, v in A]
            self.put(back, [tuple(reversed(p)) for p in valid], 'paint', 0x1f2328)

    def cover(self,ring,underside):
        # Local XY faces up, game XZ faces down. Network.headroom and the
        # rain catchment both expect a convex, positive-winding XZ quad.
        self.ceilings.append(dict(ring=self.ring(ring)[::-1],
                                  ceiling=round(self.survey(0,0,underside)[2],4)))
    def finish(self,notes):
        val=dict(asset=self.asset,position=self.origin,range=self.distance,buildings=self.ids,clear=self.clear,
                 solids=self.solids,floors=self.floors,trees=self.trees)
        if self.ceilings:val['ceilings']=self.ceilings
        meta={'position':self.origin,'buildings':self.ids,'solids':len(self.solids),'walkPlanes':len(self.floors),
                'modelNotes':notes,'source':'IGN LiDAR HD / BD TOPO, cadastre et BAN. Détails et élévations interprétés à partir des vues de rue.'}
        self.write(meta)
        if not self.low:
            (ROOT/'blender_src'/('quartier_'+self.asset+'.json')).write_text(json.dumps(val,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
    @contextmanager
    def house(self,numbers,x,z,y,degrees):
        self.ids.extend(numbers)
        with self.local(x-self.origin[0],self.origin[2]-z,y-self.origin[1],math.radians(degrees)):
            yield
    @contextmanager
    def edge(self,a,b):
        x,y=a[:2];u,v=b[:2]
        with self.local(x,y,0,atan2(v-y,u-x)):
            yield hypot(u-x,v-y)
    def panel3(self,p,mat,c,uv=None):
        self.put(p,[tuple(range(len(p)))],mat,c,[uv] if uv else None)
    def quad(self,a,b,c,d,mat,col,uv=None):
        self.panel3([a,b,c,d],mat,col,uv)
    def flat(self,x0,x1,y0,y1,z,mat,c=1.):
        self.quad((x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z),mat,c)
    def stripwall(self,x0,x1,y,z0,z1,mat='crepi',c=1.,depth=.22):
        if x1-x0<=.0002 or z1-z0<=.0002:return
        self.block((x0+x1)/2,y+depth/2,(z0+z1)/2,x1-x0,depth,z1-z0,mat,c)
    def envelope(self,x0,x1,y,base,top,bays=(),mat='crepi',c=1.,depth=.235):
        """Cut the actual reveals. Each bay is centre, sill, clear width and height."""
        cuts=sorted({x0,x1}|{x+s*w/2 for x,_,w,_ in bays for s in (-1,1)})
        assert x0-.001<=cuts[0] and cuts[-1]<=x1+.001,(x0,x1,bays)
        for a,b in zip(cuts,cuts[1:]):
            middle=.5*(a+b)
            p=base
            for z,h in sorted((z,h) for x,z,w,h in bays if x-w/2<middle<x+w/2):
                assert z>=p-.01 and z+h<=top+.01,(z,h,p,top,bays)
                self.stripwall(a,b,y,p,z,mat,c,depth)
                p=z+h
            self.stripwall(a,b,y,p,top,mat,c,depth)
        if not self.low:
            for x,z,w,h in bays:
                # Fine plaster returns, contacts and dark frame perimeter.
                # A dressed reveal lies inside the clear opening. A second,
                # shallower layer on the plinth must clear the first one.
                t=min(self.return_coat*(1.53 if mat=='damp' else 1.),w*.08,h*.08)
                l=x-w/2+t;r=x+w/2-t;u=z+h-t
                self.quad((l,y,z),(l,y+.178,z),(l,y+.178,u),(l,y,u),'crepi',mod(c,.68))
                self.quad((r,y+.178,z),(r,y,z),(r,y,u),(r,y+.178,u),'crepi',mod(c,.74))
                self.quad((l,y,u),(r,y,u),(r,y+.18,u),(l,y+.18,u),'crepi',mod(c,.54))
    def frame(self,x,y,z,w,h,t,d,c,mat='paint'):
        for s in (-1,1):
            self.block(x+s*(w-t)/2,y,z+h/2,t,d,h,mat,c)
            self.block(x,y,z+h/2+s*(h-t)/2,w-2*t,d,t,mat,mod(c,1-s*.051))
    def roller(self,x,y,z,w,h,fraction):
        e=z+h
        self.block(x,y+.005,e-.065,w+.075,.164,.174,'paint',0xdddeda,ch=.011)
        if fraction<.04:return
        d=max(.036,(h-.127)*fraction)
        self.block(x,y-.009,e-d/2-.121,w-.018,.046,d,'paint',0xd1d3d1)
        if self.low:return
        for t in np.arange(.164,d+.128,.045):
            self.slab(x,y-.035,e-t,w-.036,.0032,0x9b9e9d,'paint')
        self.strip(x,y-.042,e-.126-d,w-.021,.039,0xb5b6b3)
    def window(self,bay,y,frame=PVC,leaves=2,shutter=0.,blind=None,glass=0x3b454b,curtain=0x9d8f81,sill=True,lights=False):
        x,z,w,h=bay
        if sill:self.block(x,y-.005,z-.036,w+.125,.294,.075,'beton',1.,ch=.012)
        if self.low:
            self.slab(x,y+.09,z+h/2,w,h,frame,'paint')
            self.slab(x,y+.08,z+h/2,w-.118,h-.145,0xd5d6d2 if shutter>.76 else glass,'glass')
            return
        self.frame(x,y+.124,z,w,h,.058,.081,frame)
        self.slab(x,y+.216,z+h*.5,w+.08,h+.07,0x262625)
        d=(w-.096)/leaves
        for i in range(leaves):
            a=x-w/2+.048+d*(i+.5);u=d-.075;v=h-.16
            self.frame(a,y+.109,z+.045,d-.004,h-.086,.034,.057,mod(frame,.83))
            self.frame(a,y+.123,z+.069,d-.035,h-.134,.019,.019,0x212324)
            # Opaque glass gradient, mullions and folds of a drawn curtain.
            c=mod(glass,self.rng.uniform(.85,1.08))
            b=z+.083;t=b+v;g=y+.146
            l=a-u/2;r=a+u/2
            c0=mod(c,.55);c1=mix(c,0x788897,.315)
            if curtain:
                c0=mix(c0,curtain,.195)
                c1=mix(c1,curtain,.39 if i%2 else .21)
            self.quad((l,g,b),(r,g,b),(r,g,t),(l,g,t),'glass',[c0,mod(c0,.91),mod(c1,.95),c1])
            if curtain:
                for s in (-1,1):
                    edge=a+s*(u/2-.028)
                    for j in range(3):
                        self.slab(edge-s*j*.024,g-.002,b+v/2,.02,v-.006,mix(c,curtain,(.18,.36,.25)[j]),'glass')
            if lights:
                self.strip(a,g-.041,b+.71*v,u,.025,frame)
                self.strip(a,g-.041,b+.36*v,u,.025,frame)
            if i==0 and v>.71:
                self.strip(a+d/2-.056,g-.104,z+h*.49,.021,.135,GRIS)
        if blind is not None:
            self.shutters(x,y,z,w,h,blind)
        elif shutter>=0:self.roller(x,y,z,w,h,shutter)
    def shutters(self,x,y,z,w,h,c):
        for sign in (-1,1):
            a=x+sign*(w*.75+.043)
            v=w*.5-.028
            self.block(a,y-.061,z+h/2,v,.042,h-.016,'paint',c,ch=.006)
            if self.low:continue
            for i in range(1,max(2,round(v/.094))):
                b=a+v*(i/max(2,round(v/.094))-.5)
                self.slab(b,y-.084,z+h*.5,.004,h-.026,mod(c,.52))
            for u in (z+.166,z+h-.166):
                self.strip(a-sign*.044,y-.09,u,v-.039,.035,0x44413c,'iron',.016)
                self.block(a-sign*v*.51,y-.068,u,.032,.092,.098,'iron',0x403f3c)
            self.block(a+sign*(v*.32),y-.101,z+.56,.057,.032,.022,'iron',FONTE)
    def garage(self,bay,y,c=0xdfded9):
        x,z,w,h=bay
        self.slab(x,y+.13,z+h/2,w+.038,h+.015,0x383630)
        self.slab(x,y+.116,z+h/2,w-.069,h-.076,c,'paint')
        if self.low:return
        self.frame(x,y+.112,z,w,h,.058,.096,mod(c,.85))
        for t in np.arange(x-w/2+.113,x+w/2-.08,.103):
            self.slab(t,y+.110,z+h*.5,.007,h-.10,mod(c,.62))
        self.block(x,y+.081,z+h*.485,.092,.065,.114,'iron',0x565654,ch=.018)
        self.block(x,y+.039,z+h*.488,.125,.035,.025,'iron',ZINC)
    def door(self,bay,y,c=0x424846,glazed=True):
        x,z,w,h=bay
        self.slab(x,y+.137,z+h/2,w+.058,h+.048,0x1e1f1f,'matte')
        self.slab(x,y+.131,z+h/2,w-.05,h-.073,c,'paint')
        if self.low:return
        self.frame(x,y+.103,z,w,h,.069,.079,c)
        if glazed:
            self.slab(x,y+.103,z+h*.52,w-.234,h-.33,0x6a6b60,'glass')
            for i in range(6):
                a=x+(w-.21)*(.2*i-.5)
                self.strip(a,y+.066,z+h*.513,.027,h-.258,mod(c,.79),'iron',.025)
        else:
            for i in range(5):self.slab(x+(w-.16)*(.16667*(i+1)-.5),y+.128,z+h*.5,.005,h-.135,mod(c,.65))
        self.block(x+.31*w,y+.051,z+1.01,.04,.05,.22,'iron',0x9a9581,ch=.009)
        self.block(x+.31*w-.046,y+.020,z+1.045,.13,.025,.023,'iron',0xb7b198,ch=.008)

    def gutter(self,left,right,y,z,at=0):
        width=right-left;mid=.5*(left+right);g=y-.073
        self.block(mid,y+.01,z-.082,width+.025,.086,.173,'paint',0xb7b4a7)
        if self.low:return
        # Rolled zinc lip, half-round profile and support clips.
        arc=[(g+.081*cos(t),z-.045+.081*sin(t)) for t in span(pi,2*pi,7)]
        edge=arc+[(g+.067*cos(t),z-.045+.066*sin(t)) for t in span(2*pi,pi,7)]
        self.prism(edge,left-.04,right+.04,'iron',0x828585,0)
        self.block(mid,g-.081,z-.042,width+.094,.015,.017,'iron',0xc3c5bf)
        for t in span(left+.073,right-.073,max(1,round(width/.656))):
            self.block(t,g-.012,z-.089,.029,.168,.126,'iron',0xababa5,ch=.009)
        for u in (left,right):self.block(u,g,z-.077,.034,.16,.108,'iron',0xbcbab3,ch=.026,axis=0)
    def pipe(self,x,y,z0,z1,over=.33,c=0xa8a9a4):
        if self.low:return
        g=y-.085
        self.lathe(x,g,[(z0,.061),(z0+.52,.066),(z0+.57,.059),(z1-.38,.052)],'iron',c,10)
        self.beam((x,g,z1-.4),(x,g-over,z1-.115),.109,'iron',c,sides=10)
        self.lathe(x,g-over,[(z1-.153,.054),(z1-.085,.079),(z1-.031,.087)],'iron',c,10)
        for h in np.arange(z0+.48,z1-.32,1.51):
            self.lathe(x,g,[(h-.025,.067),(h+.022,.067)],'iron',0x777a76,10)
            self.block(x,g+.048,h,.137,.107,.033,'iron',0x696963)
    def saddle(self,x0,x1,front,ridge,rear,peak,pitch=.707,c=1.,mat='fibre',
               edge=.196,over=.283,crest=0x5d5a56,openings=(),back=(),end=True,trim=True):
        """Gabled roof with actual openings for front and garden dormers.
        Up-slope UVs are measured along the inclined surface. Overlapping the
        cheeks slightly stops cracks in the valleys without hiding windows.
        """
        sides=[(front,-1,openings),(rear,1,back)]
        L=x0-edge;R=x1+edge
        for y,s,holes in sides:
            Y=y+s*over
            run=abs(Y-ridge)
            z=peak-run*pitch
            def tile(a,b,u,v):
                if b-a<.0001 or v-u<.0001:return
                xy=[(a,u),(b,u),(b,v),(a,v)]
                p=[(x,ridge+s*d,peak-pitch*d) for x,d in xy]
                P=MATS[mat][1]
                tex=[(x/P,-d*hypot(1,pitch)/P) for x,d in xy]
                if s<0:p.reverse();tex.reverse()
                self.panel3(p,mat,c,tex)
            cuts=sorted({L,R}|{x+j*width*.5 for x,_,width,_ in holes for j in [-1,1]})
            for a,b in zip(cuts,cuts[1:]):
                p=0
                for u,v in sorted((i,k) for x,i,w,k in holes if abs((a+b)*.5-x)<w/2):
                    tile(a,b,p,u);p=v
                tile(a,b,p,run)
            self.block((L+R)/2,Y-s*over*.72,z-.145,R-L,over*1.52,.055,'paint',0xc3beb2)
            if s<0:self.gutter(L,R,Y,z)
            else:
                with self.local(0,0,0,pi):self.gutter(-R,-L,-Y,z)
            if trim:
                for x in (L,R):
                    self.beam((x,Y,z-.059),(x,ridge,peak-.052),.131,'paint',0x42413e,depth=.084)
                    if not self.low:
                        self.beam((x,Y,z-.013),(x,ridge,peak-.013),.045,'iron',0x6a6b69,depth=.12)
        if end:
            base=peak-max(abs(rear-ridge),abs(front-ridge))*pitch
            pts=[(front,base-.22),(rear,base-.22),(rear,peak-abs(rear-ridge)*pitch-.026),
                 (ridge,peak-.031),(front,peak-abs(front-ridge)*pitch-.026)]
            for a,b in ((x0,x0+.157),(x1-.157,x1)):self.prism(pts,a,b,'crepi',.969,0)
        if self.low:return
        # Individual ridge sections, including round lapped terracotta tiles.
        n=max(1,int(round((R-L)/.342)))
        if crest in (0x935e42,0x985938,0xa05f43):
            for i in range(n):
                a=lin(L,R,i/n);b=lin(L,R,(i+1)/n)
                self.beam((a,ridge,peak-.029),(b,ridge,peak-.029),.204,'matte',mod(crest,self.rng.uniform(.91,1.1)),sides=8)
                self.beam((a,ridge,peak-.029),(a+.035,ridge,peak-.029),.229,'matte',crest,sides=8)
        else:
            self.beam((L,ridge,peak),(R,ridge,peak),.104,'iron',crest,sides=7)
            for i in range(n):
                a=lin(L,R,i/n)
                self.beam((a,ridge,peak),(a+.024,ridge,peak),.119,'iron',0x77726b,sides=7)
    def flue(self,x,y,z,floor,w=.655,d=.53,c=0xe6ddce,n=2):
        cap=z-.36
        self.block(x,y,(cap+floor)/2,w,d,cap-floor,'crepi',c)
        self.block(x,y,cap-.045,w+.126,d+.12,.105,'beton',.94,ch=.018)
        if self.low:return
        for j in range(n):
            t=x+w*((j+.5)/n-.5)
            self.lathe(t,y,[(cap,.106),(cap+.105,.106),(cap+.149,.086),(z-.075,.087),(z-.059,.104),(z,.102)],'matte',0xab603e,10)
            self.lathe(t,y,[(z,.081),(z+.004,.081)],'matte',0x352f2d,10)
    def aerial(self,x,y,base,h=1.65):
        if self.low:return
        z=base+h
        self.beam((x,y,base-.55),(x,y,z+.059),.044,'iron',ZINC,sides=7)
        self.beam((x-.133,y+.07,z),(x+1.116,y-.223,z+.059),.029,'iron',0x555954)
        for i in range(10):
            t=i/10;v=.315 if i==0 else .183-t*.05
            a=x+t*1.18;b=y-.199*t
            self.beam((a-.035,b-v,z+.062*t-.054),(a+.035,b+v,z+.062*t+.054),.015,'iron',0x636768)
    def railing(self,a,b,z,height=1.016,c=FONTE,pitch=.137):
        with self.edge(a,b) as length:
            self.block(length/2,0,z+height-.031,length,.076,.062,'iron',c,ch=.008)
            if self.low:return
            self.block(length/2,0,z+.076,length,.039,.033,'iron',c)
            n=max(2,round(length/pitch))
            for i in range(n+1):
                t=length*i/n
                d=.044 if i in (0,n) or i%11==0 else .017
                self.block(t,0,z+height*.5,d,d,height-.048,'iron',mod(c,self.rng.uniform(.97,1.08)))
            self.obstacle(0,length,-.035,.035,z-.27,z+height,'Garde-corps')
    def incline(self,x0,x1,y0,y1,z0,z1,mat='beton',c=1.,depth=.128,contact=False):
        self.prism([(y0,z0-depth),(y1,z1-depth),(y1,z1),(y0,z0)],x0,x1,mat,c,0)
        if contact:
            slope=(z1-z0)/(y1-y0)
            self.floor(rectangle(x0,x1,y0,y1),z0-slope*y0,0.,slope)
    def stair(self,x0,x1,y0,y1,z0,z1,n,mat='beton',c=.91,foot=0.):
        run=(y1-y0)/n;rise=(z1-z0)/n
        self.floor(rectangle(x0,x1,y0,y1),z0-(z1-z0)*y0/(y1-y0),0.,(z1-z0)/(y1-y0),'Escalier')
        if self.low:
            self.incline(x0,x1,y0,y1,z0,z1,mat,c,depth=.27)
            return
        for i in range(n):
            z=z0+rise*(i+1);y=y0+run*i
            self.block((x0+x1)/2,y+run/2,(z+z0-foot)/2-.023,x1-x0,run,z-z0+foot-.046,'muret',mod(c,.82))
            self.block((x0+x1)/2,y+run/2-.012,z-.023,x1-x0+.005,run+.026,.046,mat,c,ch=.006,axis=0)
    def gate_post(self,x,y,z,h=1.38,w=.295,color=0xe1dfd7,stacked=False):
        if not stacked or self.low:
            self.block(x,y,z+h*.5-.088,w,w,h+.16,'crepi',color,ch=.012)
        else:
            self.block(x,y,z+.5*h-.06,w-.035,w-.035,h+.095,'muret',.42)
            n=round(h/.167)
            for i in range(n):
                self.block(x,y,z+h*((i+.5)/n),w,w,h/n-.006,'muret',self.rng.uniform(.513,.786),ch=.018)
        self.block(x,y,z+h+.023,w+.043,w+.043,.055,'beton',1.,ch=.012)
        self.obstacle(x-w/2,x+w/2,y-w/2,y+w/2,z-.27,z+h,'Pilier')
    def meter(self,x,y,z,w=.439,h=.552):
        self.block(x,y,z+h/2,w,.229,h,'paint',0xbab9ad,ch=.019)
        if self.low:return
        self.block(x,y-.13,z+h/2,w-.023,.048,h-.041,'paint',0xd6d5ca,ch=.015)
        self.block(x+w*.39,y-.161,z+h*.42,.015,.013,.028,'iron',0x626663)
    def postbox(self,x,y,z,colour=0x315a48):
        self.block(x,y,z,.334,.325,.28,'paint',colour,ch=.008)
        if self.low:return
        self.block(x,y-.155,z,.306,.042,.237,'paint',mod(colour,.85),ch=.018)
        self.block(x,y-.183,z+.065,.27,.013,.031,'iron',0x211e1a)
        self.block(x,y-.197,z+.079,.28,.035,.017,'paint',colour)
        self.strip(x,y-.18,z-.034,.102,.037,PERLE)
    def candela(self,x,y,z,h=4.2):
        # The flared, capped luminaires beside the detached houses.
        a=h-.36
        self.lathe(x,y,[(z-.29,.069),(z+.11,.068),(z+.126,.062),(z+a-.11,.042),(z+a,.083)],'iron',0x565c57,10)
        self.lathe(x,y,[(z+a,.077),(z+a+.095,.091),(z+h-.088,.19),(z+h-.056,.196)],'lampes',0xe8e5cf,14)
        self.lathe(x,y,[(z+h-.083,.202),(z+h-.04,.218),(z+h,.211),(z+h+.036,.123),(z+h+.051,.016)],'iron',0x9e9d8b,16)
        if not self.low:
            self.block(x,y-.054,z+.765,.068,.016,.28,'iron',0x383c3b,ch=.012)
            self.strip(x,y-.067,z+.77,.059,.247,0x4c514d)
        self.obstacle(x-.061,x+.061,y-.061,y+.061,z-.16,z+h,'Candélabre')

    def foliage(self,x,y,z,w,h,ang,lean,tone=1.,kind=1):
        if self.low:return
        a,b=.5*w*cos(ang),.5*w*sin(ang)
        v,u=lean*cos(ang),-lean*sin(ang)
        s=.002+.5*(kind%2);t=.002+.5*(kind//2)
        uv=[(s,t),(s+.496,t),(s+.496,t+.496),(s,t+.496)]
        self.quad((x-a,y-b,z),(x+a,y+b,z),(x+a+u,y+b+v,z+h),(x-a+u,y-b+v,z+h),
                  'leaf',[mod(tone,.53),mod(tone,.53),tint(tone),tint(tone)],uv)
    def shrub(self,x,y,z,r,h,c=1.,shape=0,blossom=False,full=1.):
        # Clipped privet, ball topiary and columnar cypress silhouettes.
        profile=[(.017,.30),(.16,.71),(.40,.899),(.63,.834),(.81,.645),(.934,.31)]
        if shape==1:profile=[(.003,.71),(.27,.866),(.57,.905),(.77,.85),(.91,.602),(.96,.291)]
        if shape==2:profile=[(.01,.58),(.17,.851),(.37,.809),(.62,.656),(.85,.382),(.97,.10)]
        if shape==3:profile=[(.061,.48),(.27,.932),(.60,.845),(.83,.613),(.941,.294)]
        self.lathe(x,y,[(z+t*h,max(r*f,.002),.47+t*.56) for t,f in profile],'hedge',c,10)
        if self.low:return
        rgen=self.rng
        n=round(full*min(187,30+(h*r)**.5*63))
        for i in range(n):
            angle=i*2.39996323+rgen.uniform(-.17,.17)
            t=rgen.uniform(.084,.975)
            radius=np.interp(t,[v[0] for v in profile],[v[1] for v in profile])*r*rgen.uniform(.89,1.076)
            w=min(.72,max(.117,r*.587))*rgen.uniform(.7,1.34)
            l=min(.76,max(.177,.37*h))*rgen.uniform(.653,1.25)
            k=2 if blossom and t>.43 and i%3==0 else rgen.choice([0,1,1])
            self.foliage(x+cos(angle)*radius,y+sin(angle)*radius,z+t*h-l*.43,w*1.35,l,
                        angle-pi/2+rgen.uniform(-.55,.55),rgen.uniform(.052,.213),mod(c,rgen.uniform(.67,1.)*(.54+.54*t)),k)
    def raised(self,p,z,colour=1.,c0=0x5d5a4f,mat='pelouse',walk=True):
        # A low graded garden panel. Give each side a skirt so a change of
        # height between plots cannot leave a view underneath the lawn.
        b,u,v=z
        m=[(x,y,b+x*u+y*v) for x,y in p]
        self.panel3(m,mat,colour)
        if walk:self.floor(p,b,u,v,'Jardin')
        for q,r in zip(m,m[1:]+m[:1]):
            self.quad((*q[:2],q[2]-.82),(*r[:2],r[2]-.82),r,q,'matte',c0)
    def wall(self,x0,x1,y,z0,z1,th=.178,mat='crepi',c=1.,cap=True,solid=True):
        self.block(.5*(x0+x1),y,.5*(z0+z1),x1-x0,th,z1-z0,mat,c)
        if cap:self.block(.5*(x0+x1),y,z1+.026,x1-x0,th+.067,.06,'beton',.922,ch=.009)
        if solid:self.obstacle(x0,x1,y-th/2,y+th/2,z0,z1,'Muret')
    def gate(self,x,y,z,w,h,ang=0.,c=PVC,style='rib',hinge=1,contact=True):
        with self.local(x,y,z,ang):
            a,b=sorted((0,hinge*w));t=.5*(a+b)
            if contact:self.obstacle(a,b,-.042,.042,0,h,'Portail')
            for height in (.154,h-.166):self.block(t,.021,height,w,.051,.041,'iron',mod(c,.68))
            if style=='picket':
                n=max(1,round(w/.135))
                if self.low:self.slab(t,0,h*.5,w,h,mod(c,.7))
                else:
                    for j in range(n):
                        self.block(a+w*(j+.5)/n,0,h*.5,min(.088,w/n*.78),.024,h,'paint',mod(c,self.rng.uniform(.78,1.)))
                return
            self.block(t,0,h/2,w-.012,.048,h,'paint',c,ch=.006)
            if self.low:return
            if style=='rib':
                for p in np.arange(a+.066,b-.015,.074):
                    self.slab(p,-.026,h/2,.006,h-.015,mod(c,.67))
            else:
                for p in np.arange(.182,h-.03,.204):self.slab(t,-.026,p,w-.036,.008,mod(c,.63))
            self.frame(t,-.023,0,w,h,.043,.027,c)
            self.block(b-.089 if hinge>0 else a+.089,-.05,h*.727,.034,.031,.173,'iron',0x72726a)
            self.block(b-.13 if hinge>0 else a+.13,-.077,h*.752,.134,.026,.023,'iron',0xa3a59b)

    def terrain(self,x,y):
        if not hasattr(self,'grid'):
            d=Path(__file__).parent
            info=json.loads((d/(self.grid_path+'.json')).read_bytes())
            self.grid=np.fromfile(d/(self.grid_path+'.h16'),dtype='<i2').reshape(info['height'],info['width'])*info['unit']+info['datum']
            self.x0,self.z0=info['bounds'][:2];self.step=info['spacing']
        X,Z,Y=self.survey(x,y)
        u=(X-self.x0)/self.step;v=(Z-self.z0)/self.step
        i,j=math.floor(u),math.floor(v)
        assert i>=0 and j>=0
        a,b=self.grid[j:j+2,i:i+2]
        return float(lin(lin(a[0],a[1],u-i),lin(b[0],b[1],u-i),v-j)-Y)
    def surface(self,a,b,c,d,mat='beton',tone=1.,delta=.034,flat=None,dist=.59,seed=1):
        # A strip conforming to the existing road TIN. The boundary of each
        # driveway retains all four surveyed corners and local slope.
        n=max(1,math.ceil(max(math.dist(a,b),math.dist(c,d))/dist))
        m=max(1,math.ceil(max(math.dist(a,d),math.dist(b,c))/dist))
        if self.low:n=min(3,n);m=min(5,m)
        verts=[];f=[];sh=[]
        rand=random.Random(seed)
        for j in range(m+1):
            t=j/m
            for i in range(n+1):
                u=i/n
                x,y=[lin(lin(a[k],b[k],u),lin(d[k],c[k],u),t) for k in (0,1)]
                z=self.terrain(x,y)+delta
                if flat:z=max(z,flat(x,y))
                verts.append((x,y,z))
                t0=rand.uniform(.91,1.04)
                sh.append(mod(tone,t0))
                if i*j:
                    r=j*(n+1)+i
                    f.extend([(r-n-2,r-n-1,r),(r-n-2,r,r-1)])
        self.put(verts,f,mat,sh)
    def walk(self,a,b,w,mat='beton',c=.95,rise=.035):
        with self.edge(a,b) as length:self.surface((0,-w/2),(length,-w/2),(length,w/2),(0,w/2),mat,c,rise)
    def screen(self,a,b,z,h=1.35,c=0x465747,width=.084,wire=False):
        with self.edge(a,b) as length:
            n=max(1,round(length/2.08));m=length/n
            col=c
            for i in range(n+1):
                self.block(m*i,0,z+h*.5-.183,.052,.059,h+.401,'iron',c,ch=.005)
            if wire:
                if not self.low:self.slab(length/2,0,z+h*.5,length,h-.033,c,'wire')
                self.block(length/2,0,z+h-.03,length,.016,.025,'iron',c)
            else:
                for u in (z+.137,z+h-.127):self.block(length/2,0,u,length,.037,.039,'iron',0x46483e)
                k=max(1,round(length/(width+.049)))
                if not self.low:
                    for i in range(k):
                        self.block(length*(i+.5)/k,-.03,z+h*.5,width,.023,h,'paint',mod(c,self.rng.uniform(.798,1.1)))
                else:self.slab(length/2,0,z+h*.5,length,h,mod(c,.68))
            self.obstacle(0,length,-.028,.028,z-.35,z+h,'Clôture')
    def hedge(self,a,b,z,h,w=.81,col=1.,amplitude=.064):
        with self.edge(a,b) as length:
            self.block(length/2,0,z+h*.5,length,w,h,'hedge',mod(col,.879),ch=min(.196,w*.32))
            if self.low:return
            rng=self.rng
            for k in range(math.ceil(length*5.34)+1):
                x=min(length,k/5.34)
                shade=mod(col,rng.uniform(.71,1.)*(.92+.08*sin(x*2)))
                t=z+h+rng.uniform(-amplitude,amplitude)
                for s in (-1,1):
                    self.foliage(x,w*.365*s,t-.34,.54,.442,0,-s*.23,shade)
                    for j in range(round(2.27*h)):
                        y=z+h*rng.uniform(.09,.93)
                        self.foliage(x,w*.492*s,y-.263,.568,.516,0,s*.105,mod(shade,.7+(y-z)*.26/h))
    def ridgevent(self,x,y,z,slope,c=0x4f4a44):
        if self.low:return
        with self.local(x,y,z):
            self.block(0,0,.017,.308,.21,.036,'iron',c,skew=slope)
            self.prism([(-.114,.011),(.114,.011),(0,.12)],-.121,.057,'iron',c,1,slope)
            self.panel3([(-.099,-.122,.016-.122*slope),(.099,-.122,.016-.122*slope),(0,-.122,.093-.122*slope)],'matte',0x171719)
    def velux(self,x,y,z,slope,w=.835,h=.979):
        with self.local(x,y,z):
            h/=hypot(1.,slope)
            self.block(0,0,.034,w+.09,h+.077,.076,'iron',0x555753,skew=slope)
            self.block(0,0,.092,w,h,.066,'iron',0x343b3c,skew=slope)
            self.block(0,0,.138,w-.092,h-.094,.037,'glass',0x6a7981,skew=slope)
            if not self.low:self.block(0,h/2,.132+h/2*slope,w+.011,.063,.071,'iron',0xc2c0b9)
    def lawn(self,x0,x1,y0,y1,tone=0xf8f5de):
        self.surface((x0,y0),(x1,y0),(x1,y1),(x0,y1),'pelouse',tone,.028,dist=.611)
    def bac(self,x,y,z,c=0x4c5358):
        if self.low:return
        self.block(x,y,z+.462,.506,.546,.837,'paint',c,ch=.029)
        self.block(x,y,z+.904,.57,.621,.074,'paint',mod(c,.613),ch=.028)
        self.block(x,y,z+.941,.492,.514,.047,'paint',mod(c,.751),ch=.03)
        self.strip(x,y-.279,z+.632,.116,.053,0xacb0ac)
        for sign in (-1,1):
            a=x+sign*.262
            self.beam((a-.035,y+.194,z+.098),(a+.035,y+.194,z+.098),.196,'matte',0x242621,sides=10)
        self.obstacle(x-.25,x+.25,y-.278,y+.278,z,z+.915,'Bac')

    def lettering(self,text,x,y,z,w,h,ink=0x242b2e,align='CENTER'):
        """Cut metal or painted lettering. Use Blender's built-in font outlines.
        Share normalized triangulations between plates in the same scene.
        """
        if self.low:return
        if not hasattr(self,'glyphs'):self.glyphs={}
        if text not in self.glyphs:
            f=bpy.data.curves.new('Gabarit','FONT')
            f.body=text
            f.resolution_u=4;f.fill_mode='FRONT'
            obj=bpy.data.objects.new('Outlines',f)
            bpy.context.scene.collection.objects.link(obj)
            bpy.context.view_layer.update()
            dg=bpy.context.evaluated_depsgraph_get()
            mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
            A=np.array([v.co[:2] for v in mesh.vertices])
            A=(A-(A.max(axis=0)+A.min(axis=0))*.5)/np.ptp(A,axis=0)
            F=[tuple(p.vertices) for p in mesh.polygons]
            self.glyphs[text]=A,F
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(mesh)
            bpy.data.curves.remove(f)
        A,F=self.glyphs[text]
        x+={'LEFT':.5,'RIGHT':-.5,'CENTER':0.}[align]*w
        self.put([(x+w*u,y,z+h*v) for u,v in A],F,'paint',ink)
    def plaque(self,x,y,z,ang,head,tail,w=.664,h=.33,pole=2.315):
        with self.local(x,y,z,ang):
            self.block(0,0,pole/2-.155,.076,.064,pole+.21,'iron',0x858d91,ch=.008)
            self.block(0,0,.022,.261,.227,.072,'beton',.908)
            self.obstacle(-.044,.044,-.035,.035,-.11,pole,'Plaque')
            ink=0x1b3148
            self.block(0,-.045,pole-h/2,w,.033,h,'paint',ink,.028,1)
            if self.low:return
            self.block(0,-.064,pole-h/2,w-.029,.009,h-.027,'paint',0xedece3,.021,1)
            self.frame(0,-.071,pole-h+.024,w-.05,h-.048,.003,.004,ink)
            for s in (-1,1):
                self.block(w*s*.436,-.074,pole-h/2,.016,.009,.016,'iron',0x646d71,ch=.005,axis=1)
            self.lettering(head,0,-.077,pole-h*.304,min(.708*w,len(head)*.035),.171*h,ink)
            self.lettering(tail,0,-.076,pole-h*.645,min(.819*w,len(tail)*.037),.199*h,ink)
    def volet(self,bay,y,c=0xe6e5db,open_pair=True,slats=True,battens=False):
        x,z,w,h=bay
        if self.low and open_pair:return
        for sign in (-1,1):
            v=w*.5-.014
            a=x+sign*(w*.75+.043 if open_pair else w*.25)
            t=y-.079 if open_pair else y+.034
            self.block(a,t,z+h/2,v,.042,h-.016,'paint',c,ch=.006)
            if self.low:continue
            if slats:
                self.frame(a,t-.022,z+.007,v,h-.017,.043,.015,mod(c,.94))
                for u in np.arange(z+.08,z+h-.059,.044):
                    self.slab(a,t-.022,u,v-.071,.014,mod(c,.613))
            else:
                for u in range(1,6):self.slab(a+(u-3)*v/6,t-.022,z+h/2,.0038,h-.044,mod(c,.61))
            for u in (z+.166,z+h-.166):
                k=-sign if open_pair else sign
                self.block(a+k*v*.484,t-.011,u,.029,.067,.088,'iron',0x403f3c)
                if battens:self.strip(a+k*.064,t-.032,u,v-.127,.034,0x353330,'iron',.016)
            if open_pair:self.block(a+sign*(v*.32),t-.037,z+.587,.057,.032,.022,'iron',FONTE)
    def frontage(self,path,z,height=.61,slats=.629,col=0x8c877f,concrete=0xf5f2e7,
                 width=.085,width_wall=.158,wire=False):
        for a,b in zip(path,path[1:]):
            with self.edge(a,b) as length:
                self.wall(0,length,0,z-.53,z+height,width_wall,'crepi',concrete)
                if slats>0:self.screen((0,0),(length,0),z+height+.083,slats,col,width,wire)
    def band_gate(self,x1,x2,y,z,h,c,style='picket',posts=True):
        w=x2-x1-.346
        n=1 if w<1.46 else 2
        if posts:
            for a in (x1,x2):self.gate_post(a,y,z,h+.1,.293,0xf6f5f2)
        for i in range(n):
            self.gate(x1+.17+i*w/n,y,z+.064,w/n-.008,h,0,c,style)
    def parterre(self,x,y,z,w,d,h=.204,tone=0x675544):
        self.block(x,y,z+h*.5-.073,w,d,h+.117,'matte',tone)
        for s in [-1,1]:
            self.block(x+s*w/2,y,z+h*.5,.054,d+.072,h,'beton',.852,ch=.009)
            self.block(x,y+s*d/2,z+h*.5,w,.069,h,'beton',.919,ch=.007)
    def rose(self,x,y,z,h,col=0xb74146,r=.277):
        if self.low:return
        g=self.rng
        for i in range(6):
            a=2.4*i
            t=h*(1.-.37*g.random())
            b=x+cos(a)*r*(.78+g.random()*.32);d=y+sin(a)*r*(.78+g.random()*.32)
            self.beam((x,y,z),(b,d,z+t),.014,'matte',0x555a2b)
            for j in range(5):
                s=g.uniform(.13,.96)
                self.foliage(lin(x,b,s),lin(y,d,s),z+s*t-.082,.32,.227,a+j*.66,.098,0xa9d88d,j%2)
            for k in range(1+i%3):
                u=b+g.uniform(-.069,.069);v=d+g.uniform(-.07,.06)
                w=z+t+g.uniform(-.048,.053)
                self.lathe(u,v,[(w-.047,.013),(w,.053),(w+.042,.036),(w+.047,.014)],'matte',mod(col,g.uniform(.58,1.14)),6)
    def gables(self,x0,x1,front,rear,base,eave,c=1.):
        for x in (x0+.096,x1-.096):
            self.block(x,(front+rear)/2,(base+eave)/2,.192,rear-front-.024,eave-base,'crepi',c)
    def jardin_arriere(self,x0,x1,y,z0,z1,windows,colour=1.,frame=PVC,blind=.05):
        with self.local(0,0,0,pi):
            self.envelope(-x1,-x0,-y,z0,z1,windows,'crepi',colour)
            for i,bay in enumerate(windows):
                self.window(bay,-y,frame,2 if bay[2]>.866 else 1,shutter=blind if i%2 else .094)
    def garage_section(self,bay,y,c=PVC,lights=0):
        x,z,w,h=bay
        self.slab(x,y+.13,z+h/2,w+.038,h+.015,0x383630)
        self.slab(x,y+.116,z+h/2,w-.069,h-.076,c,'paint')
        if self.low:return
        self.frame(x,y+.112,z,w,h,.058,.096,mod(c,.85))
        for t in range(1,5):
            self.slab(x,y+.11,z+h*t/5,w-.092,.016,mod(c,.51))
            self.slab(x,y+.109,z+h*t/5-.019,w-.092,.011,mod(c,1.18))
        if lights:
            for i in range(lights):
                a=x+w*(i-(lights-1)/2)*.272
                b=z+h*.74
                self.block(a,y+.086,b,w*.218,.049,.223,'paint',0x444648,ch=.027,axis=1)
                self.block(a,y+.063,b,w*.201,.016,.183,'glass',0x78838b,ch=.018,axis=1)
        self.block(x,y+.074,z+h*.484,.163,.068,.036,'iron',0x343633,ch=.008)
