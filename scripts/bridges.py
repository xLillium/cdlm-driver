"""Separated deck and underpass profiles. Local metres in the game X,Z plane.

Heights are fitted to LiDAR-HD terrain + height samples, RGE ALTI and the BD
TOPO road Zs around each end. The gap below the decks and parapet details are
estimated. These are survey corrections to existing OSM ways, never new links.
"""
from geo import *
from meshpack import Batch,tint
from scipy.ndimage import gaussian_filter
# NGF start, end, extra crown, footway/kerb per side, deck depth, structure type
DECKS={
 39195014:(46.36,46.76,.04,1.02,.54,'stone'),
 110197385:(44.07,44.15,.01,.88,.54,'metal'),
 170449414:(45.11,45.06,.02,1.24,.62,'stone'),
 170449416:(45.12,45.38,.03,.38,.45,'metal'),
 170450261:(44.71,44.67,.10,.95,.94,'metal'),
 170471922:(48.60,47.45,.04,1.12,.92,'metal'),
 170471923:(50.62,51.10,.33,1.18,1.12,'metal'),
 314444978:(49.96,48.36,.00,1.53,.79,'stone'),
 338055450:(42.20,42.15,.02,.28,.40,'stone'),
 338055456:(42.61,42.54,.02,1.12,.54,'stone'),
 345784971:(42.23,41.98,.01,.27,.39,'stone'),
 345784972:(42.91,42.68,.02,.30,.40,'stone'),
 1530865025:(44.15,44.21,.02,.67,.40,'metal'),
 # Three A85 overpasses and two stream bridges. Heights from class 17
 # LiDAR returns along the deck. Approach widths by BD TOPO road association.
 109838307:(102.26,102.25,.01,.88,.84,'metal'),
 181096269:(99.13,98.61,.02,1.05,.82,'metal'),
 300238040:(79.72,79.75,.02,.85,.82,'metal'),
 355571889:(41.36,41.43,.04,.32,.38,'stone'),
 1102698834:(58.74,58.62,.02,.26,.38,'stone'),
 1530865022:(40.45,40.46,.01,.28,.38,'stone'),
 90701635:(40.22,40.34,.04,.47,.42,'metal'),
 108742522:(103.24,103.21,.03,.87,.82,'metal'),
 834781437:(40.31,40.33,.02,.22,.38,'stone'),
 1142040479:(62.19,62.24,.02,.20,.42,'stone'),
 1487358678:(48.55,48.57,.01,.21,.33,'stone'),
 1537200364:(42.93,42.96,.01,.54,.39,'metal')
}
SEPARATE={108742522,109838307,181096269,300238040,314444978,110197385,170471923,170471922,170450261,39195014,170449414}
def explicit_height(key,f):
    a,b,c,*_=DECKS[key]
    return a+(b-a)*f+c*4*f*(1-f)
def correct(way,arr,h):
    key=way['id']
    if key in DECKS:
        # Keep the original direction and bends on each way.
        s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(arr,axis=0),axis=1))]
        h[:]=explicit_height(key,s/s[-1])
        way['deck']={'walk':DECKS[key][3],'depth':DECKS[key][4],'kind':DECKS[key][5],'free':key in SEPARATE}
    # Clear the bore below the Mistrais bridge and Daudère road bridge.
    # Charles VIII is over the covered end of the river, which continues
    # beneath the next segment of the street in the LiDAR terrain class.
    patches=[({89117680,89125726},-390.73,-181.06,42.23,.008,-.009,14,30),
             ({314428441},1312.37,-161.67,39.82,.002,0,15,28),
             ({338055455,39195356},13.98,-79.57,42.54,.002,.006,12,23),
             ({314444977,1266625482},-390.73,-181.06,49.05,.041,-.056,23,37)]
    for keys,x,z,y,gx,gz,radius,feather in patches:
        if key in keys:
            delta=arr-[x,z];d=np.linalg.norm(delta,axis=1)
            blend=np.clip((feather-d)/(feather-radius),0,1)
            h+=(y+delta[:,0]*gx+delta[:,1]*gz-h)*blend
def join_ends(data,nodes,rows,height):
    # A road sharing a bridge abutment inherits the deck grade for a few metres.
    ends={}
    for way,arr,h,cuts in rows:
        key=way['id']
        if key not in DECKS:continue
        L=np.linalg.norm(arr[0]-arr[-1])
        for i,j in [(0,1),(-1,-2)]:
            k=way['ns'][i]
            ends[k]=(h[i],(h[i]-h[j])/max(.01,np.linalg.norm(arr[i]-arr[j])))
            height[k]=h[i]
    for way,arr,h,cuts in rows:
        if way['id'] in DECKS:continue
        for i in [0,-1]:
            n=way['ns'][i]
            if n not in ends:continue
            base,slope=ends[n]
            d=np.linalg.norm(arr-arr[i],axis=1)
            f=np.clip((12-d)/8.,0,1)
            h+=(base+np.clip(slope,-.1,.1)*d-h)*(f*f*(3-2*f))
            for n,j in zip(way['ns'],cuts):
                if f[j]>.3:height[n]=h[j]

def set_abutments(data,field,road_dist):
    # Anchor both ends exactly. In the gap the terrain follows the lower road,
    # rail or river. It never uses an average of the two traffic levels.
    for w in data['ways']:
        if 'deck' not in w:continue
        key=w['id'];p=np.asarray(w['p'])[:,:2]
        a=p[0];b=p[-1];axis=b-a;L=np.linalg.norm(axis);axis/=L
        R=np.array([-axis[1],axis[0]])
        W=w['width']*.5+w['deck']['walk']
        xs,zs=np.floor(np.min(p,axis=0)+MID-W-8).astype(int)
        xe,ze=np.ceil(np.max(p,axis=0)+MID+W+8).astype(int)
        z,x=np.mgrid[zs:ze,xs:xe]
        pts=np.stack([x,z],axis=-1)-MID-a
        u=pts@axis;v=np.abs(pts@R)
        surface=field[zs:ze,xs:xe];dist=road_dist[zs:ze,xs:xe]
        d=np.maximum.reduce([-u,u-L,v-W])
        profile=explicit_height(key,u/L)
        if key in SEPARATE:
            f=np.clip(1-(d-1.0)/4,0,1)*np.clip(3.4-np.minimum(u,L-u),0,1)
            # Crop riverbank or embankment from the underpass opening.
            if key==314444978:
                # The two streets meet at an oblique angle under the bridge.
                lower=np.array([-.385,-.923]);cross=pts+(a-[-390.728,-181.058])
                side=np.abs(cross@[-lower[1],lower[0]])
                e=np.clip((5.5-side)/1.7,0,1)*np.clip((11-np.abs(cross@lower))/3,0,1)
                floor=42.23+cross[:,:,0]*.008-cross[:,:,1]*.009
                surface+=(floor-surface)*e
                f*=1-e
            elif key==110197385:
                cross=pts+(a-[1312.37,-161.67])
                side=np.abs(cross@[.087,.996])
                e=np.clip((3.45-side)/.95,0,1)*np.clip((16.-np.abs(cross@[.996,-.087]))/3,0,1)
                surface+=(39.82-surface)*e
                f*=1-e
        else:f=np.clip(1-d/2.5,0,1)
        surface+=(profile-surface)*f
        dist[:]=np.minimum(dist,np.maximum.reduce([-u,u-L,v-w['width']*.5]))

def build_decks(data,mesh):
    for w in data['ways']:
        if 'deck' not in w:continue
        key=w['id'];sep=key in SEPARATE
        rows=np.array(w['p'])
        L=np.linalg.norm(np.diff(rows[:,:2],axis=0),axis=1).sum()
        half=w['width']*.5
        a,b,c,walk,dep,kind=DECKS[key]
        W=half+walk
        road=Batch();paving=Batch();stone=Batch();iron=Batch()
        def xyz(s,off,y=0):
            q,d=linepos(rows,s)
            return [q[0]-off*d[1],q[2]+y,q[1]+off*d[0]]
        def band(bat,s,t,o1,h1,o2,h2,col,rpt=2,reverse=False):
            dz=np.hypot(o1-o2,h1-h2)/rpt
            bat.face([xyz(s,o1,h1),xyz(s,o2,h2),xyz(t,o2,h2),xyz(t,o1,h1)],col,
                      [(0,s/rpt),(dz,s/rpt),(dz,t/rpt),(0,t/rpt)],reverse)
        def strip(bat,s,t,l,r,top,bot,col,rpt=2):
            band(bat,s,t,l,top,r,top,col,rpt)
            band(bat,s,t,r,bot,l,bot,col*.60,rpt)
            band(bat,s,t,l,bot,l,top,col*.91,rpt)
            band(bat,s,t,r,top,r,bot,col*.85,rpt)
            for i,f in [(s,True),(t,False)]:
                bat.face([xyz(i,l,top),xyz(i,r,top),xyz(i,r,bot),xyz(i,l,bot)],col,flip=f)
        line=np.linspace(0,L,int(np.ceil(L/1.35))+1)
        color=tint([183,174,151]) if kind=='stone' else tint([170,168,162])
        dark=tint([54,72,78]);light=tint([116,130,131])
        for s,t in zip(line[:-1],line[1:]):
            if sep:
                band(road,s,t,-half,0,half,0,[.90]*3,4.2)
                band(stone,s,t,W,-dep,-W,-dep,color*.55)
            for sign in (-1,1):
                o=sign*W;inn=sign*half
                if sep:
                    band(paving,s,t,inn,.108,o,.108,[.89]*3,2.4,sign<0)
                    band(stone,s,t,inn,-.04,inn,.109,color,2,sign>0)
                    band(stone,s,t,o,.108,o,-dep,color,2,sign<0)
                if kind=='stone':
                    if key in (345784971,345784972):
                        # Under the limestone cap, carry the fabric down to
                        # the new bank. The thicknesses are estimates.
                        strip(stone,s,t,o-.172,o+.172,.066,-.15,color*.91)
                        strip(stone,s,t,o-.124,o+.124,-.149,-dep,color*.68)
                        if s<1.38 or L-t<1.38:
                            strip(stone,s,t,o-.147,o+.147,-dep+.014,-2.62,color*.47)
                    strip(stone,s,t,o-.125,o+.125,.882,.065,color)
                    strip(stone,s,t,o-.165,o+.165,.99,.879,color*1.14)
                else:
                    for low,high in [(.37,.408),(.70,.74),(1.051,1.127)]:
                        strip(iron,s,t,o-.042,o+.042,high,low,light if high>1 else dark)
                    strip(stone,s,t,o-.14,o+.14,.26,.02,color)
        if kind!='stone':
            for sign in (-1,1):
                o=sign*W
                for s in np.linspace(.08,L-.08,int(np.ceil(L/1.74))+1):
                    strip(iron,s-.043,s+.043,o-.046,o+.046,1.075,.23,dark)
        if sep:
            # Abutments are tucked inside the earth at either end.
            for s,t in [(0,.68),(L-.68,L)]:
                strip(stone,s,t,-W,W,-dep*.93,-9,color)
            if L>45:
                for s in [L*.31,L*.68]:
                    for off in [-2.7,2.7]:strip(stone,s-.56,s+.56,off-.55,off+.55,-dep*.92,-14,color)
        road.flush(mesh,'road','base',1400)
        paving.flush(mesh,'paving','base',900)
        stone.flush(mesh,'stone','street',870)
        iron.flush(mesh,'detail','street',370)
