"""Calibrations in Lambert metres from IGN point clouds, parcel limits and aerials.

Negative sample numbers represent intermediate survey vertices. Original OSM
way and junction IDs survive. See lotissements.py for the dual interpretation
of the pedestrian and motor surfaces through the Fougerais estate.
Run qa/lane-checks.py on the pre/post grids to inspect the occupied cross-sections.
"""
import numpy as np
from geo import LineString,Polygon,pack,polys,shp

# Corrections are estimates based on the named IGN 3D centreline or, in a
# narrow alley, the observed free space between walls. x east, z south.
SHIFTS={
 # Outer residential sectors. Compare qa/survey.py with the occupied faces in
 # 381691, 326408, 326639, 326648, 326369, 329840 and 381772.
 1052634542:(1558.0,796.495),1052635300:(1591.1,785.795),
 12167549835:(-3453.2,1486.73),1261812957:(-3459.4,1475.095),1261812969:(-3470.18,1460.57),
 2343202528:(-1507.78,-1255.98),2343202529:(-1507.60,-1263.11),2343202530:(-1502.93,-1300.203),
 2388707315:(-1759.84,-1725.465),9988426709:(-1753.46,-1727.65),2388707319:(-1746.73,-1730.49),2388707322:(-1725.06,-1741.64),
 2388707323:(-1714.9,-1745.38),
 5304556553:(-3403.35,1479.06),5304556547:(-3397.8,1472.395),5304556552:(-3388.03,1468.38),5304556551:(-3346.7,1450.595),
 10090435333:(1923.57,-2217.62),10090435332:(1958.21,-2215.61),
 2388763447:(1892.21,622.79),2388763442:(1864.63,637.91),
 # Saint-Laurent church entrance, retain the pavement at the buttress.
 5909985159:(-549.34,-349.81),
 # 4815069, Rue de l'Aireau Douet
 1052635203:(340.71,1137.30), 
 # Rue Dunois, wall of 327618 and 14613690
 1253740080:(25.17,-193.34),9988400111:(44.72,-205.84),9988400099:(51.64,-209.28),
 # Séraphine Prince, gap alongside 327294
 1253740101:(-108.97,-168.42),1253740188:(-104.52,-172.19),1253740127:(-99.95,-176.76),
 # 4815007, Roche Allard. OSM inherited a low resolution GPS trace.
 469455354:(-980.98,-130.21),469455355:(-959.76,-157.18),
 # 4814863, Impasse des Figuiers
 3203187755:(213.70,-319.62),3203187757:(228.37,-326.01),
 # 13490363 and boundaries of 327693, Moulin Rouge
 3203187689:(4.46,-144.86),3203187683:(19.61,-127.43),3203187681:(23.12,-122.71),
 # 4814973, near 327934
 3204827207:(-949.67,-247.18),3204827212:(-939.98,-261.42),
 # 4814914, near Allée de la Douve no. 327256
 1948969290:(-158.56,-41.43),1948969348:(-122.47,-58.25),
 # 4813491, Mulotière
 10052155015:(1452.36,-1031.78),10052155014:(1466.24,-1053.32),
 # Mort Vous Êtes, return of 328117
 1033854394:(-599.99,-583.78),1033854199:(-593.61,-571.05),
 1033854317:(-577.56,-545.86),1033854346:(-566.94,-537.61),
 # Ends of gravel section of Ruelle de Saint-Laurent 13515638
 3203187871:(-578.80,-369.71),3203187870:(-597.77,-356.26)
}
SAMPLES={
 (549127831,5304556552):[(-3358.5,1456.295),(-3350.70,1452.695)],
 (230358813,9988426710):[(-1768.0,-1722.105)],
 (225552015,2343202529):[(-1507.38,-1270.72),(-1507.10,-1277.605),(-1504.534,-1293.643)],
 (1102698135,10090435333):[(1938.42,-2215.88),(1945.28,-2215.42)],
 (1420912976,2388763447):[(1888.30,624.095)],
 (170449415,3203187873):[(-555.29,-363.74),(-552.70,-355.60)],
 # (way, beginning node): additional surveyed vertices in OSM order
 (90701628,1052635203):[(335.50,1084.10),(331.60,1064.20)],
 (109508026,1253740080):[(35.92,-200.25)],
 (164840798,469455354):[(-962.10,-153.605)],
 (314270683,3203187755):[(218.32,-321.70),(222.37,-323.79),(225.45,-324.97)],
 (314270685,3203187689):[(10.87,-136.90)],
 (314436759,3204827205):[(-951.35,-240.93),(-950.92,-244.04)],
 (314436759,3204827207):[(-946.94,-252.17),(-945.30,-254.40)],
 (345784973,1948969290):[(-148.84,-46.90)]
}
SOURCES={
 90701656:'IGN 4813636',110498315:'IGN 4816305',225552015:'IGN 4814575',
 230358813:'IGN 4814581',549127831:'IGN 4816301 and 14611437',
 1102698135:'BD ORTHO / 329840',1420912976:'IGN 18639946',
 170449415:'BD ORTHO / 328329 and 328210',
 90701628:'IGN 4815069',109508026:'LiDAR / 14613690',109508027:'LiDAR / 327294',
 164840798:'IGN 4815007',314270683:'LiDAR / 4814863',314270685:'LiDAR / 13490363',
 314270687:'IGN 13515638 + sentiers 14395104 and 13515639',
 314436759:'LiDAR / 4814973',345784973:'LiDAR / 4814914',1097802538:'IGN 4813491',
 1266625484:'LiDAR / 328117'
}
# Allée du Champ de la Motte. From the transitions in intensity of ground
# returns measured in transverse strips (qa/curbfit.py) and the orthophoto.
# The two end junctions remain fixed, as do the ids of both pedestrian ties.
MOTTE=109834634
MOTTE_CONTROL={5337051676:(111.16,-613.27),1256365057:(156.683,-636.231),
               5337051672:(184.925,-649.269),1256365037:(189.666,-651.034),
               1256365022:(232.567,-662.757)}
SHIFTS.update(MOTTE_CONTROL)
SOURCES[MOTTE]='IGN LiDAR HD / BD ORTHO'
SAMPLES.update({
 (MOTTE,5337051676):[(116.42,-615.67),(123.72,-619.11),(129.98,-622.24),
                     (136.20,-625.46),(142.44,-628.63),(148.58,-632.03)],
 (MOTTE,1256365057):[(161.01,-638.50),(167.30,-641.57),(173.64,-644.54),(180.06,-647.34)],
 (MOTTE,1256365037):[(193.26,-652.27),(199.97,-654.27),(206.69,-656.23),
                     (213.47,-657.99),(220.26,-659.70),(227.05,-661.42)],
 (MOTTE,1256365022):[(240.64,-664.73),(247.51,-666.11)]
})
def adjust(data,nodes):
    import mistrais,lotissements,boyer,juillet,martin
    boyer.adjust(data,nodes,SHIFTS,SAMPLES,SOURCES)
    juillet.adjust(data,nodes,SHIFTS,SAMPLES,SOURCES)
    martin.adjust(data,nodes,SHIFTS,SAMPLES,SOURCES)
    lotissements.adjust(data,nodes,SHIFTS,SAMPLES,SOURCES)
    mistrais.adjust(data,nodes,SHIFTS,SAMPLES,SOURCES)
    for path in data.get('paths',[]):
        if path['id'] not in (552850142,552850146):continue
        pts=path['pts']
        for i in [0,-1]:
            for key,point in MOTTE_CONTROL.items():
                if key in nodes and np.linalg.norm(nodes[key]-pts[i])<.025:
                    pts[i]=list(point)
    for key,p in SHIFTS.items():
        if key in nodes:
            assert np.linalg.norm(nodes[key]-p)<4.0,('Check OSM alignment',key)
            nodes[key]=np.asarray(p)
    sample=-5000
    for way in data['ways']:
        k=way['id']
        if k not in SOURCES:continue
        way['alignment']=SOURCES[k]
        if k==MOTTE:
            way.update(width=5.43,source='lidar')
        ns=[]
        for n in way['ns']:
            ns.append(n)
            for xz in SAMPLES.get((k,n),[]):
                nodes[sample]=np.asarray(xz);ns.append(sample);sample-=1
        way['ns']=ns
        if k==314270687:
            # The walled south leg narrows to 1.81 m between building faces.
            # IGN identifies it as two sentiers. The northern lane remains
            # open by car. The surveyed path retains its original connection.
            foot=[nodes[ns[2]],[-595.4,-352.205],[-591.3,-348.305],[-585.4,-344.105],
                  [-580.28,-339.16],[-576.90,-336.72],[-570.5,-330.805],nodes[ns[-1]]]
            data['paths'].append(dict(type='footway',pts=pack(foot),area=False,id=k,
                name=way['name'],surface='compacted',bridge=False,private=False))
            way.update(ns=ns[:3],width=3.12,paved=False,source='photo')
    return data,nodes

PASSAGE='batiment.327595'
def passage(data):
    from geo import WIDE
    # The Rue Falloux access under the L-shaped block has an OSM
    # tunnel=building_passage. Preserve its floor above the opening.
    p=np.asarray(next(w for w in data['ways'] if w['id']==356023236)['p'])
    a,b=p[0,:2],p[-1,:2]
    tangent=(b-a)/np.linalg.norm(b-a)
    cut=LineString([a-5*tangent,b+5*tangent]).buffer(1.733 if WIDE else 1.94,cap_style='flat')
    return cut,round(float(np.max(p[:,2]))+3.06,2)

# Length of the painted lane split between a two-way carriageway and the
# separate lanes in the map. Estimates from BD ORTHO and alignment of the
# centre lines 10-25 m into the fork, in metres. Shared node ids are unchanged.
SPLITS={
 253999659:9,469467824:8,1033793031:9,10863194438:8,1826041352:20,
 244026483:20,244026464:29,1826014863:6.5,1826041359:13,
 2317093437:14,244026468:15,9856121354:5,469467830:10
}
def lane_transitions(data,nodes):
    joins={}
    for key,ds in SPLITS.items():
        legs=[w for w in data['ways'] if key in (w['ns'][0],w['ns'][-1])]
        incoming,=[w for w in legs if not w['one']]
        approach=nodes[key]-nodes[incoming['ns'][1 if key==incoming['ns'][0] else -2]]
        side=np.asarray([-approach[1],approach[0]])/np.linalg.norm(approach)
        half=min(1.7,incoming['width']*.236) if incoming['width']>=4.2 else 0
        for w in legs:
            if w is incoming:continue
            sign=1 if w['ns'][0]==key else -1
            joins.setdefault(w['id'],[]).append((sign,side*half*sign,ds))
    data['forks']={str(key):pack(nodes[key]) for key in SPLITS}
    return joins

def spread(coords,transitions):
    if not transitions:return
    along=np.r_[0,np.cumsum(np.linalg.norm(np.diff(coords,axis=0),axis=1))]
    for sign,delta,length in transitions:
        d=along if sign==1 else along[-1]-along
        t=np.minimum(1,d/length)
        coords+=((1-t)**2*(1+.75*t))[:,None]*delta
