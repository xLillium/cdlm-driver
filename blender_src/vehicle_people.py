"""Original, weighted walking characters for the Langeais streets.

The player's race suit and residents share upper-body and gait controls.
Residents have an additional pair of lid joints and a shared-skeleton proxy.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_tools import *
from vehicle_build import typeface
from vehicle_driver import add_helmet
from vehicle_portrait import Portrait
from vehicle_apparel import fitted, shoes
from vehicle_tailor import Tailor,refine,finish,dissect
import vehicle_tailor,vehicle_tools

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
    (0x152B31,0x217B78,0x1C2527,0x16292F,0x111C21,0xBD815F,0x2F1E18,0xF5E5C2),
    (0x30485A,0x203446,0xF0E7D1,0x465964,0x895337,0xBF8060,0x39271F,0xC4763E),
    (0xA6764A,0x764D35,0xF1E0BD,0x364146,0x50322D,0xE2A47B,0x5E3823,0x6E3241),
    (0x69735F,0x53594B,0x302E2B,0x304357,0x3D3533,0x975E44,0x221E1A,0xD19636),
    (0x79394B,0x582635,0xE1CFA8,0x656861,0x764629,0xDE9C75,0x402A21,0x336064),
    (0xBDB299,0x736658,0x3B484E,0x303A43,0xBDA28E,0x844B37,0x211C1A,0xCA8A54),
    (0x345E67,0x1C4149,0xEFE0CA,0x574641,0x592F2C,0xAA7056,0x2E211D,0xB58C56),
]

class Person:
    def __init__(self,kind,detail=True):
        self.kind=kind
        self.hero=kind==0
        self.short=kind in (2,4,6)
        self.detail=detail
        self.w=w=Tailor('Langeais | '+KEYS[kind],kind,detail)
        self.skeleton=Rig(w)
        w.paint('VertexCloth',0xFFFFFF,.018,.65)
        if self.hero:
            w.paint('VertexVisor',0xFFFFFF,.74,.12,.43)
            w.paint('VertexShell',0xFFFFFF,.21,.23,.55)
        palette = dict(zip(['Coat','Trim','Shirt','Denim','Shoe','Skin','Hair','Scarf'],FITS[kind]))
        palette.update({
            'Sole':0x202327, 'Cream':0xF5E9C9,'Stud':0x9CABB0,'Leather':0x121A1F,
            'Rubber':0x0F1519,'Quilting':0x283D42,'Cuff':0x3C4448,'Eye':0x291F1B,
            'Whites':0xB29D8B,'Mouth':0x7C4238, 'Strap':0x995F35, 'Bag':0x514139,
            'Lacquer':0xEADDBB, 'PaintedStripe':0x086766,'Visor':0x153941,'Brass':0xCE9347,
            'Stitch':0xBDB198,'Eyelet':0x705D45,'Lace':0xDACFB3,'Piping':0x343C40,
            'Seam':0x2B333A,'Pocket':0x57412B,'Heel':0x483A31,'Nail':0xC99077,
        })
        if kind==2:palette.update(Hair=0x9E9687,Skin=0xDCA583)
        if kind==3:palette.update(Hair=0x66544A)
        if kind==4:palette.update(Hair=0x623622)
        if kind==1:palette.update(Skin=0xC48A6B)
        self.palette=palette
        for label,rgb in palette.items():
            batch='VertexCloth'
            if self.hero and label=='Visor':batch='VertexVisor'
            if self.hero and label in ('Lacquer','PaintedStripe','Brass'):batch='VertexShell'
            w.paint(label,rgb,.75 if batch=='VertexVisor' else .04,.16 if batch!='VertexCloth' else .64,compact=batch)

    def sections(self,name,rows,mat,segments=None,exponent=.84,cap=False):
        w=self.w
        if not segments:segments=18 if self.hero else 12
        if self.detail:
            if w.part.startswith('Upper') or w.part=='Hips':
                rows,_=refine(rows,.013)
                segments=max(segments,22 if w.part.startswith('Upper') else 32)
            else:segments=max(segments,18)
        ribs=[[(x+a,y+b,z) for a,b in oval(segments,depth,width,exponent)] for z,x,y,depth,width in rows]
        if cap:
            w.patch(name+' base',ribs[0],mat,invert=True)
            w.patch(name+' top',ribs[-1],mat)
        return w.grid(name,ribs,mat,True,invert=True)

    def torso(self):
        w,k,h=self.w,self.kind,self.hero
        w.bind('01  |  Torso','Hips')
        waist=.128 if self.short else .139 if h else .15
        hem=.872 if k==2 else .907 if k==4 else .952
        depth,width=(.143,.184) if self.short else (.124,.161)
        # A continuous dyed lower turn-up avoids overlapping strips on the
        # hem. The belt lies between two edges of the racing suit itself.
        widths=[(hem,.004,0,depth,width),(hem+.017,.004,0,depth+.003,width+.003),
                (1.001,.003,0,.115,.151),(1.022,.005,0,.111,waist+.004),
                (1.052,.006,0,.108,waist),
                (1.096,.008,0,.111,waist+.004),(1.169,.007,0,.117,waist+.008),
                (1.225,-.001,0,.122,.151),(1.281,-.004,0,.13,.159),
                (1.346,-.005,0,.125,.167),(1.398,-.002,0,.108,.188),
                (1.429,.001,0,.093,.198),(1.451,.002,0,.084,.173),
                (1.476,.003,0,.071,.104),(1.487,.004,0,.057,.063)]
        n=32 if self.detail else 22 if h else 16
        self.sections('Hem',widths[:2],'Trim',n,.76)
        if h or k==2:
            self.sections('Skirt',widths[1:4],'Coat',n,.76)
            self.sections('Belt',widths[3:5],'Leather',n,.76)
            self.sections('Tailored jacket',widths[4:],'Coat',n,.76)
        else:
            self.sections('Tailored jacket',widths[1:],'Coat',n,.76)
        front=[(x-depth-.0015,0,z) for z,x,y,depth,width in widths[1:]]
        if self.detail:
            path=refine(widths[1:],.011)[0]
            front=[(x-depth-.0031,0,z) for z,x,y,depth,width in path if h or z<1.102]
        if k!=5:w.pipe('Zip',front,.0027 if h else .0033,'Stud' if h else 'Trim',5)
        w.bind('02  |  Collar','Neck')
        self.sections('Neck',[(1.437,.003,0,.068,.071),(1.476,.006,0,.054,.06),
                     (1.521,.003,0,.046,.048),(1.576,-.001,0,.049,.048)],'Rubber' if h else 'Skin',12,.94)
        self.sections('Collar',[(1.433,.002,0,.078,.083),(1.477,.002,0,.078,.087),
                     (1.497,.002,0,.064,.071),(1.499,.002,0,.045,.045)],'Trim' if h else 'Shirt',16)
        w.bind('01  |  Torso','Hips')
        if self.detail:fitted(self,widths)
        if h:
            w.box('Racing belt clasp',(-.106,0,1.039),(.015,.083,.045),'Leather',.007)
            w.box('Clasp trim',(-.116,0,1.039),(.005,.046,.022),'Brass',.002)
            for s in (-1,1):
                for x0 in (() if self.detail else (-1,1)):
                    edge=[(x+x0*(d*.958),s*wd*.382,z) for z,x,_,d,wd in widths[1:-1]]
                    w.pipe('Panel topstitch',edge,.002,'Trim',5)
                for facing in (() if self.detail else (-1,1)):
                    # The ivory shoulder insert follows the same elliptical
                    # sections as the jacket. Keep the two edges 1.4 mm proud.
                    shoulder=[]
                    for z,x,_,d,wd in widths[9:14]:
                        row=[]
                        for y in (.086,.098):
                            factor=(1-(y/wd)**(2/.76))**(.76/2)
                            row.append((x+facing*(d*factor+.0014),s*y,z))
                        shoulder.append(row)
                    w.grid('Shoulder flash',shoulder,'Cream',invert=facing*s>0)
                w.pipe('Suit piping',[(x,y+s*wd,z) for z,x,y,d,wd in widths[1:12]],.0048,'Trim',6)
            # Back patches are visible during free exploration.
            w.bind('01  |  Torso','Chest')
            w.box('Number plaque',(.12,0,1.288),(.014,.19,.167),'Leather',.006)
            typeface(w,'37',.144,.101,lambda u,v:(.131,u+.048*v,1.284+v),'Cream',.0096)
            typeface(w,'R I V E',.163,.02,lambda u,v:(.131,u,1.353+v),'Brass',.0024)
            for j,m in enumerate(('Trim','Cream','Brass')):
                w.box('Touraine badge',(-.124,.061+j*.017,1.335),(.006,.016,.027),m,.001)
            w.pipe('Chest chevron',[(-.131,-.109,1.333),(-.133,-.082,1.313),(-.132,-.052,1.333)],.004,'Cream')
        else:
            # Open overshirt and lapels.
            chest=[row for row in widths if row[0]>1.065]
            for s in (() if self.detail else (-1,1)):
                flap=[]
                for z,x,_,d,w0 in chest:
                    span=mix(.014,.069,ease((z-1.11)/.345))
                    flap.append([(x-d-.004,0,z),(x-d+.002,s*span,z)])
                w.grid('Inset shirt',flap,'Shirt',invert=s<0)
                w.pipe('Folded lapel',[p[1] for p in flap],.009,'Trim',5)
            if k in (2,4,6) and not self.detail:
                w.bind('02  |  Collar','Neck')
                w.ring('Knit scarf',(-.012,0,1.481),(0,0,1),.084,.018,'Scarf',16,5)
                w.ring('Second fold',(-.018,0,1.456),(0,0,1),.093,.017,'Scarf',16,5)
                w.bind('01  |  Torso','Hips')
                w.grid('Scarf tail',[[(-.113,-.07,1.448),(-.109,.009,1.448)],
                      [(-.141,-.035,1.371),(-.139,.048,1.371)],[(-.143,-.016,1.248),(-.14,.051,1.248)]],'Scarf')
            if k==1:
                for s in (() if self.detail else (-1,1)):
                    w.pipe('Bag strap',[(.101,s*.116,1.113),(-.049,s*.165,1.21),
                        (-.098,s*.124,1.366),(-.051,s*.13,1.45),(.043,s*.133,1.459),
                        (.129,s*.107,1.381)],.014,'Bag',5)
                w.bind('03  |  Satchel','Chest')
                w.egg('Day pack',(.162,0,1.243),(.093,.143,.201),'Bag',14,8,exponent=.57)
                w.egg('Outside pocket',(.237,0,1.191),(.044,.109,.084),'Strap',12,6,exponent=.55)
                w.pipe('Zip pocket',[(.26,-.086,1.233),(.277,0,1.248),(.26,.086,1.233)],.005,'Stud',4)
            if k in (2,4):
                w.bind('01  |  Torso','Hips')
                w.pipe('Shoulder bag strap',curve([(-.019,-.153,1.444),(-.119,-.098,1.386),(-.158,-.037,1.328),
                     (-.16,.0,1.264),(-.138,.078,1.188),(-.112,.116,1.127),(-.071,.155,1.01)],3),.008,'Bag',5)
                w.egg('Satchel',(-.018,.162,.972),(.117,.056,.098),'Bag',12,7,exponent=.59)
                w.egg('Flap',(-.021,.199,1.012),(.109,.026,.057),'Strap',12,5,exponent=.63)

    def limbs(self):
        w,h=self.w,self.hero
        for s,suffix in ((-1,'L'),(1,'R')):
            w.bind('04  |  Legs '+suffix,'Thigh'+suffix)
            # The round trouser legs gradually become D sections at the
            # inseam. Above the crotch only the outer half continues. Every
            # shared point along the centreline has the same hip weights.
            n=24 if self.detail else 20 if h else 12
            shape=[
                (.073,0,.055,.048),(.125,.003,.058,.051),(.154,.001,.06,.053),
                (.187,.003,.052,.049),(.247,.006,.056,.05),(.334,.011,.068,.054),
                (.393,.006,.063,.056),(.44,0,.059,.055),(.48,-.005,.06,.055),
                (.511,-.009,.063,.056),(.548,-.009,.066,.059),(.596,-.008,.072,.062),
                (.685,-.006,.082,.071),(.749,.0,.093,.077),(.779,.001,.096,.081),
                (.805,.004,.099,.082),(.825,.007,.102,.083),(.854,.009,.107,.081),
                (.886,.012,.117,.161),(.937,.005,.116,.153),(.975,.003,.103,.144),
                (1.01,0,.091,.13)]
            if self.detail:shape,index_map=refine(shape,.0151)
            else:index_map=list(range(len(shape)))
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
            start=0 if h else index_map[2]
            # Keep the transition ring in a single mesh so the leg and seat
            # share normals. Only the outer half needs faces above the seam.
            faces=[]
            for idx in range(start,len(ribs)-1):
                a=(idx-start)*n
                for j in range(n if idx<index_map[17] else half-1):
                    b=(j+1)%n
                    faces.append((a+j,a+j+n,a+b+n,a+b))
            w.mesh('Race trousers' if h else 'Straight leg',[p for ring in ribs[start:] for p in ring],
                   faces,'Denim',invert=s>0)
            if h:
                stripe=[ring[n//4] for ring in ribs[index_map[2]:index_map[19]+1]]
                w.pipe('Pant stripe',stripe,.0078,'Trim',5)
                w.pipe('Pinstripe',[(x+.012,y,z) for x,y,z in stripe],.0025,'Cream',4)
                for index in (7,8,9,10):
                    w.pipe('Knee pleat',ribs[index_map[index]][n//2-3:n//2+4],.0032,'Quilting',5)
            else:
                w.grid('Ankle',ribs[:index_map[1]+1],'Denim',True,invert=s>0)
                w.grid('Hem',ribs[index_map[1]:index_map[2]+1],'Cuff',True,invert=s>0)
            w.bind('05  |  Shoes '+suffix,'Foot'+suffix)
            shoe=s*.099
            if self.detail:shoes(self,s)
            else:
                self.sections('Rubber sole',[(.002,-.046,shoe,.128,.053),(.018,-.046,shoe,.132,.055),
                     (.029,-.046,shoe,.128,.052)],'Sole' if h or self.kind in (2,3) else 'Shirt',12,.67,True)
                self.sections('Shoe upper',[(.023,-.046,shoe,.129,.054),(.048,-.044,shoe,.131,.054),
                    (.062,-.037,shoe,.119,.052),(.087,-.008,shoe,.084,.05),
                    (.107,.006,shoe,.063,.049),(.123,.007,shoe,.051,.041),
                    (.126,.007,shoe,.035,.03)],'Shoe',12,.72,True)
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
            if h:
                for start,end,mat in [(0,3,'Leather'),(3,4,'Cream'),(4,5,'Leather'),(5,6,'Trim'),
                        (6,15,'Coat'),(15,16,'Cream'),(16,17,'Coat'),(17,18,'Trim'),(18,24,'Coat')]:
                    self.sections('Sleeve '+mat,arm[start:end+1],mat,16,.91)
                w.pipe('Raglan piping',[(x,y+s*r,z) for z,x,y,_,r in arm[6:-2]],.0042,'Trim',5)
                w.box('Cuff patch',(0,s*.237,.854),(.053,.005,.027),'Brass',.002)
            else:
                self.sections('Sleeve',[arm[4]]+arm[7:15]+arm[19:],'Trim' if self.kind==6 else 'Coat',12,.91)
                self.sections('Cuff',arm[:5],'Trim',12,.91)
                if self.detail:
                    armCurve=refine(arm,.014)[0]
                    w.pipe('Sleeve seam',[(x,y+s*(r+.0016),z) for z,x,y,_,r in armCurve[4:-5]],.0016,'Trim',4)
                    w.disc('Snap',(0,s*.237,.855),(0,s,0),.0056,.0023,'Stud',10,0)
                    w.pipe('Cuff welting',[(x,y+s*(r+.0019),z) for z,x,y,_,r in armCurve[:5]],.0033,'Cuff',5)
            w.bind('07  |  Hands '+suffix,'Hand'+suffix)
            skin='Leather' if h else 'Skin'
            self.sections('Palm',[(.753,-.008,s*.201,.031,.017),(.772,-.004,s*.201,.04,.023),
                      (.804,-.002,s*.2,.043,.025),(.845,0,s*.2,.032,.024),(.858,0,s*.2,.027,.023)],
                      skin,12 if h else 8,.83,True)
            for j in range(4):
                length=[.067,.073,.068,.056][j]
                x=-.035+j*.019
                points=[(x,s*.204,.775),(x-.003,s*.205,.742),(x-.004,s*(.196-.003*j),.777-length),
                        (x-.004,s*(.182-.006*j),.773-length+.0039*j)]
                w.pipe('Finger',points,[.0106,.0102,.0092,.0074],skin,8 if self.detail else 5)
                if self.detail:
                    w.egg('Finger cap',points[-1],(.0078,.0077,.0078),skin,8,4)
                    w.egg('Knuckle',(x,s*.213,.776),(.0098,.0074,.0124),skin,8,4)
            w.pipe('Thumb',[(-.031,s*.192,.817),(-.052,s*.184,.789),(-.054,s*.179,.758)],
                   [.017,.014,.011],skin,7 if h else 5)
            if self.detail:
                w.egg('Thumb pad',(-.054,s*.179,.758),(.011,.011,.011),skin,8,4)
                w.egg('Thenar',(-.026,s*.188,.797),(.020,.016,.03),skin,10,5,(0,.38,0))
            if h:
                w.pipe('Glove braid',[(-.026,s*.225,.808),(-.001,s*.228,.791),(.023,s*.225,.809)],.004,'Brass')
                for j in range(4):
                    w.pipe('Finger welt',[(-.036+j*.018,s*.215,.774),(-.04+j*.018,s*.214,.742)],.0019,'Cream',4)

    def head(self):
        w,k=self.w,self.kind
        w.bind('08  |  Head','Head')
        if self.hero:
            add_helmet(w,V((-.019,0,1.637)))
            return
        if self.detail:
            Portrait(self).build()
            return
        profile=[
            (1.489,-.061,.026,.028),(1.498,-.046,.048,.045),(1.518,-.029,.065,.061),
            (1.545,-.015,.079,.067),(1.573,-.012,.086,.074),(1.601,-.009,.087,.078),
            (1.618,-.009,.084,.077),(1.637,-.007,.09,.078),(1.666,-.004,.091,.079),
            (1.695,.002,.083,.073),(1.716,.006,.068,.061),(1.73,.008,.043,.042),
            (1.736,.01,.006,.006)]
        self.sections('Jaw, cheeks and brow',[(z,x,0,d,b) for z,x,d,b in profile],'Skin',18,.858,True)
        # Nose bridge, nostrils, lips, eye sockets, brows and ears are
        # modelled relief. Facial features do not use billboard textures.
        self.sections('Nose',[(1.55,-.094,0,.012,.014),(1.56,-.105,0,.016,.015),
                    (1.575,-.101,0,.015,.013),(1.602,-.093,0,.012,.01),
                    (1.625,-.086,0,.006,.007)],'Skin',9,.93)
        w.pipe('Upper lip',[(-.094,-.023,1.535),(-.098,0,1.533),(-.094,.023,1.535)],.0026,'Mouth',5)
        for s in (-1,1):
            w.egg('Ear',(.002,s*.079,1.581),(.019,.011,.032),'Skin',8,5,(0,.218,0))
            w.egg('Nostril',(-.113,s*.008,1.556),(.003,.003,.002),'Mouth',6,3)
            w.egg('Eye',(-.09,s*.031,1.601),(.0038,.012,.0041),'Whites',9,4,(0,0,-.29*s))
            w.egg('Iris',(-.0931,s*.031,1.601),(.002,.0049,.0041),'Eye',8,4)
            w.pipe('Eyelid',[(-.095,s*.021,1.601),(-.093,s*.031,1.605),(-.088,s*.041,1.602)],
                     [.001,.0017,.001],'Hair',4)
            w.pipe('Brow',[(-.097,s*.017,1.615),(-.093,s*.034,1.62),(-.083,s*.049,1.614)],
                     [.0028,.0038,.0019],'Hair',5)
        # A low rear hairline flows around the ears, rising to a soft fringe.
        rows=[]
        for t in (0,.055,.162,.322,.52,.692,.825,.923,.976,1.):
            row=[]
            for a in angles(28):
                front=ease((cos(a)+.36)/1.213)
                base=mix(1.541,1.661,front)+.0035*sin(5*a+.7*k)+.0023*cos(3*a)
                z=mix(base,1.748,t)
                q=(z-1.635)/.116
                lower=ease((z-1.512)/.083)
                crown=sqrt(max(.006,1-max(0,q)**2))
                depth=mix(.056,.104,lower)*crown
                width=mix(.056,.087,lower)*crown
                x=mix(.002,.008,ease((z-1.645)/.079))
                row.append((x-depth*power(cos(a),.83),width*power(sin(a),.83),z))
            rows.append(row)
        w.grid('Hairline',rows,'Hair',True)
        w.patch('Crown',rows[-1],'Hair',(.008,0,1.75),True)
        if k==1:
            w.egg('Swept fringe',(-.049,.011,1.696),(.053,.073,.038),'Hair',12,6,(0,.256,-.17))
            for s in (-1,1):
                w.pipe('Sideburn',[(-.019,.077*s,1.642),(-.026,.076*s,1.614),(-.027,.073*s,1.583)],
                       [.014,.011,.006],'Hair',6)
                w.pipe('Short beard',[(-.022,s*.065,1.547),(-.044,s*.061,1.519),
                    (-.072,s*.041,1.501),(-.083,0,1.497)],[.005,.009,.011,.011],'Hair',6)
        elif k==2:
            w.egg('Chignon',(.092,0,1.657),(.061,.069,.069),'Hair',12,7)
            w.ring('Hair tie',(.073,0,1.657),(1,0,0),.052,.006,'Scarf',14,4)
            for s in (-1,1):
                w.pipe('Swept hair',[(-.066,s*.048,1.689),(-.042,s*.072,1.656),(.009,s*.079,1.568)],
                       [.024,.017,.007],'Hair',6)
        elif k==3:
            w.egg('Cloth cap',(.002,0,1.696),(.105,.092,.063),'Trim',14,7,exponent=.88)
            w.egg('Peak',(-.098,0,1.665),(.068,.081,.009),'Trim',12,5,(0,-.127,0),.87)
            w.egg('Cap button',(.005,0,1.76),(.008,.008,.005),'Trim',8,4)
        elif k in (4,6):
            for a in steps(7,-2.02,2.02):
                w.egg('Hair',(.059*cos(a),.069*sin(a),1.582+.017*cos(3*a)),
                      (.061,.038,.127),'Hair',9,6,(0,.16*cos(a),a*.2))
            w.egg('Fringe',(-.046,0,1.682),(.054,.077,.037),'Hair',14,6,(.09,.16,.12))

    def export(self,proxy=None):
        self.torso()
        self.limbs()
        self.head()
        stem='vehicle_'+KEYS[self.kind]
        summary=self.w.export(stem,humanoid=self.skeleton)
        assert summary['batches']==(3 if self.hero else 1)
        assert abs(summary['baseBounds'][0][2])<.006
        if not self.detail:return dissect(stem)
        finish(self,stem,summary,proxy)
        self.skeleton.editable()
        self.w.save(stem,(0,0,.91),(-5,-3,.81),2.86)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    staging=PROJECT/'qa'/'tmp'/'vehicle'/'people'
    staging.mkdir(parents=True,exist_ok=True)
    vehicle_tools.RUNTIME=vehicle_tailor.RUNTIME=staging
    for i,name in enumerate(KEYS):
        if not args or name in args:
            lod=Person(i,False).export() if i else None
            Person(i).export(lod)
            filename='vehicle_'+name+'.glb'
            (staging/filename).replace(RUNTIME/filename)
