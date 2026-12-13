"""Folds, palette work, ray-tested self-shadow and export for the walkers."""
from vehicle_tools import *
from mathutils.bvhtree import BVHTree
from math import atan2, exp
from vehicle_coachwork import StationLine

def bell(t):
    return exp(-t*t)

def refine(rows,step=.016):
    line=StationLine(rows)
    out=[rows[0]]
    index=[0]
    for a,b in zip(rows,rows[1:]):
        if b[0]-a[0]>step*1.24:
            for z in steps(max(2,round((b[0]-a[0])/step)),a[0],b[0])[1:-1]:
                out.append((z,*line(z)))
        index.append(len(out))
        out.append(b)
    return out,index

class Tailor(Forge):
    """Warp trims and hems by the same cloth field as the garment."""
    def __init__(self,name,kind,detail):
        self.kind=kind
        self.detail=detail
        self.woman=kind in (2,4,6)
        super().__init__(name,driver=True)

    def mesh(self,name,pts,faces,mat,**options):
        k=self.kind
        limb=self.part
        sleeve=limb.startswith('Upper')
        leg=limb.startswith('Thigh')
        torso=limb in ('Hips','Spine','Chest')
        woman=self.woman
        if k and limb=='Head':
            # Skull vault height is measured from the plane above the brow.
            # Leave the eyelids, eyes and the neck attachment unscaled.
            pts=[(x,y,z-.168*max(0,z-1.621)) for x,y,z in pts]
        if sleeve or leg or torso:
            shifted=[]
            for x,y,z in pts:
                # The clavicle slopes off toward the humeral head. The
                # waist, inseam and shoe contacts stay common to every rig.
                if sleeve:
                    s=1 if y>0 else -1
                    ay=s*y
                    off=ay-.197
                    t=atan2(off,x)
                    if self.detail:
                        cuff=bell((z-.963)/.08)
                        elbow=bell((z-1.11)/.081)
                        shoulder=bell((z-1.349)/.073)
                        dr=(.0023*cuff*sin(99*z+2.6*sin(t-.7))+
                           .0039*elbow*sin(121*z+3.7*sin(t+.62)+.47*s)+
                           .0017*shoulder*sin(81*z+2*t)+.0013*sin(7*t+9*z)*(.43+.57*elbow))
                        dr*=.5+.5*bell((cos(t)-.56)/.674)
                        dr*=ease((z-.868)/.063)*ease((1.469-z)/.044)
                        x+=dr*cos(t)
                        y+=s*dr*sin(t)
                    fac=.928 if woman else (.97 if k==1 else 1)
                    x*=fac
                    y=s*(.197+(s*y-.197)*fac)
                    z-=.013*ease((z-1.347)/.111)*ease((ay-.13)/.064)
                elif leg:
                    if self.detail:
                        s=1 if y>=0 else -1
                        t=atan2(abs(y)-.099,x)
                        knee=bell((z-.502)/.088)
                        ankle=bell((z-.192)/.081)
                        thigh=bell((z-.759)/.103)
                        dr=(.0035*knee*sin(104*z+3.2*cos(t-.26)+1.2*s)*(.72+.38*cos(t))+
                            .0032*ankle*sin(121*z+3.9*sin(t+.41)+1.4*s)+
                            .00145*thigh*sin(83*z+3.1*cos(t+.43))+
                            .00137*sin(6*t+12*z)+.00128*cos(9*t-7*z))
                        dr*=ease((z-.105)/.032)*ease((.849-z)/.067)
                        x+=dr*cos(t)
                        y+=dr*s*sin(t)
                elif torso:
                    if self.detail:
                        a=atan2(y/.157,x/.116)
                        waist=bell((z-1.108)/.086)
                        flank=bell((z-1.22)/.126)
                        chest=bell((z-1.34)/.102)
                        dr=(.0033*waist*sin(89*z+3.3*sin(2*a)+1.81*sin(a))+
                            .0031*flank*sin(5*a+8*z+sin(2*a))+
                            .00139*chest*sin(77*z+3.3*sin(3*a-.43))+
                            .00188*chest*sin(8*a+18*z)+.00107*sin(11*a-5.8*z))
                        dr*=.36+.65*abs(sin(a))
                        if k==6:
                            dr+=.0033*sin(91*z+2*cos(2*a))
                        dr*=ease((1.489-z)/.045)*ease((z-.965)/.078)
                        if not k:dr*=.63
                        x+=dr*cos(a)
                        y+=dr*sin(a)
                    if woman:
                        y*=1-.063*ease((z-1.227)/.19)
                        x*=1-.045*bell((z-1.056)/.123)
                shifted.append((x,y,z))
            pts=shifted
        return super().mesh(name,pts,faces,mat,**options)


def decode(file):
    data=file.read_bytes()
    size=struct.unpack_from('<I',data,12)[0]
    return json.loads(data[20:20+size]),data[28+size:]

def dissect(stem):
    src,blob=decode(RUNTIME/(stem+'.glb'))
    def attr(i):
        desc=src['accessors'][i]
        view=src['bufferViews'][desc['bufferView']]
        fmt={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[desc['componentType']]
        return np.frombuffer(blob,fmt,offset=view['byteOffset'],
                 count=view['byteLength']//np.dtype(fmt).itemsize).reshape((desc['count'],-1)).copy()
    batches=[]
    for primitive in src['meshes'][0]['primitives']:
        attrs={k:attr(i) for k,i in primitive['attributes'].items()}
        batches.append((primitive['material'],attrs,attr(primitive['indices'])))
    return (src,attr(src['skins'][0]['inverseBindMatrices']),batches)


def shadow_field(parts):
    # Stable Fibonacci hemisphere directions. A short ray range picks up
    # collars, cuffs, hair roots, saddle seams and the recesses of the face.
    points,triangles=[],[]
    count=0
    for _,attrs,idx in parts:
        pos=attrs['POSITION']
        points.extend(pos.tolist())
        triangles.extend((idx.reshape((-1,3)).astype(np.int32)+count).tolist())
        count+=len(pos)
    tree=BVHTree.FromPolygons(points,triangles,all_triangles=True)
    directions=[]
    for i in range(34):
        a=i*2.39996323
        z=(i+.5)/17-1
        radius=sqrt(max(0,1-z*z))
        directions.append(V((radius*cos(a),z,radius*sin(a))))
    values=[]
    for _,attrs,_ in parts:
        results=[]
        for pos,n in zip(attrs['POSITION'].tolist(),attrs['NORMAL'].tolist()):
            p=V(pos)
            ns=V(n)
            p+=ns*.00112
            total=0
            occluded=0
            for d in directions:
                facing=ns.dot(d)
                if facing<.045:continue
                total+=facing
                dist=tree.ray_cast(p,d,.104)[3]
                if dist is not None:
                    occluded+=facing*(1-dist/.104)**2
            results.append(1-.752*occluded/max(.001,total))
        values.append(np.array(results,dtype=np.float32))
    return values

def face_tone(pos,skin,k):
    x,y,z=pos.T
    a=np.abs(x)
    f=np.clip((-z-.018)/.048,0,1)*skin
    age=[0,.17,.87,.73,.19,.26,.45][k]
    def g(cx,cy,sx,sy):
        return np.exp(-((a-cx)/sx)**2-((y-cy)/sy)**2)*f
    tint=np.ones_like(pos)
    tint-=g(.032,1.601,.023,.013)[:,None]*[.167,.212,.231]
    tint-=g(.032,1.588,.015,.006)[:,None]*[.063,.091,.106]
    tint-=g(.013,1.549,.008,.003)[:,None]*[.11,.138,.119]
    tint+=g(.042,1.568,.026,.016)[:,None]*[.114,-.051,-.052]
    tint+=g(0,1.56,.014,.017)[:,None]*[.097,-.038,-.045]
    tint+=g(.011,1.644,.037,.023)[:,None]*[.048,.025,.017]
    tint-=g(.024,1.534,.004,.007)[:,None]*[.108,.163,.161]
    if k in (1,3,5):
        edge=1.521+.0035*np.cos(130*x)+.052*(a/.072)**2
        stubble=np.clip((edge-y)/.011,0,1)*np.clip((y-1.482)/.014,0,1)*f
        noise=.908+.092*np.sin(4892*y+z*7347+173*x)
        tint*=1-stubble[:,None]*np.array([.46,.431,.39])*noise[:,None]
    tint-=age*g(.047,1.593,.015,.004)[:,None]*[.066,.076,.083]
    # Fine expression lines catch grazing light. Their strength is specific
    # to the wearer, so younger and older faces can share the pore texture.
    for j in range(3):
        wave=1.626+j*.006+.003*np.cos(62*x+.18*j)+.0007*np.sin(238*x+2*j)
        amount=g(.017,wave,.024,.00145)[:,None]
        tint-=age*age*amount*[.087,.126,.133]
    crease=.0165+(1.552-y)*.413
    tint-=age*g(crease,1.539,.002,.013)[:,None]*[.11,.132,.146]
    return tint

def finish(person,stem,stats,proxy=None):
    """Pack near and far draws onto one skeleton with normalized colours."""
    src,bind,near=dissect(stem)
    ao=shadow_field(near)
    out=[]
    src['accessors']=[]
    src['bufferViews']=[]
    src['meshes']=[]
    buffer=bytearray()
    def append(a,dtype,shape,target=None,normalized=False,limits=False):
        a=np.ascontiguousarray(a,dtype=dtype)
        slot=len(src['accessors'])
        view={'buffer':0,'byteOffset':len(buffer),'byteLength':a.nbytes}
        if target:view['target']=target
        src['bufferViews'].append(view)
        row={'bufferView':slot,'type':shape,'count':len(a),
             'componentType':{'<f4':5126,'<u4':5125,'<u2':5123,'u1':5121}[dtype]}
        if normalized:row['normalized']=True
        if limits:row.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        src['accessors'].append(row)
        buffer.extend(a.tobytes())
        buffer.extend(b'\0'*(-len(buffer)%4))
        return slot
    src['skins'][0]['inverseBindMatrices']=append(bind,'<f4','MAT4')
    palette=person.palette
    def add_mesh(parts,high):
        primitives=[]
        for i,(mat,attrs,idx) in enumerate(parts):
            xyz=attrs['POSITION']
            rgb=attrs['COLOR_0']
            n=len(xyz)
            dye=np.zeros((n,4),np.uint8)
            matches={}
            for name in ('Coat','Trim','Denim','Shirt','Skin','Shoe','Leather','Hair','Hair shade','Hair sun','Hair mid','Lid','Lip','Lip glow','Scarf','Sclera','Iris'):
                if name in palette:color=linear(palette[name])
                elif name in person.w.coats:color=person.w.coats[name][0]
                else:continue
                matches[name]=np.max(np.abs(rgb-np.array(color)),axis=1)<.00001
            for j,name in enumerate(('Coat','Trim','Denim')):
                dye[matches[name],0]=j+1
            cloth=matches['Coat']|matches['Trim']|matches['Shirt']
            new_rgb=rgb.copy()
            if high:
                shadow=ao[i]
                new_rgb*=shadow[:,None]
                if person.kind:
                    new_rgb*=face_tone(xyz,matches['Skin'],person.kind)
                    mask=matches['Hair']
                    x,y,z=xyz[mask].T
                    a=np.arctan2(x,-z)
                    # Interleaved streaks on the crown follow the parting.
                    k=person.kind
                    t=(y-1.62)/.12
                    if k==1:phase=a-.92*t+.082*np.sin(4.7*t)-.086*np.sin(a*2)
                    elif k==2:phase=a-.143*np.sin(a)*np.sin(pi*t)
                    elif k==4:phase=a-.241*t-.073*np.sin(8*t+3*a)
                    else:phase=a+.108*np.sin(a)*np.sin(7*t+2*a)+.041*np.sin(13*t+4*a)
                    shade=1+.171*np.sin(24*phase)+.118*np.cos(41*phase)+.085*np.sin(13*phase)
                    if k==5:shade=1+.21*np.sin(34*a+56*t)*np.sin(17*a-23*t)
                    if k==2:shade=.91+.64*(shade-1)
                    new_rgb[mask]*=shade[:,None]
                dye[:,2]=np.rint(shadow*255)
                dye[:,1]=np.where(cloth,1,np.where(matches['Denim'],2,
                       np.where(matches['Skin'],3,np.where(matches['Shoe']|matches['Leather'],4,0))))
                uv=np.empty((n,2),np.float32)
                # Eight bands in the runtime textile atlas. Texture is woven
                # in rest space so it moves with the skinned silhouette.
                uv[:,0]=(xyz[:,0]+.79*xyz[:,2]+1.11)*.429
                uv[:,1]=.037+.503*xyz[:,1]
                if person.kind:
                    dye[matches['Scarf'],1]=1
                    dye[matches['Lid']|matches['Lip']|matches['Lip glow'],1]=3
                    # The face receives a cylindrical UV projection and the
                    # hair uses coordinates running along the combed waves.
                    face=(xyz[:,1]>1.485)&matches['Skin']
                    fx,fy,fz=xyz[face].T
                    dye[face,1]=6 if k in (1,3,5) else 5
                    uv[face,0]=.125+.25*np.clip(np.arctan2(fx,-fz)*.27,-.488,.488)
                    uv[face,1]=np.clip((fy-1.482)*4.75,.026,.972)
                    dye[mask,1]=7
                    uv[mask,0]=.5+.45*phase/tau
                    uv[mask,1]=.038+.91*np.clip((y-1.42)*3.1,0,1)
                    # Tint the overhang of the eyelid and the limbal ring.
                    eye=matches['Sclera']|matches['Iris']
                    eye_z=xyz[eye,1]-(1.601 if k%2==0 else 1.5995)
                    new_rgb[eye]*=(.78-.206*np.clip(eye_z*353,-1,1))[:,None]
                uv[:,1]=(dye[:,1].astype(np.float32)+uv[:,1])*.125
            else:
                dye[:,2]=255
            rgba=np.column_stack([np.rint(np.clip(new_rgb,0,1)*65535),np.full(n,65535)])
            weights=np.rint(attrs['WEIGHTS_0']*255).astype(np.uint8)
            weights[:,0]=255-weights[:,1]
            attr={'POSITION':append(xyz,'<f4','VEC3',34962,False,True),
                  'NORMAL':append(attrs['NORMAL'],'<f4','VEC3',34962),
                  'COLOR_0':append(rgba,'<u2','VEC4',34962,True),
                  'JOINTS_0':append(attrs['JOINTS_0'],'u1','VEC4',34962),
                  'WEIGHTS_0':append(weights,'u1','VEC4',34962,True),
                  '_DYE':append(dye,'u1','VEC4',34962)}
            if high:
                attr['TEXCOORD_0']=append(np.rint(np.clip(uv,0,1)*65535),'<u2','VEC2',34962,True)
            idx_type='<u2' if n<65536 else '<u4'
            primitives.append({'attributes':attr,'indices':append(idx,idx_type,'SCALAR',34963),'material':mat})
        src['meshes'].append({'name':'Portrait' if high else 'Street','primitives':primitives})
    add_mesh(near,True)
    if proxy:
        low=proxy[2]
        add_mesh(low,False)
        src['nodes'][0]['children'].append(len(src['nodes']))
        src['nodes'].append({'mesh':1,'name':'StreetLOD','skin':0})
        stats['lodTriangles']=sum(len(p[2])//3 for p in low)
    src['buffers'][0]['byteLength']=len(buffer)
    src['skins'][0]['name']='Langeais resident' if person.kind else 'RIVE driver'
    head=json.dumps(src,separators=(',',':'),allow_nan=False).encode()
    head+=b' '*(-len(head)%4)
    path=RUNTIME/(stem+'.glb')
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(head)+len(buffer),len(head),b'JSON')
                    +head+struct.pack('<I4s',len(buffer),b'BIN\0')+buffer)
    stats['size']=path.stat().st_size
    stats['bones']=len(person.skeleton.names)
    stats['minAO']=min(float(x.min()) for x in ao)
    (CHECKS/(stem+'.json')).write_text(json.dumps(stats,indent=2)+'\n')
    print('FINISHED',stem,stats['size'],'bytes',stats['triangles'],'triangles',flush=True)
