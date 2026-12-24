"""Original, weighted walking characters for the Langeais streets.

The rig here also carries the player's race suit from baku/characters/driver.
Residents have an additional pair of lid joints and a shared-skeleton proxy.

    blender -b --python-exit-code 1 -P blender_src/vehicle_people.py -- [local_a ...] [--draft | --master]

rebuilds public/assets/vehicle_local_*.glb. The resident workshop in
baku/characters/residents supplies the patterns, this file the likeness:
combed locks, relaxed hands, proportions and the brush strokes, which run
here without Baku. --draft writes a quick cavity bake to qa/tmp only, and
--master also refreshes blender_out/*.blend and the qa/vehicle manifests.
"""
import sys
from random import Random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_tools import *
from vehicle_tailor import Tailor,refine,finish
import vehicle_tailor,vehicle_tools
from vehicle_coachwork import StationLine
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from math import atan2, exp
from hashlib import sha1

KEYS = ['walker', 'local_a', 'local_b', 'local_c', 'local_d', 'local_e', 'local_f']

class Rig:
    def __init__(self,w):
        self.w = w
        self.names = []
        self.parent = {}
        def bone(key,where,parent='Chassis'):
            self.names.append(key)
            self.parent[key]=parent
            w.pivot(key,where,parent)
        bone('Hips',(0,0,.929))
        bone('Spine',(0,0,1.065),'Hips')
        bone('Chest',(0,0,1.294),'Spine')
        bone('Neck',(0,0,1.487),'Chest')
        bone('Head',(-.009,0,1.611),'Neck')
        for s,side in ((-1,'L'),(1,'R')):
            bone('Thigh'+side,(0,s*.099,.919),'Hips')
            bone('Calf'+side,(0,s*.099,.499),'Thigh'+side)
            bone('Foot'+side,(0,s*.099,.085),'Calf'+side)
            bone('Clavicle'+side,(.008,s*.037,1.433),'Chest')
            bone('Upper'+side,(0,s*.199,1.416),'Clavicle'+side)
            bone('Fore'+side,(0,s*.199,1.116),'Upper'+side)
            bone('Hand'+side,(0,s*.199,.854),'Fore'+side)
            if w.kind:bone('Blink'+side,(-.094,s*.0315,1.603),'Head')

    def weights(self,key,z,lateral):
        n = len(z)
        id0 = self.names.index(key)
        result = np.zeros((n,3),np.float32)
        result[:,0]=id0
        result[:,1]=id0
        def blend(lo,hi,center,radius,mask):
            t = np.clip((z-center+radius)/(2*radius),0,1)
            result[mask,0] = self.names.index(lo)
            result[mask,1] = self.names.index(hi)
            result[mask,2] = (t*t*(3-2*t))[mask]
        if key=='Hips':
            blend('Hips','Spine',1.064,.105,z<1.173)
            blend('Spine','Chest',1.287,.107,z>=1.173)
        elif key=='Neck':
            blend('Chest','Neck',1.466,.047,z<1.527)
            blend('Neck','Head',1.561,.03,z>=1.527)
        elif key.startswith('Thigh'):
            s=key[-1]
            blend('Calf'+s,'Thigh'+s,.499,.092,z<.715)
            # The inseam joins the stationary crotch before the outer thigh.
            # A common set of hip weights keeps the two halves joined, even
            # when a runner raises one knee while pushing off the other foot.
            u=np.clip((np.abs(lateral)-.019)/.108,0,1)
            u=u*u*(3-2*u)
            blend('Thigh'+s,'Hips',.799+.124*u,.049+.035*u,z>=.715)
        elif key.startswith('Upper'):
            s=key[-1]
            blend('Fore'+s,'Upper'+s,1.116,.074,z<1.311)
            blend('Upper'+s,'Clavicle'+s,1.427,.053,z>=1.311)
        elif key.startswith('Blink'):
            k=self.w.kind
            x=[0,.0316,.0307,.0321,.0305,.0337,.031][k]
            w=[0,.976,.947,1.025,.941,1.062,.992][k]*.0141
            u=(np.abs(lateral)-x)/w
            result[:,0]=self.names.index('Head')
            result[:,2]=np.clip(1-u*u,0,1)**.743*(1-.137*u)
            result[:,2]=np.minimum(1,result[:,2])
        return result

    def editable(self):
        w=self.w
        layer=bpy.context.view_layer
        data=bpy.data.armatures.new('Marche')
        rig=bpy.data.objects.new('Skeleton',data)
        w.folders['Rig'].objects.link(rig)
        layer.objects.active=rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        for key in self.names:
            bone=data.edit_bones.new(key)
            bone.head=w.centers[key]
            child=next((k for k in self.names if self.parent[k]==key),None)
            if child:
                bone.tail=w.centers[child]
            elif key.startswith('Foot'):
                bone.tail=bone.head+V((-.158,0,-.045))
            elif key.startswith('Hand'):
                bone.tail=bone.head+V((-.015,0,-.132))
            else:
                bone.tail=bone.head+V((0,0,.134))
            if self.parent[key]!='Chassis':
                bone.parent=data.edit_bones[self.parent[key]]
        bpy.ops.object.mode_set(mode='OBJECT')
        data.display_type='STICK'
        for obj in w.objects:
            key=obj.parent.name
            center=w.centers[key]
            obj.parent=rig
            obj.location=center
            coords=np.empty((len(obj.data.vertices),3),np.float32)
            obj.data.vertices.foreach_get('co',coords.ravel())
            weights=self.weights(key,coords[:,2]+center.z,coords[:,1]+center.y)
            groups={}
            for index,(a,b,t) in enumerate(weights):
                for i,value in ((int(a),1-t),(int(b),t)):
                    if value<.0001:continue
                    if i not in groups:groups[i]=obj.vertex_groups.new(name=self.names[i])
                    groups[i].add([index],float(value),'REPLACE')
            mod=obj.modifiers.new('Deformation','ARMATURE')
            mod.object=rig
        for p in list(w.pivots.values())[::-1]:
            bpy.data.objects.remove(p,do_unlink=True)
        layer.update()

FITS=[
    # jacket, piping, shirt, trousers, footwear, skin, hair, scarf
    None, # The race suit is cut in baku/characters/driver.
    (0x30485A,0x203446,0xF0E7D1,0x465964,0x895337,0xC49174,0x4A3324,0xC4763E),
    (0xA6764A,0x764D35,0xF1E0BD,0x364146,0x50322D,0xD5A387,0x9E9687,0x6E3241),
    (0x69735F,0x53594B,0x302E2B,0x304357,0x3D3533,0xA97A60,0x776A60,0xD19636),
    (0x79394B,0x582635,0xE1CFA8,0x656861,0x764629,0xD8A285,0x6E4128,0x336064),
    (0xBDB299,0x736658,0x3B484E,0x303A43,0xBDA28E,0x7C5443,0x211C1A,0xCA8A54),
    (0x345E67,0x1C4149,0xEFE0CA,0x574641,0x592F2C,0xC89375,0x4B3123,0x7A3438),
]

class Person:
    def __init__(self,kind,detail=True):
        self.kind=kind
        self.short=kind in (2,4,6)
        self.detail=detail
        self.w=w=Tailor('Langeais | '+KEYS[kind],kind,detail)
        self.skeleton=Rig(w)
        w.paint('VertexCloth',0xFFFFFF,.018,.65)
        palette = dict(zip(['Coat','Trim','Shirt','Denim','Shoe','Skin','Hair','Scarf'],FITS[kind]))
        palette.update({
            'Sole':0x202327, 'Cream':0xF5E9C9,'Stud':0x9CABB0,'Leather':0x121A1F,
            'Rubber':0x0F1519,'Quilting':0x283D42,'Cuff':0x3C4448,'Eye':0x291F1B,
            'Whites':0xB29D8B,'Mouth':0x7C4238, 'Strap':0x995F35, 'Bag':0x514139,
            'Lacquer':0xEADDBB, 'PaintedStripe':0x086766,'Visor':0x153941,'Brass':0xCE9347,
            'Stitch':0xBDB198,'Eyelet':0x705D45,'Lace':0xDACFB3,'Piping':0x343C40,
            'Seam':0x2B333A,'Pocket':0x57412B,'Heel':0x483A31,'Nail':0xCBA294,
        })
        self.palette=palette
        for label,rgb in palette.items():
            w.paint(label,rgb,.04,.64,compact='VertexCloth')

    def sections(self,name,rows,mat,exponent):
        rows=refine(rows,.013)[0]
        return self.w.grid(name,[[(x+a,y+b,z) for a,b in oval(22,depth,width,exponent)]
            for z,x,y,depth,width in rows],mat,True,invert=True)

    def limbs(self):
        w=self.w
        for s,suffix in ((-1,'L'),(1,'R')):
            w.bind('04  |  Legs '+suffix,'Thigh'+suffix)
            # The round trouser legs gradually become D sections at the
            # inseam. Above the crotch only the outer half continues. Every
            # shared point along the centreline has the same hip weights.
            n=24
            shape=[
                (.073,0,.055,.048),(.125,.003,.058,.051),(.154,.001,.06,.053),
                (.187,.003,.052,.049),(.247,.006,.056,.05),(.334,.011,.068,.054),
                (.393,.006,.063,.056),(.44,0,.059,.055),(.48,-.005,.06,.055),
                (.511,-.009,.063,.056),(.548,-.009,.066,.059),(.596,-.008,.072,.062),
                (.685,-.006,.082,.071),(.749,.0,.093,.077),(.779,.001,.096,.081),
                (.805,.004,.099,.082),(.825,.007,.102,.083),(.854,.009,.107,.081),
                (.886,.012,.117,.161),(.937,.005,.116,.153),(.975,.003,.103,.144),
                (1.01,0,.091,.13)]
            shape,index_map=refine(shape,.0151)
            ribs=[]
            for z,x,rx,ry in shape:
                ring=[]
                alpha=ease((z-.779)/.075)
                y=.099-.014*ease((z-.676)/.153)
                for a in angles(n):
                    u=power(cos(a),.84)
                    v=power(sin(a),.84)
                    # Preserve a rounded seat at the back and a shallower
                    # contour below the fly on the front.
                    d=.11 if z<=.854 else rx
                    b=.164 if z<=.854 else mix(.164,.161,ease((z-.854)/.032)) if z<.886 else ry
                    ring.append((x+mix(rx,d,alpha)*u,
                        s*mix(y+ry*v,b*max(0,v),alpha),z))
                ribs.append(ring)
            half=n//2+1
            start=index_map[2]
            # Keep the transition ring in a single mesh so the leg and seat
            # share normals. Only the outer half needs faces above the seam.
            faces=[]
            for idx in range(start,len(ribs)-1):
                a=(idx-start)*n
                for j in range(n if idx<index_map[17] else half-1):
                    b=(j+1)%n
                    faces.append((a+j,a+j+n,a+b+n,a+b))
            w.mesh('Straight leg',[p for ring in ribs[start:] for p in ring],
                   faces,'Denim',invert=s>0)
            w.grid('Ankle',ribs[:index_map[1]+1],'Denim',True,invert=s>0)
            w.grid('Hem',ribs[index_map[1]:index_map[2]+1],'Cuff',True,invert=s>0)
            w.bind('06  |  Arms '+suffix,'Upper'+suffix)
            arm=[(z,x,s*y,d,r) for z,x,y,d,r in [
                    (.818,.0,.2,.03,.025),(.824,.0,.2,.039,.032),
                    (.852,0,.201,.043,.036),(.877,.0,.201,.042,.036),
                    (.885,.0,.201,.042,.036),(.897,.0,.201,.041,.035),
                    (.905,.001,.201,.041,.035),(.935,.002,.201,.045,.039),
                    (1.003,.004,.201,.052,.045),(1.071,.007,.201,.055,.049),
                    (1.105,.007,.199,.053,.049),(1.142,.005,.199,.056,.048),
                    (1.192,.001,.199,.062,.054),(1.244,.0,.199,.064,.055),
                    (1.317,-.004,.196,.072,.057),(1.327,-.004,.196,.073,.058),
                    (1.338,-.003,.195,.074,.059),(1.344,-.003,.194,.075,.059),
                    (1.355,-.003,.193,.076,.059),(1.376,-.002,.191,.078,.06),
                    (1.423,.002,.183,.072,.059),(1.452,.002,.177,.059,.052),
                    (1.464,.002,.17,.039,.036),(1.469,.002,.16,.012,.012),
                    (1.4692,.002,.16,.001,.001)]]
            self.sections('Sleeve',[arm[4]]+arm[7:15]+arm[19:],'Coat',.91)
            self.sections('Cuff',arm[:5],'Coat' if self.kind in (2,4,6) else 'Trim',.91)
            seam=refine(arm,.014)[0]
            w.pipe('Sleeve seam',[(x,y+s*(r+.0016),z) for z,x,y,_,r in seam[4:-5]],.0013,'Coat',4)
            w.disc('Snap',(0,s*.237,.855),(0,s,0),.0056,.0023,'Stud',10,0)
            w.pipe('Cuff welting',[(x,y+s*(r+.0019),z) for z,x,y,_,r in seam[:5]],.0033,'Cuff',5)

def bell(t):
    return exp(-t*t)

class Groom:
    """Tapered locks combed over the finished skull, on a thin scalp layer.

    Directions are taken from the middle of the cranium: azimuth 0 faces
    forward and u runs from 0 at the whorl to 1 at the level of the brow.
    Every lock follows the bone, then hangs, so gaps, layers and the
    hairline come from the way the hair lies rather than from a shell.
    """
    CENTER=V((.004,0,1.640))
    TONES=('Hair shade','Hair','Hair mid','Hair','Hair mid','Hair sun','Hair')
    # Hairline height against azimuth: brow, temple, sideburn, ear, nape.
    LINE={True:[(0,1.686),(.42,1.684),(.8,1.668),(1.05,1.642),(1.24,1.612),(1.4,1.609),(1.62,1.622),(1.95,1.612),(2.3,1.572),(2.7,1.553),(3.2,1.55)],
          False:[(0,1.681),(.42,1.688),(.78,1.674),(1.0,1.645),(1.2,1.603),(1.38,1.596),(1.6,1.621),(1.95,1.612),(2.3,1.575),(2.7,1.556),(3.2,1.552)]}

    def __init__(self,head):
        self.head,self.w,self.k=head,head.w,head.k
        self.rng=Random(9100+37*self.k)
        verts,faces=[],[]
        for ob in self.w.objects:
            if ob.name.split('.')[0] in ('Facial planes','Crown','Under chin'):
                n=len(verts)
                verts.extend(v.co+self.w.centers['Head'] for v in ob.data.vertices)
                faces.extend([n+i for i in f.vertices] for f in ob.data.polygons)
        self.bone=BVHTree.FromPolygons(verts,faces)
        self.near=defaultdict(lambda:([],[],[]))
        self.far=defaultdict(lambda:([],[],[]))
        self.count=0
        rows=self.LINE[head.woman]
        self.line=lambda a:np.interp(abs(atan2(sin(a),cos(a))),*zip(*rows))

    def r(self,a,b):return self.rng.uniform(a,b)

    def stations(self,n):
        # Two hundred locks swept into a bun need fewer bends apiece.
        return max(4,round(n*{2:.62,4:.70}.get(self.k,.9 if n>7 else 1)))

    @staticmethod
    def aim(a,u):
        t=u*pi/2
        return V((-cos(a)*sin(t),sin(a)*sin(t),cos(t)))

    def on(self,d,lift=0.):
        hit=self.bone.ray_cast(self.CENTER+d*.3,-d)[0]
        return (hit if hit else self.CENTER+d*.08)+d*lift

    def edge(self,a,shift=0.):
        # The polar station of the hairline at this azimuth.
        z,lo,hi=self.line(a)+shift,.05,1.72
        for _ in range(15):
            u=(lo+hi)/2
            if self.on(self.aim(a,u)).z>z:lo=u
            else:hi=u
        return lo

    def top(self,x,y):
        p=self.bone.ray_cast(V((x,y,1.9)),V((0,0,-1)))[0]
        return (p-self.CENTER).normalized()

    def scalp(self,tone='Hair shade',lift=.0036,rough=0.,crown=.004):
        """Roots only. Its edge fades to nothing against the skin."""
        n=68
        rows=[[] for _ in range(12)]
        for i,a in enumerate(angles(n)):
            u0=self.edge(a,.0042*sin(5*a+self.k)*sin(11*a)+self.r(-.0022,.0022))
            for j,row in enumerate(rows):
                t=sin(j/11*pi/2)
                d=self.aim(a,mix(u0,crown,t))
                row.append(self.on(d,.0003+lift*ease(t*3.4)+rough*self.r(-1,1)*ease(t*5)))
        ob=self.w.grid('Scalp',rows,tone,True)
        chart=ob.data.uv_layers.new(name='Comb')
        for loop in ob.data.loops:
            j,i=divmod(loop.vertex_index,n)
            chart.data[loop.index].uv=(.12+.76*i/n,.06+.3*j/11)

    def lock(self,points,normals,width,thick=.17,tone=None,roll=0.,far=True,body=.9):
        """One tapered ribbon with a rounded back. Width in millimetres."""
        points=[V(p) for p in points]
        n=len(points)
        self.count+=1
        tone=tone or self.TONES[self.rng.randrange(7)]
        u0=self.r(.1,.84)
        def ribbon(bin,stations,across,scale):
            verts,faces,uv=bin[tone]
            base,m=len(verts),len(across)
            for i in stations:
                t=i/(n-1)
                p=points[i]
                d=(points[min(i+1,n-1)]-points[max(i-1,0)]).normalized()
                up=(normals[i]-d*normals[i].dot(d)).normalized()
                side=d.cross(up)
                q=roll*(.35+t)
                side,up=side*cos(q)+up*sin(q),up*cos(q)-side*sin(q)
                half=.0005*width*scale*(.38+.62*ease(t/.26))*(1-.94*ease((t-.62)/.4)**1.1*body)
                for x,h in across:
                    verts.append(p+side*(x*half)+up*(h*half*2*thick))
                    uv.append((u0+.036*x*width/14,.05+.9*t))
            for r in range(len(stations)-1):
                for c in range(m-1):
                    a=base+r*m+c
                    faces.append((a,a+1,a+m+1,a+m))
        # A wisp is too fine to show a rounded back.
        ribbon(self.near,sorted({round(i*(n-1)/(self.stations(n)-1)) for i in range(self.stations(n))}),[(-1,0),(1,0)] if width<3.4 else [(-1,-.25),(-.42,.72),(.36,.84),(1,-.2)],1)
        if far and self.count%3==0:
            stations=sorted({0,round((n-1)*.36),round((n-1)*.7),n-1})
            ribbon(self.far,stations,[(-1,-.3),(0,.8),(1,-.3)],2.1)

    def comb(self,d0,d1,lift,drop=0.,n=9,via=None,wave=0.,tuck=0.,flick=0.,phase=None,**kw):
        """Lay a lock from one direction to another, then let the end fall."""
        d0,d1=d0.normalized(),d1.normalized()
        arc=d0.angle(d1,0.)*.092
        total=arc+drop
        phase=self.r(0,tau) if phase is None else phase
        l0,l1,l2=lift
        points,normals=[],[]
        level=V((d1.x,d1.y,0)).normalized() if drop else d1
        rest=self.on(d1,l2)
        for i in range(n):
            s=i/(n-1)
            along=s*total
            t=min(1.,along/max(arc,1e-5))
            d=(d0*(1-t)+d1*t)
            if via is not None:d+=via*(2*t*(1-t))
            d.normalize()
            if along<=arc or not drop:
                h=mix(mix(l0,l1,min(1,2*t)),mix(l1,l2,max(0,2*t-1)),t)
                p,up=self.on(d,h),d
            else:
                q=(along-arc)/drop
                p=rest-V((0,0,along-arc))-level*(tuck*q*q)+level*(flick*ease((q-.55)/.45))
                up=level
            swing=V((-up.y,up.x,0))
            p=p+swing*(wave*s*sin(phase+5.6*s))+up*(.42*wave*s*cos(phase*1.7+6.4*s))
            points.append(p)
            normals.append(up)
        if self.k==1 and any((q-self.CENTER).length>(self.on((q-self.CENTER).normalized())-self.CENTER).length+(.0265 if q.z>1.69 else .0125) for q in points):
            return # A cropped cut has no strand standing clear of the head.
        # Round off the turn from the crown into the fall.
        for _ in range(2):
            points=[points[0]]+[(a+b*2+c)/4 for a,b,c in zip(points,points[1:],points[2:])]+[points[-1]]
        self.lock(points,normals,**kw)

    def finish(self):
        for name,bins in (('Layered locks',self.near),('Street locks',self.far)):
            for tone,(verts,faces,uv) in sorted(bins.items()):
                ob=self.w.mesh(name,verts,faces,tone)
                chart=ob.data.uv_layers.new(name='Comb')
                for loop in ob.data.loops:chart.data[loop.index].uv=uv[loop.vertex_index]

    @staticmethod
    def close(a):
        # Flat at the temples, where a raised tip would show against the face.
        t=ease((abs(a)-1.3)/.55)
        return (mix(.0012,.0029,t),mix(.0036,.0070,t),mix(.0004,.0052,t))

    def baby(self,span,length,count,down=0.):
        # Fine, uneven growth breaks the line where hair meets skin.
        for _ in range(count):
            a=self.r(*span)*self.rng.choice((-1,1))
            u=self.edge(a,self.r(-.002,.004))
            back=self.aim(a+copysign(self.r(.04,.3),a),u+(down if down else -length/.09)*self.r(.6,1.3))
            self.comb(self.aim(a,u),back,(.0003,.0028,.0036),n=4,width=self.r(1.3,2.7),far=False,tone='Hair shade' if self.r(0,1)<.5 else 'Hair')

    # -- six haircuts ----------------------------------------------------
    def swept(self):
        """Short sides, a longer top pushed back off the forehead by hand."""
        self.scalp(lift=.0042)
        for i in range(150):
            # Nape and temples, cropped close and brushed down towards the ear.
            a=self.r(1.08,pi)*(1 if i%2 else -1)
            hem=self.edge(a)
            u=hem*self.r(.5,.93)
            self.comb(self.aim(a,u),self.aim(a+copysign(self.r(.04,.3),a)*(1 if abs(a)<2.5 else -.3),min(hem+.02,u+self.r(.3,.5))),
                self.close(a),n=6,width=self.r(7,12),roll=self.r(-.2,.2))
        for i in range(150):
            # Work forward from the whorl, so each row lies over the last.
            t=1-(i+self.r(0,1))/150
            a=self.r(-1.02,1.02) if t<.6 else self.r(-pi,pi)
            u=min(self.edge(a),.92)*mix(.99,.06,t**.8)
            front=ease(u/.75)*cos(a*.8)
            d0=self.aim(a,u)
            goal=self.aim(pi+.5*sin(a)+self.r(-.2,.2),.86)
            reach=self.r(.7,1.08)/max(.2,d0.angle(goal))
            d1=d0.lerp(goal,min(1,reach))
            lift=.0072+.0135*front*self.r(.7,1.25)
            self.comb(d0,d1,(.002,lift,.0052+self.r(-.002,.004)),n=8,via=V((0,.13+.08*sin(3*a),.06)),
                wave=self.r(.001,.0042),width=self.r(8,14),roll=self.r(-.34,.34))
        self.baby((0,1.1),.024,110)

    def chignon(self):
        """Silver hair gathered loosely at the back, with escaped wisps."""
        self.scalp(lift=.0045)
        knot=self.aim(pi,.99)
        for i in range(164):
            a=self.r(-pi,pi)
            u=self.edge(a)*mix(.99,.2,(i/164)**1.2)
            d0=self.aim(a,u)
            soft=self.r(.75,1.3)
            self.comb(d0,(knot+V((0,self.r(-.3,.3),self.r(-.2,.3)))).normalized(),(.0012,.0115*soft,.008),n=9,
                via=V((0,copysign(.2,a)*abs(sin(a)),.16*cos(a/2))),wave=self.r(.0004,.0032),width=self.r(8,13),roll=self.r(-.25,.25))
        heart=self.on(knot,.024)
        self.w.egg('Bun core',heart,(.029,.034,.033),'Hair shade',14,8)
        for i in range(30):
            a,b=self.r(0,tau),self.r(.35,1.45)
            tilt=Euler((self.r(-.5,.5),self.r(-.5,.5),0)).to_matrix()
            ring,ups=[],[]
            for t in steps(8):
                q=a+t*2.6
                up=(tilt@V((cos(b),sin(b)*cos(q),sin(b)*sin(q)))).normalized()
                ring.append(heart+V((up.x*.033,up.y*.039,up.z*.037))*(1+.09*sin(pi*t)))
                ups.append(up)
            self.lock(ring,ups,self.r(8,13),thick=.26)
        self.baby((0,1.3),.026,96)
        for s in (-1,1):
            for _ in range(6):
                a=s*self.r(1.02,1.3)
                self.comb(self.aim(a,self.edge(a)*.93),self.aim(a+s*.1,1.),(.004,.009,.0075),drop=self.r(.03,.062),n=8,
                    wave=self.r(.003,.007),width=self.r(3,5.5),thick=.5,far=False)
        for _ in range(9):
            a=pi+self.r(-.6,.6)
            self.comb(self.aim(a,1.35),self.aim(a+self.r(-.12,.12),1.72),(.003,.007,.011),n=6,wave=.004,width=self.r(3,6),far=False)

    def under_cap(self):
        """Grey sides and nape showing below a tweed flat cap."""
        self.scalp(lift=.004,crown=.62)
        for i in range(170):
            a=self.r(1.0,pi)*(1 if i%2 else -1)
            hem=self.edge(a)
            u=mix(.74,hem*.96,self.r(0,1)**.8)
            self.comb(self.aim(a,u),self.aim(a+copysign(self.r(.03,.2),a)*(1 if abs(a)<2.4 else -.4),min(hem+.045,u+self.r(.26,.46))),
                self.close(a),n=6,wave=.0022,width=self.r(6,10.5),roll=self.r(-.3,.3))
        self.baby((1.05,1.4),.02,26,down=.16)
        n=len(self.w.objects)
        self.head.cap()
        for ob in self.w.objects[n:]:
            # Press the crown down on to the peak: a flat cap, not a mushroom.
            c=self.w.centers['Head']
            for v in ob.data.vertices:
                p=v.co+c
                h=max(0,p.z-1.655)
                front=ease((.03-p.x)/.12)
                p.z=min(p.z,1.655)+h*mix(.92,.70,front)+.004
                p.y*=1-.07*ease(h/.03)
                p.x=.004+(p.x-.004)*(.985 if p.x>0 else 1.)
                # Wool never sinks below the crown of the head.
                d=(p-self.CENTER).normalized()
                clear=self.on(d,.0065 if ob.name.startswith('Wool') else .005)
                if p.z>1.66 and (p-self.CENTER).dot(d)<(clear-self.CENTER).dot(d):p=clear
                v.co=p-c

    def bob(self,long):
        """A side parting, layers of uneven length and a loose fringe."""
        self.scalp(lift=.0048)
        k=self.k
        side0=1 if k==6 else -1
        y0=-.021*side0
        def root(t,s,down):
            d=self.top(mix(-.058,.052,t),y0+s*.0015)
            return (d*(1-down)+self.aim(s*mix(.95,2.9,t),.9)*down).normalized()
        total=132 if long else 124
        for i in range(total):
            layer=i/total
            s=1 if i%2 else -1
            t=self.r(0,1)
            a=s*(mix(.98,3.05,t**.92)+self.r(-.07,.07))
            if long:
                hem=mix(1.466,1.476,t)+self.r(-.016,.02)+.034*(1-layer)*self.r(0,1)
            else:
                hem=mix(1.519,1.534,t)+self.r(-.009,.012)+.02*layer*self.r(0,1)
            lift=.0072+.0052*layer+self.r(-.0012,.002)
            self.comb(root(t,s,mix(.55,0,ease(layer*1.5))),self.aim(a,1.),(.0024+.0035*layer,lift+.0015,lift+.003*abs(sin(a))),
                drop=1.64-hem,n=10 if long else 8,wave=self.r(.006,.0125) if long else self.r(.0012,.0052),phase=2.6*a+self.r(-.7,.7) if long else None,
                tuck=self.r(-.004,.006) if long else self.r(.004,.019)*(.6 if t<.25 else 1),
                flick=self.r(0,.024) if long else (self.r(.004,.014) if self.r(0,1)<.2 else 0),
                width=self.r(10,17) if long else self.r(9,16),roll=self.r(-.3,.3),thick=.22,body=.95 if long else .90)
        # Curtain layers leave the parting, cross the forehead on a slant and
        # die away beside the cheekbone. Their long flanks draw the edge of
        # the fringe, so no row of cut ends can line up over the brow.
        def curtain(s,count,reach,width,low,lift):
            for i in range(count):
                t=(i+self.r(0,1))/count
                d0=self.top(mix(-.069,-.030,t)+self.r(-.004,.004),y0+s*self.r(0,.003))
                a=s*(mix(1.10,1.34,t)+self.r(-.07,.07))
                self.comb(d0,self.aim(a,1.03+self.r(-.05,.04)),(.0035,lift+.004*t+self.r(-.002,.003),lift*.8+self.r(-.001,.003)),
                    drop=self.r(*reach),n=10,via=V((-low*(1-.55*t)-self.r(0,.10),-s*.10*(1-t),.05+.10*t)),wave=self.r(.0008,.0036),
                    tuck=self.r(-.004,.010),flick=self.r(-.004,.006),width=self.r(*width),roll=self.r(-.3,.3),thick=.2,body=1.)
        curtain(side0,30,(.012,.075) if long else (.008,.062),(6,11),.20,.0105)
        curtain(-side0,18,(.010,.070) if long else (.008,.055),(6,10),.05,.0090)
        # A few loose wisps lie apart from the rest, finer than a pencil line.
        curtain(side0,13,(0,.050),(1.5,3.2),.36,.0085)
        curtain(-side0,7,(0,.040),(1.5,3.0),.17,.0080)
        # Escaped strands catch the light around the outline.
        for _ in range(26):
            s=self.rng.choice((-1,1))
            t=self.r(0,1)
            self.comb(root(t,s,self.r(0,.3)),self.aim(s*mix(.98,3.0,t),1.),(.005,.0145,.0165+self.r(0,.005)),
                drop=1.64-(1.47 if long else 1.522)-self.r(-.012,.05),n=10,wave=self.r(.005,.011),width=self.r(2.6,4.6),thick=.5,far=False)
        self.baby((0,1.0),.03,84)

    def crop(self):
        """Tight curls: hundreds of short coils over a faded edge."""
        self.scalp(lift=.0062,rough=.0009)
        for i in range(520):
            # An even spiral over the crown, thinning below the temple.
            z=1-1.36*(i+.5)/520
            a=i*2.39996323+self.r(-.1,.1)
            u=2*np.arccos(clamp(z,-1,1))/pi
            hem=self.edge(a)
            if u>hem-.03:continue
            fade=ease((hem-u)/.3)
            d=self.aim(a,u)
            turn=self.r(0,tau)
            flat=basis(d)
            base=self.on(d,.0035+.0025*fade)
            size=mix(.0032,.0068,fade)
            ps,ns=[],[]
            for t in steps(4):
                q=turn+t*3.7
                ps.append(base+(flat[0]*cos(q)+flat[1]*sin(q))*size*(.45+.35*t)+d*(size*.85*sin(pi*t*.72)))
                ns.append(d)
            self.lock(ps,ns,mix(5,9,fade),thick=.6,far=i%2==0,body=.6)
        self.baby((0,1.2),.008,70)

    def cut(self):
        [None,self.swept,self.chignon,self.under_cap,lambda:self.bob(True),self.crop,lambda:self.bob(False)][self.k]()
        self.finish()

def relaxed_hands(w,s):
    """A hand at rest: fingers curl further from the index to the little one."""
    size=.92 if w.kind in (2,4,6) else 1.
    slim=.9 if w.kind in (2,4,6) else 1.
    def p(x,y,z):
        # Scale about the wrist, where the hand meets the cuff.
        return V((x*size*.001,s*(200+(y-200)*size)*.001,(856+(z-856)*size)*.001))
    rows=[]
    for z,x,wide,deep,c in [(757,-4,24,9,199),(765,-5,34,13,200),(776,-5,37.5,15.5,201),(788,-4,38,17,201),(800,-4,37,18,200.5),
             (814,-2,33,18.5,200),(827,0,28.5,18,199.5),(840,1,26,18,199),(856,0,26,19,199)]:
        row=[]
        for a in angles(24):
            u,v=power(cos(a),.8),power(sin(a),.84)
            hollow=3.4*bell((z-792)/17)*bell((u-.1)/.55)*(v<0)
            row.append(p(x+wide*slim*u,c+deep*v+hollow-4*u*u+1.8*cos(4*pi*u)*bell((z-772)/13)*(v>0),z+u*5))
        rows.append(row)
    palm=w.grid('Metacarpus',rows,'Skin',True,invert=s>0)
    w.patch('Palm crease',rows[0],'Skin',invert=s>0)
    w.cut(palm,'clay',22,3.,p(-18,186,800))
    w.cut(palm,'crease',8,1.4,[p(-27,188,778),p(-8,184,792),p(20,186,797)])
    for j in range(4):
        x=-31+18.4*j
        w.cut(palm,'ridge',8,1.7,[p(x,219,776),p(.68*x,219,803),p(.45*x,218,818)])
    def digit(name,points,widths,normal):
        centers=[V(q) for q in points]
        ribs=[]
        for i,c in enumerate(centers):
            t=(centers[min(len(centers)-1,i+1)]-centers[max(0,i-1)]).normalized()
            u=V(normal)
            u=(u-t.dot(u)*t).normalized()
            v=t.cross(u)
            r=widths[i]*size*slim*.001
            ribs.append([c+r*(u*.93*power(cos(a),.9)+v*power(sin(a),.9)) for a in angles(10)])
        ob=w.grid(name,ribs,'Skin',True,invert=True)
        w.patch('Finger pad',ribs[-1],'Skin')
        nail=[]
        for i,f in [(-5,.31),(-4,.61),(-3,.66),(-2,.41)]:
            c=centers[i]
            u=ribs[i][0]-c
            v=ribs[i][2]-ribs[i][8]
            nail.append([c+u*(1.042-.22*q*q*f*f)+v*(q*f*.48) for q in (-1,0,1)])
        w.grid('Nail bed',nail,'Nail',invert=True)
        w.cut(ob,'ridge',6,.8,ribs[5][0])
        w.cut(ob,'crease',5,.6,[ribs[5][4],ribs[5][5],ribs[5][6]])
    # Joint angles in degrees at the knuckle, middle and end joints.
    for j,(bones,bend,r) in enumerate([((41,24,17),(13,25,15),9.0),((45,27,18),(19,31,18),9.1),
                                     ((42,25,18),(25,35,20),8.7),((33,19,16),(31,37,21),7.6)]):
        x,y,z=-30+18.2*j,203.5-1.2*abs(j-1.2),781-1.6*abs(j-1.)+(3 if j==3 else 0)
        pts,wide=[(x,y+1,z+9)],[r*1.06]
        angle=0.
        for bone,(length,turn) in enumerate(zip(bones,bend)):
            half=angle+turn*.5*pi/180
            angle+=turn*pi/180
            for t in ((.16,.55,.88) if bone<2 else (.14,.42,.68,.86,.97,1.03)):
                q=half if t<.2 else angle
                pts.append((x-t*length*.055*(1.6-j),y-sin(q)*t*length,z-cos(q)*t*length))
                knuckle=1.04 if t>.8 and bone<2 else .95
                wide.append(r*(1-.075*bone)*(knuckle if bone<2 else (.99,.97,.93,.82,.58,.24)[[.14,.42,.68,.86,.97,1.03].index(t)]))
            x-=length*.055*(1.6-j)
            y-=sin(angle)*length
            z-=cos(angle)*length
        digit('Phalanges',[p(*q) for q in pts],wide,(0,s,0))
    digit('Opposable thumb',[p(*q) for q in [(-13,196,824),(-21,191,812),(-28,187,803),(-35,183,793),(-40,180,784),(-43,177.5,777),
        (-45,175,769),(-45.5,172.5,761),(-45,170.5,754),(-44,169,749),(-43,168,746)]],
        [13.5,15.5,15,12.4,11.2,11.2,10.6,10,8.8,6.6,3.2],(-1,.42*s,0))

def stroke(ob,center,brushes,gain=1.):
    """Replay the workshop's brush recipe on a mesh, without leaving Blender."""
    n=len(ob.data.vertices)
    xyz=np.empty(n*3,'f')
    nor=np.empty(n*3,'f')
    ob.data.vertices.foreach_get('co',xyz)
    xyz=xyz.reshape(-1,3).astype(float)+np.array(center)
    for b in brushes:
        if b['op']=='smooth':continue
        ob.data.vertex_normals.foreach_get('vector',nor)
        path=np.array([b['at']]*2 if 'at' in b else b['curve'],float)
        a,d=path[:-1],np.diff(path,axis=0)
        t=np.clip(((xyz[:,None]-a)*d).sum(2)/np.maximum(1e-12,(d*d).sum(1)),0,1)
        gap=((xyz[:,None]-a-t[:,:,None]*d)**2).sum(2).min(1)/b['radius']**2
        fall=np.clip(1-gap,0,1)**2*b['strength']*gain
        xyz+=nor.reshape(-1,3)*(fall*(-1 if b['op']=='crease' else 1))[:,None]
    ob.data.vertices.foreach_set('co',(xyz-np.array(center)).astype('f').ravel())
    ob.data.update()

SATCHEL=('Canvas body','Flap return','Saddle flap','Rolled edge','Buckle tab','Brass frame','Rivet')

# Hem height, sleeve girth and shoulder inset by resident.
BUILD=[None,(.905,.79,.011),(.800,.80,.018),(.885,.78,.012),(.868,.80,.019),(.955,.77,.010),(.795,.79,.018)]

# Half breadth that a walker's arms leave free, from the front of the body to
# the back: beside the hips, then beside the waist. The swing of the shoulder,
# the sway of the hips and every stride of the street are in these numbers.
SWING=StationLine([(-.24,.094,.119),(-.20,.101,.121),(-.16,.109,.121),(-.12,.120,.122),(-.08,.128,.122),(-.04,.133,.125),
    (0,.134,.126),(.04,.129,.122),(.08,.119,.114),(.12,.106,.108),(.16,.096,.109),(.24,.090,.109)])

def carry(k,z):
    """How far a sleeve stands out from its bone, as an arm hangs from a coat."""
    woman=k in (2,4,6)
    elbow=.026*ease((1.37-z)/.24)
    wrist=.014 if woman else .009
    return mix(wrist,elbow,ease((z-.84)/.20))

def berth(k,x,z):
    """Half breadth of the coat that the arms never touch."""
    hip,waist=SWING(x)
    # A hand rises as it comes forward, so a low hem has more room in front.
    hip+=.013*ease((-.03-x)/.09)*ease((.905-z)/.05)
    if k in (1,3,5):hip,waist=hip+.005,waist+.003
    hip-={2:.011,4:.004}.get(k,0)
    return mix(hip,waist,ease((z-.93)/.08))+carry(k,z)

def tuck(y,limit,sharp=8):
    """Draw a breadth in below the limit, without a crease."""
    return y/(1+(abs(y)/limit)**sharp)**(1/sharp)

def proportion(p):
    """Ease the assembled figure from a mannequin block to a person."""
    w,k=p.w,p.kind
    hem,girth,inset=BUILD[k]
    old=[0,.939,.867,.923,.906,.97,.931][k]
    woman=k in (2,4,6)
    centers=dict(w.centers)
    for side,s in (('L',-1),('R',1)):
        for bone in ('Upper','Fore','Hand'):
            w.centers[bone+side]=centers[bone+side]-V((0,s*inset,0))
        w.pivots['Upper'+side].location.y-=s*inset
    for ob in w.objects:
        part=ob.parent.name
        name=ob.name.split('.')[0]
        # Horn and thread keep their shape where the skirt is let down.
        solid=name in ('Horn button','Inlaid centre','Crossover thread')
        middle=sum((v.co for v in ob.data.vertices),V())/len(ob.data.vertices)+centers[part] if solid else None
        for v in ob.data.vertices:
            x,y,z=middle if solid else v.co+centers[part]
            s=1 if y>0 else -1
            if part.startswith(('Upper','Fore','Hand')):
                a=.199
                if part.startswith('Upper'):
                    # A set-in sleeve: narrow at the biceps, easing into the
                    # armhole, with the shoulder seam on the bone.
                    f=mix(girth,1,.12*ease((z-1.36)/.07))*(1+.04*bell((z-1.13)/.05))
                    f=mix(f,girth*1.03,ease((.90-z)/.05))
                    x=.001+(x-.001)*f
                    y=s*(a+(s*y-a)*f)
                    z-=.006*ease((z-1.38)/.06)*ease((s*y-.2)/.04)+.009*ease((z-1.35)/.07)
                if part=='HandR' and not woman:
                    # Arch over the espresso handle that these three carry.
                    y+=.0036*ease((z-.735)/.03)*ease((.845-z)/.03)
                y-=s*inset
                if part.startswith('Upper'):y+=s*carry(k,z)
                # The wrist follows its cuff. Palm and fingers stay on the bone,
                # where they meet a table top or the handle of a cup.
                elif woman:y+=s*.008*ease((z-.772)/.06)
            elif part.startswith('Thigh') and z>.13:
                # Straight-cut trousers, with the ease taken out of the calf and knee.
                f=mix(1,mix(.89,1,ease((z-.56)/.2)),ease((z-.13)/.06))
                x*=f
                y=s*(.099+(s*y-.099)*f)
                # Slim hips, hidden by the skirt, run down into the thigh.
                y=mix(y,tuck(y,mix(.150,berth(k,x,z)-.008,ease((z-hem+.10)/.08))),ease((z-.50)/.22))
            elif part in ('Hips','Spine','Chest','Neck'):
                y*=1-(inset/.199+(.035 if woman else 0))*ease((z-1.20)/.16)*(1-ease((z-1.46)/.05))
                if part=='Hips' and z<1.0 and not name.startswith(('Canvas','Saddle','Flap return','Buckle','Brass','Rivet','Rolled')):
                    t=(1.0-z)/(1.0-old)
                    z=1.0-t*(1.0-hem)
                    # The skirt of a longer coat clears the thigh at a stride.
                    flare=max(0,t)*(old-hem)
                    x+=(x-.004)*flare*.55
                    y+=y*flare*.24
                if name in SATCHEL and k in (2,4) and x>.06 and y>0 and z<1.12:y-=.022
                elif part!='Neck':y=mix(y,tuck(y,berth(k,x,z)-.007),1-ease((z-1.12)/.15))
            v.co=(V((x,y,z))+v.co+centers[part]-middle if solid else V((x,y,z)))-w.centers[part]
        ob.data.update()
    bpy.context.view_layer.update()

# Half breadth of the lower head, from the point of the chin to the ears.
JAW=StationLine([(1.486,.007),(1.489,.0165),(1.494,.0255),(1.501,.0330),(1.51,.0402),(1.521,.0470),(1.534,.0534),
    (1.549,.0598),(1.566,.0665),(1.585,.0733),(1.601,.0757)])
# Projection of the nose past the cheeks and half width of its ridge.
NOSE=StationLine([(1.5475,0,.0080),(1.5505,.0030,.0082),(1.5535,.0112,.0078),(1.557,.0190,.0082),(1.561,.0232,.0084),
    (1.565,.0234,.0082),(1.571,.0200,.0078),(1.580,.0163,.0078),(1.594,.0125,.0080),(1.611,.008,.010)])

def likeness(Visage):
    """Lower face, lips and brows modelled in one skin over the workshop skull."""
    class Likeness(Visage):
        def __init__(self,person):
            super().__init__(person)
            person.likeness=self
            hair=person.palette['Hair']
            tones={'Hair shade':.70,'Undercoat':.62,'Hair mid':1.13,'Hair sun':1.0 if self.k==1 else 1.36}
            for name,gain in tones.items():
                color=tuple(min(1,c*gain) for c in linear(hair))
                self.w.coats[name]=(color,*self.w.coats[name][1:])
            k=self.k
            self.full=[0,.96,.92,.86,1.14,1.16,1.10][k]
            self.crow=[0,.12,.62,.62,.10,.18,.32][k]
            self.chin_drop=[0,1.12,.86,1.10,.84,1.05,.90][k]

        def hair(self):
            self.groom=Groom(self)
            self.groom.cut()

        def breadth_at(self,z):
            old=super().form(z)[2]
            wide=JAW(z)[0]*self.breadth
            wide*=mix(.45+.55*self.chin,1,ease((z-1.511)/.062))
            wide+=(-.0012 if self.woman else .0022)*bell((z-1.525)/.017)
            # Temples draw in behind the outer end of the brow.
            return mix(wide,old*(1-.045*bell((z-1.638)/.024)),ease((z-1.588)/.012))

        def lip(self,y,z):
            """Height over the parting line, both lip heights and the taper."""
            a=abs(y)
            half=self.lips*(1.0 if self.woman else .97)
            t=a/half
            parting=self.mouth+.0010*t*t-.0007*bell(t/.2)+(.0006 if self.woman else .0001)*t*t*t
            w=max(0.,1-t*t)
            bow=1+.13*bell((t-.21)/.13)-.13*bell(t/.10)
            upper=(.0078 if self.woman else .0072)*self.full*max(0.,1-t**1.7)**.85*bow
            lower=(.0094 if self.woman else .0092)*self.full*w**.72
            return z-parting,upper,lower,w,t

        def relief(self,y,z):
            """Forward relief of the lower face in millimetres."""
            a=abs(y);n=self.nostrils;age=self.crow
            d,upper,lower,w,t=self.lip(y,z)
            q=3.3*bell(a/.027)*bell((z-1.537)/.0165)
            # The roll of each lip, the seam between them and the corners.
            soft=w**.55
            if d>=0:
                v=d/max(upper,.0012)
                q+=2.5*soft*max(0.,1-(v-.36)**2/.41)+.34*soft*bell((v-1)/.2)
            else:
                v=-d/max(lower,.0012)
                q+=3.3*soft*max(0.,1-(v-.44)**2/.33)
            q-=1.75*w**.4*bell(d/.00105)
            q-=.95*bell((t-1.04)/.13)*bell(d/.0034)
            column=ease((z-1.5385)/.0035)*ease((1.5525-z)/.003)
            q+=column*(.55*bell((a-.0054)/.0021)-.85*bell(a/.0031))
            q-=2.5*bell(a/.021)*bell((z-self.mouth+.0162)/.0050)
            q+=3.1*self.chin_drop*bell(a/(.0150 if self.woman else .0185))*bell((z-1.5065)/.0098)
            # Cheek over the hollow, and a fold no deeper than the wearer's age.
            q+=(3.7 if self.woman else 3.0)*bell((a-.041)/.0175)*bell((z-1.575)/.0155)
            q-=(.7 if self.woman else 1.9)*bell((a-.048)/.0135)*bell((z-1.547)/.0145)
            f=clamp((1.5585-z)/.030)
            fold=.0156*n+.0128*f**.8
            fade=ease(f/.12)*ease((1-f)/.45)
            q-=(.30+1.25*age)*fade*bell((a-fold)/.0030)
            q+=(.45+.55*age)*fade*bell((a-fold-.0068)/.0055)
            # Bridge, ball of the nose and wings behind a soft crease.
            height,r=NOSE(z)
            q+=1000*height*self.nose*exp(-abs(y/(r*mix(1,n,.6)))**2.3)
            q+=7.2*bell((a-.0109*n)/.0046)*bell((z-1.5562)/.0056)
            q-=1.1*bell((a-.0172*n)/.0023)*bell((z-1.5570)/.0055)
            q+=1.1*bell(a/.0062)*bell((z-1.5625)/.0052)
            return q

        def front(self,y,z):
            old=super().front(y,z)
            w=ease((1.5935-z)/.026)
            if w<=0:return old
            # Close the step under the lids over the whole height of the cheek.
            step=super().front(y,1.5935)-self.lower(y,1.5935) if z>1.562 else 0
            return mix(old,self.lower(y,z)+step*ease((z-1.562)/.0315),w)

        def lower(self,y,z):
            f,b,_=super().form(z)
            s=clamp(abs(y)/self.breadth_at(z))
            return mix(f,mix(f,b,.487),1-sqrt(max(0.,1-s**2.05)))-.001*self.relief(y,z)

        def skull(self):
            w=self.w
            from vehicle_portrait import SKULL
            # Millimetre rings across the lips, wings and nostrils.
            heights=[1.486,1.4875,1.489,1.4915,1.494,1.4975,1.501,1.505,1.509,1.513,1.517]
            for n,a,b in ((21,1.520,1.5455),(16,1.5468,1.5690),(22,1.5716,1.636)):heights+=steps(n,a,b)
            heights=sorted({round(z,6) for z in heights+[z for z in SKULL.x if z>1.712]+steps(12,1.642,1.708)})
            outline=[pi/2*(.60*t+.40*t**3) for t in steps(72,-1,1)]+[pi*.5+i*pi/20 for i in range(1,20)]
            rows=[]
            for z in heights:
                f,b,_=super().form(z)
                wide=self.breadth_at(z)
                row=[]
                for a in outline:
                    y=wide*sin(a)
                    # Rings follow the closed mouth from corner to corner.
                    zz=z+(z-self.mouth-self.lip(y,z)[0])*bell((z-self.mouth)/.011)*ease((1.15-abs(y)/self.lips)/.3)
                    x=self.front(y,zz) if cos(a)>-1e-5 else mix(f,b,.487)-(b-f)*.513*cos(a)
                    if zz>1.621:zz=1.621+self.zscale*(zz-1.621)
                    zz+=.0055*ease((abs(y)-.028)/.032)*bell((z-1.512)/.02)
                    row.append((x,y,zz))
                rows.append(row)
            skull=w.grid('Facial planes',rows,'Skin',True)
            w.patch('Under chin',rows[0],'Skin')
            w.patch('Crown',rows[-1],'Skin',invert=True)
            for s in (-1,1):
                def draw(op,r,amount,coords):
                    w.cut(skull,op,r,amount,[self.p(s*a/1000,b/1000) for a,b in coords])
                draw('clay',13,1.14 if not self.woman else .65,[(13,1617),(26,1619),(41,1618),(51,1614)])
                draw('crease',9,.93,[(11,1615),(21,1613),(35,1612),(47,1611)])
                if self.age>.42:
                    for j in range(3):
                        draw('crease',5,.40*self.age,[(3,1627+6*j),(17,1629+6*j),(31,1628+6*j),(40,1627+6*j)])
                self.ear(s)
                rim=[self.p(s*(.0079*self.nostrils+.0034*cos(a)),1.5532+.0013*sin(a)+.0005*cos(a),.00045) for a in angles(16)]
                w.patch('Naris',rim,'Canal',self.p(s*.0079*self.nostrils,1.5532,.0003),invert=s>0)

        def ear(self,s):
            # Smaller, set in towards the skull and raked back a little.
            start=len(self.w.objects)
            super().ear(s)
            c=self.w.centers['Head']
            root=self.breadth*.0725
            for ob in self.w.objects[start:]:
                for v in ob.data.vertices:
                    q=v.co+c
                    x,h=.002+(q.x-.002)*.86,1.590+(q.z-1.590)*.84
                    v.co=V((x+.10*(h-1.590),s*(root+(s*q.y-self.breadth*.0755)*.74),h))-c
                ob.data.update()

        def lips_shape(self):
            # The portrait's lips belong to the skin. Its street proxy keeps
            # a pair of coloured planes in their place.
            super().lips_shape()
            self.discard('Cupid line')

        def eye(self,s):
            super().eye(s)
            self.discard('Orbital rim','Smile crease','Brow hair')

        def discard(self,*names):
            for ob in [o for o in self.w.objects if o.name.split('.')[0] in names]:
                self.w.objects.remove(ob)
                bpy.data.objects.remove(ob,do_unlink=True)

        def arch(self,t):
            """Brow line from its head to its tail, and the depth of hair on it."""
            z=1.6118+(.0016 if self.woman else -.0004)+.0022*ease(t/.4)+.0046*sin(pi*t**.86)-.0034*t*t
            return .0135+.0385*t,z,(.0026 if self.woman else .0034)*ease((t+.10)/.24)*(1-.80*ease((t-.36)/.64))

        def brows(self):
            """Single hairs, rising at the bridge and lying down to the temple."""
            w=self.w
            w.bind('08  |  Head','Head')
            rng=Random(511*self.k)
            c=w.centers['Head']
            face=bpy.data.objects[self.face]
            tree=BVHTree.FromPolygons([v.co+c for v in face.data.vertices],[list(f.vertices) for f in face.data.polygons])
            def seat(y,z,lift):
                hit=tree.ray_cast(V((-.2,y,z)),V((1,0,0)))[0]
                return V((hit.x-lift,y,z))
            count=64 if self.woman else 84
            bins=defaultdict(lambda:([],[]))
            for s in (-1,1):
                for i in range(count):
                    t=clamp((i+rng.random())/count)
                    y,z,deep=self.arch(t)
                    z+=deep*rng.uniform(-.95,.80)
                    lean=mix(.88,-.10,ease(t/.5))+rng.uniform(-.2,.2)-(z-self.arch(t)[1])*60
                    reach=rng.uniform(.0050,.0078)*(.74+.26*ease(t/.25))*(1-.25*t)
                    ps=[seat(s*(y+reach*u*cos(lean)),z+reach*u*sin(lean)-.0011*u*u,.0002+.0008*sin(pi*(.15+.75*u))) for u in steps(3)]
                    side=V((0,-sin(lean)*s,cos(lean)))
                    verts,faces=bins[('Hair shade','Hair shade','Hair')[i%3]]
                    base=len(verts)
                    for p,f in zip(ps,(.75,1,.7,.12)):
                        half=side*(.00033*f*(.85 if self.woman else 1))
                        verts.extend((p-half,p+half))
                    faces.extend((base+2*j,base+2*j+1,base+2*j+3,base+2*j+2) for j in range(3))
            for tone,(verts,faces) in sorted(bins.items()):
                ob=w.mesh('Brow strands',verts,faces,tone)
                chart=ob.data.uv_layers.new(name='Comb')
                for loop in ob.data.loops:chart.data[loop.index].uv=(.3+.02*(loop.vertex_index//8%9),.2+.18*(loop.vertex_index%8//2))
    return Likeness

# Construction seams read as relief in the garment's own cloth.
SEAMS={'Hem stitch':.55,'Princess seam':.5,'Waist dart':.45,'Yoke':.5,'Centre back':.5,'Flap edge':.55,'Placket stitch':.45,
    'Pick stitch':.5,'Double needle stitch':.5,'Lapel roll':.7,'Collar piping':.6,'Wool fell':.55,'Knitted seam':.6}
# Pieces laid on the body of the coat. They ride on its sculpted folds.
LAID=('Overlapping front','Placket stitch','Bellows pocket','Double needle stitch','Pocket pleat','Pointed pocket flap','Flap edge',
    'Horn button','Inlaid centre','Crossover thread','Inset pullover','Notched lapel','Pick stitch','Lapel roll','Folded pointed collar',
    'Collar piping','Slant welt','Princess seam','Yoke','Centre back','Waist dart','Zip tape','Zip teeth','Belt','Binding',
    'Belt carrier','Belt buckle','Tongue','Hem stitch','Turned hem','Rib knit waistband')

def atelier(Workshop):
    class Atelier(Workshop):
        def mesh(self,name,pts,faces,mat,**kw):
            # Sleeves hang from the pattern smooth; drape() gathers them.
            detail=self.detail
            if self.pattern and self.part.startswith('Upper'):self.detail=False
            try:return super().mesh(name,pts,faces,mat,**kw)
            finally:self.detail=detail

        def line(self,name,ps,m,r=.0012,n=4,loop=False):
            if name=='Welt lip':return
            gain=SEAMS.get(name)
            if gain:
                r=[q*gain for q in r] if isinstance(r,(list,tuple)) else r*gain
                m='Coat'
            return super().line(name,ps,m,r,n,loop)

        def strap(self,name,points,across,mat,width=.012,h=.0035,n=8):
            if name=='Slant welt':
                # Patch pockets already cover the hips of the field jacket.
                if self.kind==3:return
                mat,width,h='Coat',.0062,.0022
                points=[V(q)+V((.0045,0,0)) for q in points]
            return super().strap(name,points,across,mat,width,h,n)
    return Atelier

def swell(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)

def between(a,axis,closed,round_=1.):
    """Double the stations of a lofted piece along one axis, on a spline."""
    a=np.moveaxis(a,axis,0)
    n=len(a)
    k=np.arange(n)
    at=(lambda i:a[i%n]) if closed else (lambda i:a[np.clip(i,0,n-1)])
    chord=(at(k)+at(k+1))/2
    middle=chord+round_*(chord-(at(k-1)+at(k+2))/2)/8
    out=np.empty((2*n,*a.shape[1:]))
    out[::2],out[1::2]=a,middle
    return np.moveaxis(out if closed else out[:-1],0,axis)

def outward(grid):
    """Unit normals of a tube of rings, away from the limb inside."""
    n=np.cross(np.roll(grid,-1,1)-np.roll(grid,1,1),np.gradient(grid,axis=0))
    n/=np.maximum(1e-9,np.linalg.norm(n,axis=2,keepdims=True))
    return n*np.sign(np.mean(np.sum(n*(grid-grid.mean(1,keepdims=True)),axis=2)))

def flex(rig,key,xyz,joints,center,angle):
    """Bend points with the walker's own two-joint skin, and straighten them."""
    shape=xyz.shape
    xyz=xyz.reshape(-1,3)
    ids=rig.weights(key,xyz[:,2],xyz[:,1])
    below=[rig.names.index(j) for j in joints]
    t=np.where(np.isin(ids[:,0],below),1-ids[:,2],0)+np.where(np.isin(ids[:,1],below),ids[:,2],0)
    c,s=cos(angle),sin(angle)
    turn=np.eye(3)+t[:,None,None]*(np.array([[c,0,s],[0,1,0],[-s,0,c]])-np.eye(3))
    o=np.array(center)
    back=np.linalg.inv(turn)
    def through(m):return lambda p:(np.einsum('nij,nj->ni',m,p.reshape(-1,3)-o)+o).reshape(shape)
    return through(turn),through(back)

# Raise this whenever settle() itself changes.
FALL=1

def settle(seed,skin,start,goal,long,wide,hold,room,fall=(0,0,-1),bend=.16,steps_=130,passes=9):
    """Let a tube of cloth, cut longer and wider than the limb, come to rest.

    skin is the smooth tube the cloth was drafted on. start and goal are the
    same tube before and after the joint bends. The cloth cannot stretch, so
    the surplus has to buckle: folds gather where the sleeve or the leg has
    ease and run away along the pull. hold keeps the sewn edges in place and
    room is how far a fold may stand off the limb.
    """
    R,C=skin.shape[:2]
    # The same cut always falls the same way. Settle it once per recipe.
    recipe=(FALL,seed,bend,steps_,passes,fall)
    key=sha1(repr(recipe).encode()+b''.join(np.ascontiguousarray(q,dtype='f').tobytes() for q in (skin,start,goal,long,wide,hold,room)))
    shelf=PROJECT/'qa/tmp/baku-chars/residents'/('drape-'+key.hexdigest()[:20]+'.npy')
    if shelf.exists():return np.load(shelf)
    ids=np.arange(R*C).reshape(R,C)
    right=np.roll(ids,-1,1)
    size=lambda a,b:np.linalg.norm(skin.reshape(-1,3)[a]-skin.reshape(-1,3)[b],axis=1)
    long,wide=np.broadcast_to(long,(R,C)),np.broadcast_to(wide,(R,C))
    warp=size(ids[:-1].ravel(),ids[1:].ravel()).reshape(R-1,C)*(1+(long[:-1]+long[1:])/2)
    weft=size(ids.ravel(),right.ravel()).reshape(R,C)*(1+(wide+np.roll(wide,-1,1))/2)
    groups=[]
    def tie(a,b,length,stiff):groups.append((a.ravel(),b.ravel(),length.ravel().astype('f'),stiff))
    for o in (0,1):
        tie(ids[:-1][o::2],ids[1:][o::2],warp[o::2],1.)
        tie(ids[:,o::2],right[:,o::2],weft[:,o::2],.9)
        cross=np.sqrt(warp**2+((weft[:-1]+weft[1:])/2)**2)
        tie(ids[:-1][o::2],right[1:][o::2],cross[o::2],.24)
        tie(right[:-1][o::2],ids[1:][o::2],cross[o::2],.24)
    for o in range(4):
        # Stiffness of the cloth itself sets the breadth of a fold.
        if o<2:
            for q in (0,2):
                a=np.arange(o+q,R-2,4)
                tie(ids[a],ids[a+2],(warp[a]+warp[a+1]),bend)
        a=np.arange(o,C,4)
        tie(ids[:,a],ids[:,(a+2)%C],(weft[:,a]+weft[:,(a+1)%C]),bend*.6)
    rng=np.random.default_rng(seed)
    noise=rng.normal(size=(R,C))
    for _ in range(5):
        noise=(np.roll(noise,1,1)+np.roll(noise,-1,1)+2*noise)/4
        noise[1:-1]=(noise[:-2]+noise[2:]+2*noise[1:-1])/4
    noise/=noise.std()
    x=(start+outward(start)*(.0015+.0011*noise)[:,:,None]).reshape(-1,3).astype('f')
    a0,a1=start.reshape(-1,3).astype('f'),goal.reshape(-1,3).astype('f')
    keep=np.broadcast_to(hold,(R,C)).ravel().astype('f')
    free=(1-keep)[:,None]
    room=np.broadcast_to(room,(R,C)).ravel().astype('f')
    inverse=1.-.999*keep
    pull=np.array(fall,'f')*2.1e-5
    old=x.copy()
    for step in range(steps_):
        t=float(ease(step/(steps_*.5)))
        body=(start+(goal-start)*t)
        away=outward(body).reshape(-1,3).astype('f')
        body=body.reshape(-1,3).astype('f')
        move=(x-old)*.93
        old=x.copy()
        x=x+(move+pull)*free
        for _ in range(passes):
            for a,b,length,stiff in groups:
                d=x[b]-x[a]
                n=np.sqrt(np.einsum('ij,ij->i',d,d))
                wa,wb=inverse[a],inverse[b]
                q=(stiff*(n-length)/np.maximum(1e-7,n*(wa+wb)))[:,None]*d
                x[a]+=q*wa[:,None]
                x[b]-=q*wb[:,None]
            off=np.einsum('ij,ij->i',x-body,away)
            x+=((np.maximum(off,-.0035)-off)+(np.minimum(off,room)-np.maximum(off,-.0035)).clip(max=0)*.5)[:,None]*away
            x+=(body-x)*(keep*keep)[:,None]
    np.save(shelf,x.reshape(R,C,3).astype(float))
    return np.load(shelf)

def recut(p,ob,rows,flags=None):
    """Put finer rings in place of the drafted ones, keeping the face pattern."""
    n,m=rows.shape[:2]
    soft=rows.copy()
    for _ in range(14):
        soft=(np.roll(soft,1,1)+np.roll(soft,-1,1)+2*soft)/4
        soft[1:-1]=(soft[:-2]+soft[2:]+2*soft[1:-1])/4
    p.folds[ob.name]=np.sum((soft-rows)*outward(rows),axis=2).ravel()
    geo=bpy.data.meshes.new(ob.data.name)
    flip=p.w.recut_flip
    faces=[]
    for j in range(n-1):
        for i in range(m if flags is None else flags[j]):
            q=(i+1)%m
            f=(j*m+i,(j+1)*m+i,(j+1)*m+q,j*m+q)
            faces.append(f[::-1] if flip else f)
    geo.from_pydata((rows.reshape(-1,3)-np.array(p.w.centers[ob.parent.name])).tolist(),[],faces)
    geo.materials.append(ob.data.materials[0])
    geo.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
    geo.update()
    old,ob.data=ob.data,geo
    bpy.data.meshes.remove(old)

def rings(p,ob,n):
    xyz=np.empty(len(ob.data.vertices)*3,'f')
    ob.data.vertices.foreach_get('co',xyz)
    # Every loft starts with the face (0, n, n+1, 1), or its reverse.
    p.w.recut_flip=ob.data.polygons[0].vertices[0]!=0
    return xyz.reshape(-1,n,3).astype(float)+np.array(p.w.centers[ob.parent.name])

def hump(v,center,width):
    return np.exp(-((v-center)/width)**2)

# Weight of the cloth by resident: wool, gabardine, waxed cotton, wool,
# poplin blouson, boiled wool. Ease in the sleeve, stiffness of its folds.
CLOTH=[None,(.75,.30),(.85,.34),(1.05,.26),(.80,.36),(1.15,.22),(.95,.32)]

def drape(p):
    """Cut sleeves, coat and trousers with ease and let them settle."""
    w,k,rig=p.w,p.kind,p.skeleton
    p.folds={}
    ease_,body=CLOTH[k]
    # The old seam followed the uncreased pattern and stood off the cloth.
    p.likeness.discard('Sleeve seam','Hem stitch')
    for ob in [o for o in w.objects if o.name.startswith('Sleeve')]:
        part=ob.parent.name
        side=part[-1]
        skin=between(between(rings(p,ob,22),1,True),0,False)
        z=skin[:,:,2]
        go,back=flex(rig,part,skin,('Fore'+side,'Hand'+side),w.centers['Fore'+side],.62)
        long=ease_*(.022+.075*hump(z,1.125,.075)+.066*hump(z,.945,.045)+.030*hump(z,1.29,.06))
        hold=np.maximum(swell((z-1.375)/.05),swell((.899-z)/.012))
        x=settle(100*k+(side=='R'),skin,skin,go(skin),long,.030,hold,.016,bend=body)
        recut(p,ob,back(x))
    for ob in [o for o in w.objects if o.name.startswith('Straight leg')]:
        part=ob.parent.name
        side=part[-1]
        rows=rings(p,ob,24)
        count=np.zeros(len(rows),int)
        for f in ob.data.polygons:count[min(f.vertices)//24]+=1
        flags=np.repeat(count[:-1],2)*2
        # Only the outer half continues over the seat. Keep that part as cut.
        half=np.repeat(count==12,2)[:-1]
        fine=between(rows,1,True)
        chord=between(rows,1,True,0.)
        fine=np.where((rows[:,:,2].mean(1)>.74)[:,None,None],chord,fine)
        fine=between(fine,0,False)
        tube=int(np.argmax(half)) if half.any() else len(fine)
        skin=fine[:tube]
        z=skin[:,:,2]
        go,back=flex(rig,part,skin,('Calf'+side,'Foot'+side),w.centers['Calf'+side],-.60)
        long=.012+.052*hump(z,.505,.075)+.105*hump(z,.185,.055)+.018*hump(z,.33,.08)
        hold=np.maximum(swell((z-.66)/.08),swell((z.min()+.012-z)/.01))
        x=settle(100*k+7+(side=='R'),skin,skin,go(skin),long,.022,hold,.014,bend=.30)
        fine[:tube]=back(x)
        recut(p,ob,fine,flags)
    def firmness(skin,holders):
        """How far straps, belts and buttons pin the cloth below them."""
        hold=np.zeros(len(skin.reshape(-1,3)))
        for ob in w.objects:
            reach,firm=holders.get(ob.name.split('.')[0],(0,0))
            if not reach:continue
            q=np.array([v.co for v in ob.data.vertices])+np.array(w.centers[ob.parent.name])
            d=np.sqrt(((skin.reshape(-1,1,3)-q[None])**2).sum(2).min(1))
            hold=np.maximum(hold,firm*(1-swell((d-reach)/.022)))
        return hold.reshape(skin.shape[:2])
    for ob in [o for o in w.objects if o.name.startswith('Folded cashmere')]:
        # The free edge runs in one sweep. The turns above it stay soft.
        p.likeness.discard('Framed selvedge')
        rows=rings(p,ob,54)
        for j in range(8):
            for _ in range(int(26*(1-j/8)**2)):rows[j]=(np.roll(rows[j],1,0)+np.roll(rows[j],-1,0)+2*rows[j])/4
        # Draw the wide wrap in from the point of the shoulder.
        far=np.maximum(0,np.abs(rows[:,:,1])-.092)
        rows[:,:,1]-=np.sign(rows[:,:,1])*far*.62
        skin=between(between(rows,1,True),0,False)
        t=np.linspace(0,1,len(skin))[:,None]
        hold=np.maximum(np.maximum(swell((t-.86)/.1),.25*swell((.06-t)/.05)),firmness(skin,{'Cross-body strap':(.018,.95)}))
        x=settle(100*k+53,skin,skin,skin,.062,.035,hold,.011,bend=.26,steps_=80,passes=7)
        recut(p,ob,x)
    shell=bpy.data.objects['Shell | back and fronts']
    rows=rings(p,shell,40)
    skin=between(rows,1,True)
    if len(rows)<60:skin=between(skin,0,False)
    z=skin[:,:,2]
    hem=z.min()
    round_=np.arctan2(skin[:,:,1],.004-skin[:,:,0])
    # Buttons, straps and belts hold the cloth down. It gathers beside them.
    pressed=firmness(skin,{'Cross-body strap':(.016,.92),'Padded shoulder':(.026,.92),'Belt':(.012,.92),'Rib knit waistband':(.010,.92),
        'Horn button':(.016,.92),'Zip tape':(.010,.92),'Bellows pocket':(.012,.35),'Pointed pocket flap':(.012,.35),'Notched lapel':(.016,.5),'Slant welt':(.008,.75)})
    hold=np.maximum(np.maximum(swell((z-1.335)/.07),pressed),.55*np.exp(-(round_/.10)**2))
    # A walker's shoulders turn against the hips, which draws the coat into
    # slanting folds. Twist, settle, and take the twist out again.
    turn=.15*swell((1.36-z)/.36)
    def twist(q,t):
        c,s=np.cos(t),np.sin(t)
        x,y=q[:,:,0]-.004,q[:,:,1]
        return np.stack([.004+c*x-s*y,s*x+c*y,q[:,:,2]],axis=2)
    skirt=swell((1.05-z)/.12)
    side=np.abs(np.sin(round_))
    long=ease_*(.010+.050*hump(z,1.10,.055)*(.35+.65*side)+.016*hump(z,1.23,.06))
    wide=.012+.052*skirt+.014*hump(z,1.10,.07)
    if k==5:long=long+.075*hump(z,hem+.085,.045)
    x=settle(100*k+31,skin,skin,twist(skin,turn),long,wide,hold,.013+.019*skirt,bend=body*1.2,steps_=100,passes=8)
    x=twist(x,-turn)
    # An arm that brushes past flattens the folds at the side.
    for q in x.reshape(-1,3):
        side=1-ease((q[2]-1.12)/.12)
        if side:q[1]=mix(q[1],tuck(q[1],berth(k,q[0],q[2])-.002,14),side)
    recut(p,shell,x)
    ride(w,skin.reshape(-1,3),(x-skin).reshape(-1,3))
    armholes(p,shell)
    stitch(p,shell)
    over(p,shell)

def armholes(p,shell):
    """Ease the crown of each sleeve into the shoulder with a rounded seam."""
    w=p.w
    def cloth(ob):
        c=w.centers[ob.parent.name]
        return [v.co+c for v in ob.data.vertices],[tuple(f.vertices) for f in ob.data.polygons]
    body,panels=cloth(shell)
    coat=BVHTree.FromPolygons(body,panels)
    lift=[V() for _ in body]
    def fillet(points,tree,height,reach=.046):
        moves=[]
        for q in points:
            m=V()
            t=ease((q.z-1.27)/.09)
            if t>0:
                hit,n,_,d=tree.find_nearest(q,reach)
                if hit is not None:
                    d=max(0.,(q-hit).dot(n))
                    if d<reach:m=n*(height*t*(1-d/reach)**2)
            moves.append(m)
        return moves
    for ob in [o for o in w.objects if o.name.startswith('Sleeve')]:
        arm,faces=cloth(ob)
        tree=BVHTree.FromPolygons(arm,faces)
        lift=[a if a.length>b.length else b for a,b in zip(lift,fillet(body,tree,.0055))]
        for v,m in zip(ob.data.vertices,fillet(arm,coat,.0105)):v.co+=m
        ob.data.update()
    for v,m in zip(shell.data.vertices,lift):v.co+=m
    shell.data.update()

def over(p,shell):
    """Keep the scarf outside the coat, and the hem facing inside it."""
    w=p.w
    def solid(ob):
        c=w.centers[ob.parent.name]
        return BVHTree.FromPolygons([v.co+c for v in ob.data.vertices],[tuple(f.vertices) for f in ob.data.polygons])
    coat=solid(shell)
    hem=min(v.co.z for v in shell.data.vertices)+w.centers[shell.parent.name].z
    strap=[solid(o) for o in w.objects if o.name.startswith('Cross-body strap')]
    for ob in w.objects:
        c=w.centers[ob.parent.name]
        # Trousers under the skirt keep clear of it when the thigh swings.
        gap=.0085 if ob.name.startswith('Turned hem') else .022 if ob.name.startswith('Straight leg') else 0
        if gap:
            for v in ob.data.vertices:
                q,n,_,_=coat.find_nearest(v.co+c,.05)
                if q is None:continue
                depth=(v.co+c-q).dot(n)
                under=1. if gap<.01 else ease((v.co.z+c.z-hem+.045)/.055)
                if depth>-gap:v.co-=n*(depth+gap)*under
            ob.data.update()
        if not ob.name.startswith('Folded cashmere'):continue
        near=defaultdict(set)
        for f in ob.data.polygons:
            for i in f.vertices:near[i].update(f.vertices)
        free=[not any(t.find_nearest(v.co+c,.014)[0] for t in strap) for v in ob.data.vertices]
        # Spread the push over the neighbouring cloth, so no fold is torn.
        # Each round is tighter, until no edge is left under the coat.
        for spread in (10,8,6,4,2,1,0,0):
            lift=[]
            for v,loose in zip(ob.data.vertices,free):
                q,n,_,_=coat.find_nearest(v.co+c,.03)
                m=V()
                if loose and q is not None:m=n*ease((1.492-q.z)/.03)*min(.011,max(0.,.005-(v.co+c-q).dot(n)))
                lift.append(m)
            for _ in range(spread):
                lift=[sum((lift[j] for j in near[i]),V())/max(1,len(near[i])) for i in range(len(lift))]
            for v,m in zip(ob.data.vertices,lift):v.co+=m
        ob.data.update()

def stitch(p,shell):
    """Seat the thread of the construction seams in the settled cloth."""
    w=p.w
    c=w.centers[shell.parent.name]
    tree=BVHTree.FromPolygons([v.co+c for v in shell.data.vertices],[tuple(f.vertices) for f in shell.data.polygons])
    for ob in w.objects:
        name=ob.name.split('.')[0]
        n={'Princess seam':4,'Waist dart':4,'Yoke':4,'Centre back':4,'Slant welt':8}.get(name)
        if not n:continue
        o=w.centers[ob.parent.name]
        vs=list(ob.data.vertices)
        for i in range(0,len(vs)-n+1,n):
            ring=vs[i:i+n]
            middle=sum((v.co for v in ring),V())/n+o
            q,normal,_,_=tree.find_nearest(middle)
            move=q+normal*(.0007 if n==8 else .00015)-middle
            for v in ring:v.co+=move
        ob.data.update()

def ride(w,before,moved):
    """Carry the laid pieces along with the folds under them."""
    tree=KDTree(len(before))
    for i,q in enumerate(before):tree.insert(q,i)
    tree.balance()
    moved=[V(q) for q in moved]
    for ob in w.objects:
        if ob.name.split('.')[0] not in LAID:continue
        o=w.centers[ob.parent.name]
        for v in ob.data.vertices:
            near=tree.find_n(v.co+o,7)
            total=sum(1/(.006+d) for _,_,d in near)
            v.co+=sum((moved[i]/(.006+d) for _,i,d in near),V())/total
        ob.data.update()

def neckline(p):
    """Draw knitted necks in to the throat and lay the coat open behind them."""
    k=p.kind
    opening=[0,1.291,1.18,1.286,1.174,None,1.231][k]
    rib=('Harrington rib','Zip facing','Zip edging','Collar welt','Collar return','Knitted seam')
    for ob in p.w.objects:
        name=ob.name.split('.')[0]
        if k==1 and name in ('Stand','Rolled neck binding'):
            # One pale jersey, from the opening of the coat to the throat.
            ob.data.materials[0]=p.w.materials['Shirt']
        c=p.w.centers[ob.parent.name]
        for v in ob.data.vertices:
            q=v.co+c
            if k in (1,3) and name in ('Stand','Rolled neck binding','Inner stand'):
                r=sqrt((q.x-.001)**2+q.y**2)
                if r>.055:
                    # The hem of the stand sinks inside the coat all round.
                    f=max(.0575,r*(.85-.10*ease((q.z-1.445)/.04)))/r
                    q=V((.001+(q.x-.001)*f+.003*ease((q.z-1.44)/.04),q.y*f,q.z))
            elif k==5 and name in rib:
                f=1-.30*ease((1.490-q.z)/.030)*ease((abs(q.y)-.010)/.03)
                q=V((.002+(q.x-.002)*f,q.y*f,q.z))
            elif name in ('Folded pointed collar','Collar piping'):
                q.x-=.0045
            elif opening and name=='Shell | back and fronts' and q.x<-.01 and q.z>opening:
                # Fold the hidden front edge away under the lapel.
                t=clamp((q.z-opening)/(1.48-opening))
                q.x+=.016*ease((.004+.054*ease(.923*t)-abs(q.y))/.010)*ease((q.z-opening)/.03)
            v.co=q-c
        ob.data.update()

def hidden(p,face):
    """Drop the part of the skull that lies well under the hair."""
    groom=p.likeness.groom
    c=p.w.centers['Head']
    bm=bmesh.new()
    bm.from_mesh(face.data)
    gone=[]
    for f in bm.faces:
        d=f.calc_center_median()+c-groom.CENTER
        a,u=atan2(d.y,-d.x),2*atan2(sqrt(d.x*d.x+d.y*d.y),d.z)/pi
        if u<groom.edge(a)-.085:gone.append(f)
    bmesh.ops.delete(bm,geom=gone,context='FACES')
    bm.to_mesh(face.data)
    bm.free()

# Triangles a portrait spends on each garment. The rest shares what is left.
CLOTH_BUDGET={'Shell | back and fronts':6900,'Sleeve':2900,'Straight leg':2350,'Folded cashmere':1900}

def portrait(p,stem):
    """Reduce the pieces for a close lens, most of the detail going to folds."""
    import bake
    w=p.w
    loose,fixed=[],0
    for o in w.objects:
        name,group,n=o.name.split('.')[0],o.parent.name,bake.polycount(o)
        if name=='Sternomastoid':fixed+=n
        elif name in CLOTH_BUDGET and n>CLOTH_BUDGET[name]:
            bake.reduce(o,CLOTH_BUDGET[name]/n)
            fixed+=CLOTH_BUDGET[name]
        elif n<50 or o.data.uv_layers.get('Comb') or group.startswith('Blink') or name in ('Cross-body strap','Leather centre','Tread',
                'Heel and outsole','Leather welt') or group=='Head' and name not in ('Pinna','Eight panel tweed'):fixed+=n
        else:loose.append((o,n))
    total=sum(n for _,n in loose)
    ratio=min(1.,(59300-fixed)/total)
    mods=[bake.reduce(o,ratio) for o,_ in loose]
    stats=bake.export(p,stem)
    if stats['triangles']>59800:
        # Rounded buttons and buckles add a few triangles of their own.
        ratio-=(stats['triangles']-59500)/total
        for m in mods:m.ratio=ratio
        bpy.data.objects.remove(w.pivots.pop('HumanSurface'),do_unlink=True)
        stats=bake.export(p,stem)
    print('portrait',stats['triangles'],'ratio',round(ratio,3),flush=True)
    assert ratio>.3 and stats['triangles']<=60000,(stem,ratio)
    return stats

def pile(p,stem):
    """Give the reduced cloth the normals of the full drape, and its cavities."""
    src,_=vehicle_tailor.decode(vehicle_tailor.RUNTIME/(stem+'.glb'))
    path=vehicle_tailor.RUNTIME/(stem+'.glb')
    data=bytearray(path.read_bytes())
    size=struct.unpack_from('<I',data,12)[0]
    prim=src['meshes'][0]['primitives'][0]['attributes']
    def attr(name):
        a=src['accessors'][prim[name]]
        v=src['bufferViews'][a['bufferView']]
        return np.frombuffer(data,dtype='<f4',offset=28+size+v['byteOffset'],count=v['byteLength']//4).reshape(a['count'],-1)
    xyz,normal,rgb=attr('POSITION'),attr('NORMAL'),attr('COLOR_0')
    p.cavity=np.zeros(len(xyz))
    nearest=np.full(len(xyz),.0024)
    for ob in p.w.objects:
        if ob.name not in p.folds:continue
        c=p.w.centers[ob.parent.name]
        verts=[v.co+c for v in ob.data.vertices]
        shade_=[V(n.vector) for n in ob.data.vertex_normals]
        deep=p.folds[ob.name]
        faces=[tuple(f.vertices) for f in ob.data.polygons]
        tree=BVHTree.FromPolygons(verts,faces)
        coat=np.max(abs(rgb-np.array(p.w.coats[ob.data.materials[0].name][0])),axis=1)<1e-5
        for i in np.flatnonzero(coat):
            z,x,y=xyz[i]
            z,x,y=float(xyz[i][1]),float(xyz[i][2]),float(xyz[i][0])
            q,_,f,d=tree.find_nearest(V((x,y,z)),.0024)
            if q is None or d>=nearest[i]:continue
            share=[1/(1e-5+(verts[j]-q).length) for j in faces[f]]
            total=sum(share)
            n=sum((shade_[j]*t for j,t in zip(faces[f],share)),V()).normalized()
            if n.x*normal[i][2]+n.y*normal[i][0]+n.z*normal[i][1]<.35:continue
            nearest[i]=d
            normal[i]=(n.y,n.z,n.x)
            p.cavity[i]=sum(deep[j]*t for j,t in zip(faces[f],share))/total
    path.write_bytes(data)

def complexion(p,unlit,path):
    """Repaint skin, lips and cavities at the vertices of the packed portrait."""
    data=bytearray(path.read_bytes())
    size=struct.unpack_from('<I',data,12)[0]
    src=json.loads(data[20:20+size])
    prim=src['meshes'][0]['primitives'][0]
    def attr(name,fmt):
        a=src['accessors'][prim['attributes'][name]]
        view=src['bufferViews'][a['bufferView']]
        return np.frombuffer(data,dtype=fmt,offset=28+size+view['byteOffset'],
            count=view['byteLength']//np.dtype(fmt).itemsize).reshape(a['count'],-1)
    dye,uv,rgba,xyz=attr('_DYE','u1'),attr('TEXCOORD_0','<u2'),attr('COLOR_0','<u2'),attr('POSITION','<f4')
    rgb=unlit['COLOR_0']
    def match(*keys):
        return np.any([np.max(abs(rgb-p.w.coats[key][0]),axis=1)<1e-5 for key in keys if key in p.w.coats],axis=0)
    def smooth(a,b,v):
        t=np.clip((v-a)/(b-a),0,1)
        return t*t*(3-2*t)
    k,own=p.kind,p.likeness
    ao=dye[:,2].astype(float)/255
    color=rgba[:,:3].astype(float)/65535
    # Folds keep their shade, but no seam is drawn round with a dark line.
    cloth=match('Coat','Trim','Shirt','Denim','Scarf','Cuff')
    # The wide shade of an arm on the coat was sampled at a few vertices only
    # and tore along the triangles. Blur it. The folds have their own shade.
    for keys in ('Coat','Denim','Scarf'):
        own_=np.flatnonzero(match(keys))
        tree=KDTree(len(own_))
        for n,i in enumerate(own_):tree.insert(xyz[i],n)
        tree.balance()
        shade_=ao[own_]
        soft=np.empty(len(own_))
        for n,i in enumerate(own_):
            near=tree.find_n(xyz[i],48)
            t=[exp(-(d/.022)**2) for _,_,d in near]
            soft[n]=sum(shade_[j]*g for (_,j,_),g in zip(near,t))/sum(t)
        ao[own_]=soft
    # The floor of a fold sees less of the sky than its crest.
    easy=(1-(1-ao)*.66)*(1-.17*smooth(.0004,.0085,p.cavity))*(1+.05*smooth(.0004,.0050,-p.cavity)).clip(0,1)
    easy=np.minimum(easy,1)
    color[cloth]*=(easy/np.maximum(ao,.05))[cloth,None]
    dye[cloth,2]=np.rint(easy[cloth]*255)
    skin=match('Skin','Skin light','Lid','Temple','Fold','Inside ear')
    tone=np.array(p.w.coats['Skin'][0])
    x,y,z=xyz.T
    a=np.abs(x)
    pale=float(np.clip((tone[0]-.14)/.5,0,1))
    head=skin&(y>1.482)
    front=smooth(.018,.060,-z)
    def spot(cx,cy,sx,sy):return np.exp(-((a-cx)/sx)**2-((y-cy)/sy)**2)*front
    # Blood under thin skin: cheeks, nose, ears, chin. Cooler where bone or
    # beard lies close to the surface.
    warm=.72*spot(.040,1.566,.021,.015)+.80*spot(0,1.561,.013,.009)+.35*spot(0,1.508,.014,.008)
    ear=smooth(.0675,.0755,a)*smooth(1.535,1.555,y)*smooth(1.625,1.612,y)
    warm=np.clip(warm+.55*ear,0,1.1)
    mottle=np.sin(173*x+61*y+2*np.sin(97*z+k))*np.sin(141*y-83*z+1.7*k)+.6*np.sin(389*y+211*x)*np.sin(301*x-190*z)
    warm=np.clip(warm*(1+.20*mottle)+.05*mottle,-.1,1.3)[:,None]
    tint=1+warm*mix(np.array([.040,-.070,-.060]),np.array([.045,-.135,-.105]),pale)
    cool=.8*spot(.030,1.590,.014,.005)+.45*spot(.034,1.628,.030,.012)
    tint*=1-cool[:,None]*np.array([.085,.070,.030])
    tint*=1+(.018*mottle)[:,None]
    beard=np.zeros(len(x))
    if k in (1,3,5):
        edge=1.522+9.5*a*a+.0016*np.sin(210*x+k)
        beard=smooth(.007,-.008,y-edge)*smooth(1.478,1.492,y)*front*[0,.85,0,1.,0,.7][k]
        beard=np.maximum(beard,.42*np.exp(-((a-.013)/.015)**4-((y-1.5455)/.0050)**2)*front)
        beard=np.maximum(beard,.5*np.exp(-(a/.010)**2-((y-1.519)/.004)**2)*front)
    lit=1-(1-ao)*.62
    # The septum casts a soft shade on the upper lip, never a dark stripe.
    under=np.exp(-(a/.027)**4-((y-1.544)/.0085)**4)*front
    lit=np.maximum(lit,under*.86)
    paint=tone*tint*lit[:,None]
    gray=paint.mean(1,keepdims=True)
    beard=beard[:,None]*(1+.10*mottle[:,None])
    paint=paint*(1-beard*np.array([.34,.29,.24]))+beard*gray*np.array([.030,.040,.055])
    lipcolor=tone*mix(np.array([1.02,.78,.75]),np.array([.92,.60,.57] if own.woman else [.90,.70,.66]),pale)
    wet=.34*spot(0,1.563,.008,.007)+.16*spot(0,1.632,.030,.012)+.10*spot(.036,1.580,.014,.008)
    for i in np.flatnonzero(head&(y>1.515)&(y<1.552)&(a<.032)&(z<-.06)):
        d,upper,lower,w,t=own.lip(x[i],float(y[i]))
        if t>=1.02:continue
        inside=clamp(((upper-d if d>=0 else lower+d)+.0007)/.0017)*ease((1.02-t)/.14)
        body=lipcolor*lit[i]*(.90 if d>0 else 1.07)
        paint[i]=paint[i]*(1-.82*inside)+body*.82*inside
        paint[i]*=1-(.52*bell((d+.0001)/.0008)+.10*bell(d/.0022))*w**.35
        wet[i]=max(wet[i],inside*(.50 if d>0 else .66))
    # Roots show through the skin along the hairline, denser in some places
    # than others, so the hair begins as a shade and never as an edge.
    rise=np.full(len(x),-1.)
    for i in np.flatnonzero(head&(y>1.55)):
        d=(z[i]-own.groom.CENTER.x,x[i]-own.groom.CENTER.y)
        turn=atan2(d[1],-d[0])
        ragged=.0030*sin(97*turn+k)*sin(41*turn+1.3*k)+.0022*sin(233*turn)
        rise[i]=y[i]-own.groom.line(turn)+ragged
    # A thin root lets the warm skin through. Only the scalp itself is dark.
    roots=smooth(-.0100,.0050,rise)[:,None]
    paint=paint*(1-roots*np.array([.60,.70,.76]))*(1-.55*smooth(.002,.010,rise)[:,None])
    # A soft shadow of short hair lies under the strands of the brow.
    for i in np.flatnonzero(head&(y>1.603)&(y<1.627)&(a>.009)&(a<.056)&(z<-.05)):
        t=clamp((a[i]-.0135)/.0385)
        _,line,deep=own.arch(t)
        f=bell((y[i]-line)/(deep*1.05+.0004))*ease((a[i]-.009)/.007)*ease((.055-a[i])/.008)
        paint[i]=paint[i]*(1-.58*f)+np.array(p.w.coats['Hair shade'][0])*.58*f
    lids=match('Lid')
    paint[lids]=(tone*np.array([.93,.82,.80]))*lit[lids,None]
    folds=match('Fold','Temple')&head
    paint[folds]=(tone*np.array([.72,.56,.52]))*lit[folds,None]
    color[skin]=np.where(head[:,None],paint,color*(easy/np.maximum(ao,.05))[:,None])[skin]
    canal=match('Canal')
    color[canal]=tone*np.array([.26,.15,.13])
    # Clear whites with a blush in the corner, and an iris that holds colour.
    white=match('Sclera')
    off=np.abs(a-own.pupil)/.0141
    color[white]=(np.array([.66,.62,.585])*(1-.10*off[:,None]**2*np.array([.4,1.1,1.2]))*(1-.42*smooth(1.6005,1.6050,y))[:,None])[white]
    iris=match('Iris')
    color[iris]=np.array(p.w.coats['Iris'][0])*(1.75*(1-.45*smooth(1.6000,1.6045,y)))[iris,None]
    rgba[:,:3]=np.rint(np.clip(color,0,1)*65535)
    # Fourth channel: moisture. One pore chart for every face, and plain
    # skin on the ears, where the cylinder of the chart would smear.
    dye[skin,3]=np.rint(np.clip(wet[skin],0,1)*255)
    # Lay the weave round each limb by the metre, not across it like a
    # projection, whose rings beat against the pixels on every curve.
    weave=(dye[:,1]==1)|(dye[:,1]==2)
    joint=attr('JOINTS_0','u1')[:,0]
    names=p.skeleton.names
    arm=np.isin(joint,[names.index(n+s) for n in ('Clavicle','Upper','Fore','Hand') for s in 'LR'])
    leg=dye[:,1]==2
    middle=np.where(arm,abs(p.w.centers['ForeR'].y),.09)
    limb=np.arctan2(z-.002,a-middle)*np.where(arm,.046,.066)
    trunk=np.arctan2(x,.004-z)*.145
    uv[weave,0]=np.rint((.5+np.where(arm|leg,limb,trunk)).clip(0,1)*65535)[weave]
    v=uv[:,1].astype(float)/65535*8%1
    dye[skin&(dye[:,1]==6),1]=5
    lobes=skin&(a>.0690*own.breadth)&(y>1.535)
    dye[lobes,1]=3
    redo=(skin&(dye[:,1]==5))|lobes
    uv[redo,1]=np.rint((dye[redo,1]+np.clip(v[redo],.015,.985))*65535/8)
    path.write_bytes(data)

def residents(letters,draft,master):
    """Assemble, sculpt, bake and export each figure on the shared rig."""
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(Path(__file__).resolve().parent/'baku/characters/residents'))
    import build,bake,couture,resident_kit
    from visages import Visage

    class Cut(couture.Couture):
        def point(self,z,a,lift=0):
            # Plain wool in place of the horizontal quilting.
            k,self.k=self.k,0 if self.k==6 else self.k
            try:return super().point(z,a,lift)
            finally:self.k=k

    class Frame(resident_kit.TailoredRig):
        def weights(self,key,z,lateral):
            r=super().weights(key,z,lateral)
            if key=='Hips':
                # Coat skirts follow the thigh below them, except at the
                # front opening and the vent.
                for side,s in (('L',-1),('R',1)):
                    mask=(z<.945)&(lateral*s>0)
                    q=np.clip((.945-z[mask])/.13,0,1)
                    y=np.clip(np.abs(lateral[mask])/.055,0,1)
                    r[mask,0]=self.names.index('Hips')
                    r[mask,1]=self.names.index('Thigh'+side)
                    r[mask,2]=.82*q*q*(3-2*q)*y*y*(3-2*y)
            return r

    resident_kit.hands=relaxed_hands
    build.Visage,build.Couture,build.TailoredRig=likeness(Visage),Cut,Frame
    build.Workshop=atelier(resident_kit.Workshop)
    plain=bake.street
    def street(o):
        name=bake.label(o)
        if name=='Street locks':return bake.polycount(o)
        return {'Scalp':370,'Bun core':90}.get(name) or plain(o)
    bake.street=street
    for letter in letters:
        p=build.actor('abcdef'.index(letter)+1)
        w=p.w
        if p.kind==6:
            # The street coat has a plain hem instead of a ribbed waistband.
            for ob in [o for o in w.objects if o.name.startswith(('Rib knit waistband','Binding'))]:
                w.objects.remove(ob)
                bpy.data.objects.remove(ob,do_unlink=True)
        for name,brushes in w.brushes.items():
            ob=bpy.data.objects[name]
            # Sleeves, coats and legs get their folds from drape().
            if name.startswith(('Sleeve','Shell','Straight leg')):continue
            stroke(ob,w.centers[ob.parent.name],brushes,.45 if name.startswith('Facial') else .8)
        # The workshop relaxes its own blocked-in cheeks here. Ours are final.
        face=bpy.data.objects['Facial planes']
        cast=np.empty(len(face.data.vertices)*3,'f')
        face.data.vertices.foreach_get('co',cast)
        build.fit_relief(p)
        face.data.vertices.foreach_set('co',cast)
        face.data.update()
        neckline(p)
        if p.kind in (2,4):couture.fit_strap(w)
        proportion(p)
        drape(p)
        stem='vehicle_local_'+letter
        out=build.TMP
        low=bake.proxy(p,stem)
        # These coarse pieces exist only for the street proxy. Delete them,
        # so the editable master holds no mesh without the rig.
        for ob in [o for o in w.objects if o.name.startswith(('Street locks','Vermilion','Eyebrow'))]:
            w.objects.remove(ob)
            bpy.data.meshes.remove(ob.data,do_unlink=True)
        # Under its own name the skin escapes decimation, lips and all.
        face.name=p.likeness.face='Living face'
        p.likeness.brows()
        hidden(p,face)
        stats=portrait(p,stem)
        pile(p,stem)
        raw=vehicle_tailor.dissect(stem)[2][0][1]
        if not draft:vehicle_tailor.shadow_field=bake.occlusion
        finish(p,stem,stats,low)
        bake.apply_bands(p,stem,raw,out/(stem+'.glb'))
        complexion(p,raw,out/(stem+'.glb'))
        assert stats['lodTriangles']<=8000 and stats['triangles']<=60000
        if draft:continue
        (out/(stem+'.glb')).replace(PROJECT/'public'/'assets'/(stem+'.glb'))
        if master:
            vehicle_tools.EDITABLE=out
            p.skeleton.editable()
            bake.include_proxy(p,low)
            loose=[o.name for o in bpy.data.objects if o.type=='MESH' and not o.modifiers.get('Deformation')]
            assert not loose,(stem,'meshes without the rig',loose)
            w.save(stem,(0,0,.91),(-5,-2,1.43),2.86)
            (out/(stem+'.json')).replace(PROJECT/'qa'/'vehicle'/(stem+'.json'))
            (out/(stem+'.blend')).replace(PROJECT/'blender_out'/(stem+'.blend'))

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    names=[a for a in args if not a.startswith('--')] or KEYS[1:]
    assert set(names)<=set(KEYS[1:]),names
    residents([n[-1] for n in names],'--draft' in args,'--master' in args)
