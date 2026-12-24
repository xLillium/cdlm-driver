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
from mathutils.bvhtree import BVHTree
from math import atan2, exp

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
    (0x30485A,0x203446,0xF0E7D1,0x465964,0x895337,0xC48A6B,0x4A3324,0xC4763E),
    (0xA6764A,0x764D35,0xF1E0BD,0x364146,0x50322D,0xDCA583,0x9E9687,0x6E3241),
    (0x69735F,0x53594B,0x302E2B,0x304357,0x3D3533,0x975E44,0x776A60,0xD19636),
    (0x79394B,0x582635,0xE1CFA8,0x656861,0x764629,0xDE9C75,0x6E4128,0x336064),
    (0xBDB299,0x736658,0x3B484E,0x303A43,0xBDA28E,0x844B37,0x211C1A,0xCA8A54),
    (0x345E67,0x1C4149,0xEFE0CA,0x574641,0x592F2C,0xAA7056,0x4B3123,0x7A3438),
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
            'Seam':0x2B333A,'Pocket':0x57412B,'Heel':0x483A31,'Nail':0xC99077,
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
        n=84
        rows=[[] for _ in range(15)]
        for i,a in enumerate(angles(n)):
            u0=self.edge(a,.0042*sin(5*a+self.k)*sin(11*a)+self.r(-.0022,.0022))
            for j,row in enumerate(rows):
                t=sin(j/14*pi/2)
                d=self.aim(a,mix(u0,crown,t))
                row.append(self.on(d,.0003+lift*ease(t*3.4)+rough*self.r(-1,1)*ease(t*5)))
        ob=self.w.grid('Scalp',rows,tone,True)
        chart=ob.data.uv_layers.new(name='Comb')
        for loop in ob.data.loops:
            j,i=divmod(loop.vertex_index,n)
            chart.data[loop.index].uv=(.12+.76*i/n,.06+.3*j/14)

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
        ribbon(self.near,range(n),[(-1,-.25),(-.42,.72),(.36,.84),(1,-.2)],1)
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
            self.comb(self.aim(a,u),back,(.0004,.0032,.004),n=4,width=self.r(3.4,6.2),far=False,tone='Hair shade' if self.r(0,1)<.6 else 'Hair')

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
        self.baby((0,1.1),.022,56)

    def chignon(self):
        """Silver hair gathered loosely at the back, with escaped wisps."""
        self.scalp(lift=.0045)
        knot=self.aim(pi,.99)
        for i in range(190):
            a=self.r(-pi,pi)
            u=self.edge(a)*mix(.99,.2,(i/190)**1.2)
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
        self.baby((0,1.3),.024,44)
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
        self.baby((1.05,1.4),.02,14,down=.16)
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
        for s in (-1,1):
            for j in range(16):
                # A soft moustache with its parting under the septum.
                t=j/15
                ps=[self.head.p(s*(.002+t*.018+q*.005),1.5475-.0042*t*t-.0074*q,.0012+.0014*sin(pi*q)) for q in steps(3)]
                self.lock(ps,[V((-1,0,0))]*4,3.2,thick=.3,far=False)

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
                hem=mix(1.508,1.528,t)+self.r(-.009,.012)+.02*layer*self.r(0,1)
            lift=.0072+.0052*layer+self.r(-.0012,.002)
            self.comb(root(t,s,mix(.55,0,ease(layer*1.5))),self.aim(a,1.),(.0024+.0035*layer,lift+.0015,lift+.003*abs(sin(a))),
                drop=1.64-hem,n=11 if long else 10,wave=self.r(.006,.0125) if long else self.r(.0012,.0052),phase=2.6*a+self.r(-.7,.7) if long else None,
                tuck=self.r(-.004,.006) if long else self.r(.004,.019)*(.6 if t<.25 else 1),
                flick=self.r(0,.024) if long else (self.r(.004,.014) if self.r(0,1)<.2 else 0),
                width=self.r(12,20) if long else self.r(11,19),roll=self.r(-.3,.3),thick=.22)
        # The heavier side of the parting sweeps over the brow to the temple.
        for i in range(24):
            t=(i+.5)/24
            d0=self.top(mix(-.066,-.036,self.r(0,1)),y0+side0*self.r(0,.004))
            a=side0*mix(.16,1.03,t)+self.r(-.04,.04)
            low=(.955 if long else .985)-.10*(1-t)+self.r(-.035,.03)
            self.comb(d0,self.aim(a,low),(.004,.0135+self.r(-.003,.004),.0058+.005*t),drop=0,n=8,
                via=V((-.10,-.10*side0,.03)),wave=self.r(.0008,.003),width=self.r(7,13),roll=self.r(-.25,.25))
        for i in range(11):
            a=-side0*mix(.42,1.04,i/10)+self.r(-.05,.05)
            d0=self.top(mix(-.066,-.03,self.r(0,1)),y0-side0*.002)
            self.comb(d0,self.aim(a,mix(.80,.98,i/10)),(.003,.010,.0065),n=7,wave=.002,width=self.r(8,13),roll=self.r(-.2,.2))
        # Escaped strands catch the light around the outline.
        for _ in range(26):
            s=self.rng.choice((-1,1))
            t=self.r(0,1)
            self.comb(root(t,s,self.r(0,.3)),self.aim(s*mix(.98,3.0,t),1.),(.005,.0145,.0165+self.r(0,.005)),
                drop=1.64-(1.47 if long else 1.522)-self.r(-.012,.05),n=10,wave=self.r(.005,.011),width=self.r(2.6,4.6),thick=.5,far=False)
        self.baby((0,.95),.02,26)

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
        self.baby((0,1.2),.008,34)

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

# Hem height, sleeve girth, shoulder inset and jaw taper by resident.
BUILD=[None,(.905,.79,.011,.05),(.800,.80,.018,.085),(.885,.78,.012,.03),(.868,.80,.019,.115),(.955,.77,.010,.045),(.795,.79,.018,.105)]

def proportion(p):
    """Ease the assembled figure from a mannequin block to a person."""
    w,k=p.w,p.kind
    hem,girth,inset,jaw=BUILD[k]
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
        groom=name in ('Scalp','Layered locks','Street locks','Bun core')
        for v in ob.data.vertices:
            x,y,z=v.co+centers[part]
            s=1 if y>0 else -1
            if part.startswith(('Upper','Fore','Hand')):
                a=.199
                if part.startswith('Upper'):
                    # A set-in sleeve: narrow at the biceps, easing into the
                    # armhole, with the shoulder seam on the bone.
                    f=mix(girth,1,.45*ease((z-1.36)/.07))*(1+.04*bell((z-1.13)/.05))
                    f=mix(f,girth*1.03,ease((.90-z)/.05))
                    x=.001+(x-.001)*f
                    y=s*(a+(s*y-a)*f)
                    z-=.006*ease((z-1.38)/.06)*ease((s*y-.2)/.04)
                if part=='HandR' and not woman:
                    # Arch over the espresso handle that these three carry.
                    y+=.0036*ease((z-.735)/.03)*ease((.845-z)/.03)
                y-=s*inset
            elif part.startswith('Thigh') and z>.13:
                # Straight-cut trousers, with the ease taken out of the calf and knee.
                f=mix(1,mix(.89,1,ease((z-.56)/.2)),ease((z-.13)/.06))
                x*=f
                y=s*(.099+(s*y-.099)*f)
            elif part in ('Hips','Spine','Chest','Neck'):
                y*=1-(inset/.199+(.035 if woman else 0))*ease((z-1.20)/.16)*(1-ease((z-1.46)/.05))
                if part=='Hips' and z<1.0 and not name.startswith(('Canvas','Saddle','Flap return','Buckle','Brass','Rivet','Rolled')):
                    t=(1.0-z)/(1.0-old)
                    z=1.0-t*(1.0-hem)
                    # The skirt of a longer coat clears the thigh at a stride.
                    flare=max(0,t)*(old-hem)
                    x+=(x-.004)*flare*.55
                    y+=y*flare*.24
            elif part=='Head' and not groom and z<1.588:
                front=ease((-x-.035)/.03)
                y*=1-jaw*ease((1.588-z)/.062)
                y*=1+(.20 if woman else .21)*bell((z-1.533)/.011)*front*bell(y/.034)
                # Settle the pout and the padding at the corners of the lips.
                x+=front*(.0030*bell(y/.021)*bell((z-1.531)/.0105)+.0026*bell((abs(y)-.024)/.012)*bell((z-1.533)/.014)
                    +.0022*bell((abs(y)-.034)/.014)*bell((z-1.556)/.018))
            v.co=V((x,y,z))-w.centers[part]
        ob.data.update()
    bpy.context.view_layer.update()

def residents(letters,draft,master):
    """Assemble, sculpt, bake and export each figure on the shared rig."""
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(Path(__file__).resolve().parent/'baku/characters/residents'))
    import build,bake,couture,resident_kit
    from visages import Visage

    class Likeness(Visage):
        def __init__(self,person):
            super().__init__(person)
            hair=person.palette['Hair']
            tones={'Hair shade':.70,'Undercoat':.62,'Hair mid':1.13,'Hair sun':1.36}
            for name,gain in tones.items():
                color=tuple(min(1,c*gain) for c in linear(hair))
                self.w.coats[name]=(color,*self.w.coats[name][1:])
        def hair(self):
            Groom(self).cut()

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
                    r[mask,2]=.66*q*q*(3-2*q)*y*y*(3-2*y)
            return r

    resident_kit.hands=relaxed_hands
    build.Visage,build.Couture,build.TailoredRig=Likeness,Cut,Frame
    plain=bake.street
    def street(o):
        name=bake.label(o)
        if name=='Street locks':return bake.polycount(o)
        return {'Scalp':420,'Bun core':90}.get(name) or plain(o)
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
            stroke(ob,w.centers[ob.parent.name],brushes,.45 if name.startswith('Facial') else .8)
        build.fit_relief(p)
        if p.kind in (2,4):couture.fit_strap(w)
        proportion(p)
        stem='vehicle_local_'+letter
        out=build.TMP
        low=bake.proxy(p,stem)
        # The coarse locks exist only for the street proxy. Delete them, so
        # the editable master holds no mesh without the rig.
        for ob in [o for o in w.objects if o.name.startswith('Street locks')]:
            w.objects.remove(ob)
            bpy.data.meshes.remove(ob.data,do_unlink=True)
        stats=bake.portrait(p,stem)
        raw=vehicle_tailor.dissect(stem)[2][0][1]
        if not draft:vehicle_tailor.shadow_field=bake.occlusion
        finish(p,stem,stats,low)
        bake.apply_bands(p,stem,raw,out/(stem+'.glb'))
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
