"""Fougerais, Racan and the estate opposite the collège.

All station coordinates are metres east/south in the game survey. IGN BD
TOPO, BD ORTHO and LiDAR HD ground classes constrain both edges of the asphalt.
Estimates use the intensity and height breaks in qa/curbfit.py. The buildings
are independent returns fitted in blender_src/residence.py.
"""
from geo import *
import sys
sys.path.append(str(ROOT/'blender_src'))
from residence_site import MIST,RACAN,FOUG,BAS,HAUT,EST,BAYS,PERIMETER

# West to east. Paved geometry follows the classified ground surface, including
# the double bend and the turnaround. Keep both true OSM junction nodes.
WEST=3727582818
EAST=1256360698
PATH=368919205
# Negative segment labels distinguish source data from OSM way numbers.
DRIVE=-4814701
APRON=-13490276
BEND=3727582820
TRACK=[
 (WEST,-41.41,-577.482),(-394001,-37.424,-578.794),(-394002,-31.655,-580.79),
 (-394003,-26.071,-582.924),(-394004,-18.626,-585.852),(-394005,-9.32,-589.512),
 (-394006,-1.875,-592.44),(-394007,9.292,-596.832),(-394008,13.015,-598.296),
 (3727582824,15.87,-599.572),(-394009,18.396,-601.522),(-394010,20.212,-604.071),
 (3727582823,21.32,-607.359),(-394011,21.933,-610.262),(-394012,22.128,-614.335),
 (-394013,22.543,-617.072),(3727582816,23.582,-619.698),(-394014,25.315,-622.228),
 (-394015,31.152,-629.656),(-394016,38.341,-638.598),(-394017,44.926,-646.787),
 (-394018,46.84,-648.99),(-394019,48.199,-649.92),(BEND,49.484,-650.371),
 (-394020,51.036,-650.564),(-394021,52.625,-650.387),(-394022,54.172,-649.874),
 (-394023,55.556,-648.97),(-394024,63.767,-642.351),(-394025,72.539,-635.459),
 (5337233462,77.97,-631.25),(-394026,80.738,-629.752),(-394027,83.099,-628.831),
 (5337233461,85.916,-628.395),(-394028,88.43,-628.276),(-394029,91.317,-628.556),
 (5909985161,97.612,-629.413),(EAST,100.948,-629.944)]
SEAM=next(i for i,row in enumerate(TRACK) if row[0]==BEND)
LINE=[(x,z) for n,x,z in TRACK]
# The footway shares the road corridor, but turns west into the pedestrian
# cut-through opposite Fougerais. Never promote the last part to a street.
WALK=[(100.948,-629.944),(96.799,-632.858),(91.234,-631.90),(86.185,-631.346),
      (82.977,-631.996),(79.811,-633.929),(73.762,-638.789),(65.931,-644.942),
      (56.216,-652.511),(53.424,-654.128),(50.56,-654.616),(46.149,-653.862),
      (38.959,-644.917),(30.419,-634.266),(21.422,-623.26),(19.78,-620.382),
      (18.817,-617.838),(18.428,-614.662),(18.155,-610.742),(17.428,-607.419),
      (16.091,-605.276),(13.282,-603.269),(7.231,-600.946),(-3.137,-596.973),
      (-13.25,-593.065),(-25.287,-588.492),(-33.309,-585.554),(-35.42,-585.519),
      (-37.305,-585.902),(-39.056,-587.521),LINE[0]]
# Shifts are applied to all roads sharing each node. Curved interpolation
# stations leave the original nodes and graph topology available for routing.
REVISE={
 5337233464:(75.269,-732.208),1256360711:(91.717,-665.19),EAST:LINE[-1],
 11434980847:(-67.043,-637.414),5969924397:(-65.391,-633.535),
 3727587026:(-59.558,-619.377),5909985166:(-52.172,-602.731),WEST:LINE[0],
 5909985162:(38.918,-715.795),5909985163:(48.771,-708.113),5909985164:(50.68,-703.021),
 5909985165:(7.094,-646.73),5909985167:(-46.211,-605.508),5909985168:(-14.576,-645.228)}
EXTRA={
 (109834540,5337233464):[(76.91,-726.633),(80.456,-711.886),(84.849,-694.122),
                         (88.441,-679.162)],
 (109834540,1256360711):[(94.147,-655.76),(97.455,-642.18)],
 (109834540,EAST):[(102.25,-623.561)],
 (625984822,5909985162):[(42.486,-713.062),(46.414,-709.969)],
 (625984822,5909985163):[(50.287,-706.321),(50.791,-704.778)],
 (625984822,5909985164):[(49.858,-701.185),(47.129,-697.607),(40.395,-688.909),
                          (28.021,-673.196),(15.029,-656.697)],
 (625984823,5909985166):[(-48.684,-603.738)],
 (625984823,5909985167):[(-44.484,-607.127),(-39.158,-614.215),(-31.417,-623.968)]}
WIDTHS={109834540:5.52,625984822:4.65,625984823:4.83}

def adjust(data,nodes,shifts,samples,sources):
    if not WIDE or WEST not in nodes:return
    foot=next(w for w in data['paths'] if w['id']==PATH)
    points=foot['pts']
    assert np.linalg.norm(nodes[WEST]-points[8])<.025 and np.linalg.norm(nodes[EAST]-points[0])<.025
    # Keep the pedestrian continuation and both sources' provenance intact.
    foot['pts']=[list(p) for p in WALK]+points[9:]
    for n,x,z in TRACK[1:-1]:
        assert n not in nodes or np.linalg.norm(nodes[n]-[x,z])<.035
        nodes[n]=np.array([x,z])
    for key,seq,width,limited in [(DRIVE,TRACK[:SEAM+1],4.84,False),(APRON,TRACK[SEAM:],4.78,True)]:
        # 4814701 is motorable, marked Libre, double sens. 13490276 is still
        # classified Sentier. Preserve the observed asphalt, yield line and
        # drive access without routing traffic across the disputed segment.
        data['ways'].append(dict(id=key,sourceId=PATH,name='',ref='',kind='service',
            source='troncon_de_route.'+str(-key),alignment='IGN LiDAR HD / BD ORTHO',
            access='IGN 4814701' if not limited else 'Uncertain access, excluded from routing',
            ns=[n for n,_,_ in seq],width=width,limit=15,private=limited,one=False,
            ring=False,bridge=False,paved=True))
    shifts.update(REVISE)
    samples.update(EXTRA)
    sources.update({k:'BD ORTHO / LiDAR HD' for k in (*WIDTHS,109836011)})
    for w in data['ways']:
        if w['id'] in WIDTHS:w.update(width=WIDTHS[w['id']],source='lidar')
    for s in data['controls']:
        n=s['id']
        if n in REVISE or n==5909985161:
            for a in data['signs']:
                if a[:2]==[s['x'],s['z']]:
                    a[:]=[97.612,-629.413,'give_way'] if n==5909985161 else [*REVISE[n],s['kind']]
            if n in REVISE:s['x'],s['z']=REVISE[n]
        if n==5909985161:
            s.update(x=97.612,z=-629.413,kind='give_way',dir=1)
    for w in data['paths']:
        if w['id']==632262605:
            w['pts'][0]=list(REVISE[5337233464])
            w['pts'][7]=list(REVISE[5909985162])


# Five-metre stations. Least-squares plane through each strip of classified ground
# returns, with a second fit excluding residuals above 78 mm. The second row
# measures crossfall in millimetres per metre, positive along local v.
PROFILES=[
 (BAS,-30,1.076,[82.414,82.610,82.849,83.105,83.365,83.618,83.890,84.161,84.430,84.695,84.967],
  [66,39,29,23,22,19,17,19,18,13,10]),
 (MIST,-30,1.23,[83.809,83.900,84.006,84.094,84.172,84.250,84.313,84.370,84.429,84.502,84.564,84.594,84.567,84.548],
  [33,35,39,44,42,43,37,36,30,26,26,30,42,46]),
 (FOUG,-30,2.50,[80.176,80.198,80.247,80.307,80.359,80.416,80.475,80.526,80.568,80.637],
  [82,77,74,69,61,54,47,37,30,26]),
 (HAUT,-15,-.639,[86.109,86.143,86.148,86.157,86.178,86.204,86.233,86.315],
  [16,23,24,18,14,18,14,20]),
 (EST,0,0,[86.641,86.805,86.929,87.041,87.159,87.275],[-15,8,7,10,14,18]),
 (RACAN,-50,0,[85.355,85.432,85.517,85.586,85.656,85.721,85.792,85.874,85.961,86.043,86.143,
  86.254,86.359,86.455,86.554,86.628,86.702,86.794,86.890,86.963,87.021],
  [-10,-15,-14,-12,-6,-8,-7,-6,-6,-3,-5,-7,-10,-10,-10,-10,-11,-6,-7,0,-1])]
def condition(field):
    if not WIDE:return
    col,row=map(int,np.asarray([-70,-745])+MID)
    z,x=np.mgrid[row:row+193,col:col+180]
    ground=field[row:row+193,col:col+180]
    for f,start,axis,Y,slopes in PROFILES:
        u,v=f.uv(x-MID[0],z-MID[1]);v-=axis
        q=np.arange(len(Y))*5+start
        # Allow paving to continue into the parking strips, then feather
        # the bank. Do not copy the upstand into the road elevation grid.
        depth=np.where(v*(1 if f not in (HAUT,EST) else -1)>0,8.662,3.415)
        d=np.clip((depth+2.07-abs(v))/2.07,0,1)
        w=np.clip(1+np.minimum(u-q[0],q[-1]-u)/4.3,0,1)
        h=np.interp(u,q,Y)+v*np.interp(u,q,slopes)*.001
        h+=np.minimum(0,u-q[0])*(Y[1]-Y[0])*.2+np.maximum(0,u-q[-1])*(Y[-1]-Y[-2])*.2
        ground+=(h-ground)*d*d*(3-2*d)*w*w*(3-2*w)


# The clear polygon also clips superseded OSM parking area outlines.
def aisle(g,a,b,c,d):
    return Polygon(g.rect(a,b,c,d))
def strip(points,r):
    return LineString(points).buffer(r,cap_style='flat',quad_segs=4)
def geometry(road,walk,pathway,parking):
    if not WIDE:return road,walk,pathway,parking
    # Distinct parking bays extend from the road edge to a continuous
    # shallow lip against the turf. Cut through the sidewalk for the old
    # perpendicular parking on the west side of Allée Racan.
    replace=Polygon(PERIMETER).buffer(1.411)
    lots=[]
    for f,left,right,near,outer,count,_ in BAYS:
        root=2.09 if f is RACAN else near-math.copysign(.746,near)
        lots.append(aisle(f,left,right,root,outer))
    # Short row, beside the pedestrian crossing on avenue des Mistrais.
    lots.extend([aisle(MIST,32.363,39.4,-13.328,-3.324),
                 aisle(MIST,41.509,46.771,-12.753,3.546),
                 aisle(MIST,37.324,42.475,-4.193,3.546),
                 aisle(MIST,-34.562,-32.076,-.891,3.821),
                 aisle(FOUG,-32.11,-29.263,.72,5.326)])
    # Asphalt to the low bin platforms. The path between the two blind
    # ends is narrow and crosses grass, without a through vehicle link.
    walks=[
      aisle(MIST,-34.662,32.505,-3.606,-.301),
      aisle(MIST,-34.513,-30.974,-13.48,1.392),
      aisle(MIST,26.402,28.737,-20.083,-2.16),
      aisle(MIST,26.402,33.677,-14.139,-12.846),
      aisle(MIST,29.03,34.604,-3.367,1.56),
      aisle(MIST,31.144,32.94,-16.363,-1.988),
      aisle(FOUG,-33.132,18.958,-2.237,.633),
      aisle(FOUG,17.713,19.812,-11.646,3.638),
      aisle(FOUG,-21.493,-19.167,-13.161,-.102),
      strip([(-48.936,-626.804),(-41.472,-620.593),(-40.186,-617.287),
             (-40.613,-614.97),(-44.779,-609.648),(-46.12,-608.451),
             (-50.875,-606.072)],.814),
      # Racan. Two side entrances through the otherwise continuous hedge,
      # with the narrow return at the southern end of the white building.
      aisle(RACAN,-5.151,-3.405,2.4,15.371),
      aisle(RACAN,14.986,16.798,2.417,15.371),
      aisle(RACAN,-5.151,24.794,13.114,14.957),
      aisle(RACAN,15.125,37.512,11.482,13.236),
      aisle(RACAN,23.991,25.627,13.081,17.018),
      aisle(RACAN,-13.681,-12.075,10.837,15.243),
      strip([(66.573,-711.326),(75.098,-690.066),(70.712,-689.42)],.757),
      strip([(80.266,-642.174),(82.211,-640.59),(83.345,-638.575),(83.169,-636.515),
             (81.851,-634.374),(80.012,-632.181)],.927),
      # The continuous inner pavement of the curved drive and paths to the
      # two golden portals. The near-straight bays need no second pavement.
      strip(LINE[:17],3.986),
      aisle(BAS,-1.955,.321,-11.248,-2.19),
      aisle(BAS,14.377,16.833,-11.216,-2.247),
      strip([(-24.041,-587.664),(-25.914,-592.737),(-26.362,-596.545),
             (-26.044,-601.518),(-24.216,-606.733),(-22.368,-609.39)],.639),
      strip([(13.919,-602.093),(13.99,-603.725),(13.531,-606.147),(11.931,-610.994)],.599),
      LineString(LINE[12:22]).buffer(3.717,single_sided=True),
      aisle(HAUT,-18.747,15.821,1.461,2.229),
      aisle(HAUT,-10.699,-8.302,.778,5.183),
      aisle(HAUT,5.711,8.018,.664,5.156),
      aisle(HAUT,15.025,16.161,2.369,8.314),
      aisle(HAUT,15.445,25.040,6.311,7.435),
      # Rounded retaining kerb on the outside of the bend, and the narrow
      # raised edge at the lawn on the Racan side of the drive.
      LineString(LINE[17:]).buffer(2.608,single_sided=True,quad_segs=7),
      strip([(28.271,-615.127),(26.063,-611.707),(25.185,-608.691),(23.477,-606.417)],.807),
      LineString(LINE[23:]).buffer(-3.66,single_sided=True),
    ]
    # Retain low curb returns at the ends of the three rows, not continuous
    # slabs across the drives. Recesses in the hedge are measured from above.
    paved=shp.union_all(lots).buffer(-.106).buffer(.116,quad_segs=3)
    path=shp.union_all(walks).buffer(.135,quad_segs=3).buffer(-.135,quad_segs=3)
    path=path.difference(paved)
    # Continuous pedestrian links from Mistrais down to the inside bend.
    walks_narrow=[
      [(-32.15,-658.565),(-26.855,-662.516),(-24.484,-663.244),(-21.277,-663.241),
       (-17.942,-662.876),(-12.143,-664.305),(-6.172,-667.926),(-.471,-672.171),
       (4.263,-677.766),(8.583,-685.051),(14.346,-694.084),(20.539,-702.61),
       (23.858,-706.424),(30.613,-710.168),(38.918,-715.795)],
      [(-32.457,-663.857),(-28.779,-661.035),(-24.938,-658.049),(-17.578,-652.37),
       (-15.004,-650.406),(-11.521,-650.634),(-5.648,-651.002),(-2.611,-650.365),(4.939,-644.339)],
      [(-4.457,-650.585),(2.173,-642.511),(9.696,-632.681),(11.722,-629.445),
       (16.905,-624.944),(20.531,-621.362)],
      [(2.173,-642.511),(6.122,-647.016)],
      [(11.722,-629.445),(21.457,-637.315),(27.967,-644.949),(33.518,-651.439),
       (40.556,-658.972),(44.412,-663.249),(47.781,-665.975),(49.377,-668.644),
       (50.595,-673.031),(51.727,-678.426),(53.518,-685.839),(55.647,-690.417),
       (60.163,-693.425),(66.162,-697.041),(78.674,-700.157)],
      [(45.056,-663.337),(48.831,-660.973),(50.812,-657.052),(51.094,-653.04)],
      [(45.348,-664.187),(44.171,-668.239),(41.995,-670.282),(39.041,-670.024)],
      [(66.162,-697.041),(63.971,-703.387),(62.672,-706.39),(60.957,-709.544),
       (57.072,-709.116),(54.117,-708.395),(50.016,-704.573)],
      [(24.933,-603.527),(32.282,-601.695),(35.821,-602.585),(41.297,-606.494),
       (51.246,-611.749),(63.516,-616.792),(74.033,-628.793)],
    ]
    narrow=shp.union_all([strip(p,.529 if i else .849) for i,p in enumerate(walks_narrow)])
    parking=parking.difference(replace).union(paved).difference(road)
    walk=walk.union(path).difference(parking).difference(road)
    pathway=pathway.difference(replace).union(narrow).difference(road).difference(walk).difference(parking)
    return road,walk,pathway,parking

# Cut the material break into the triangulation. A bounding-box test of
# whole triangles leaves a jagged edge across the Mistrais sidewalk.
ASPHALT=Polygon(PERIMETER).buffer(.712,quad_segs=3).simplify(.04)
def in_estate(points):
    return shp.contains_xy(ASPHALT,*points.T)

def paint(patch,bar,white,faded):
    if not WIDE:return
    for f,a,b,v,w,count,_ in BAYS:
        # The recently painted Racan bays have T ends. Older stripes fade
        # well before the kerb beside the ochre four-storey blocks.
        for i,u in enumerate(np.linspace(a,b,count+1)):
            c=(white*.798 if f is RACAN else faded*(.472 if f in (BAS,HAUT) else .717))
            start=v+(w-v)*.045
            bar([f.p(u,start),f.p(u,w-(w-v)*.07)],.082 if f is RACAN else .072,c)
            if f is RACAN:
                bar([f.p(max(a,u-.229),start),f.p(min(b,u+.229),start)],.081,c)
    for left,right in [(32.363,37.064),(42.053,46.702)]:
        for v in np.arange(-12.97,-3.133,2.42):
            bar([MIST.p(left,v),MIST.p(right,v)],.083,faded*.721)
    # Controlled entrances. Keep the centre clear on the bend between them.
    bar([(-38.637,-578.475),(-34.028,-580.135),(-29.082,-581.778)],.129,white*.895)
    for i in range(5):
        z=-578.537+i*.523
        x=-38.677+i*.205
        bar([(x,z),(x+.137,z+.36)],.448,white*.935)
    bar([(97.343,-629.416),(94.852,-629.045),(92.224,-628.752)],.111,white*.846)


    # A pair of wider, marked accessible places in front of the island.
    # Stroke the wheel, seat and head separately onto the same asphalt.
    for grid,u,rim in [(MIST,10.0665,3.187),(MIST,13.3215,3.187),(FOUG,-15.209,4.608)]:
        def at(a,b):return grid.p(u+a,rim+b)
        ink=white*.85
        patch(Point(*at(-.048,.248)).buffer(.043,quad_segs=8),ink)
        ring=np.linspace(1.71,6.09,21)
        bar([at(-.023+.162*np.cos(t),-.071+.162*np.sin(t)) for t in ring],.043,ink)
        bar([at(-.044,.189),at(-.004,-.046),at(.142,-.046),at(.217,-.194),at(.27,-.171)],.045,ink)
        bar([at(-.033,.064),at(.108,.064)],.04,ink)
        for side in (-1,1):
            a=u+side*1.614
            bar([grid.p(a-.135,rim+.465),grid.p(a+.135,rim+.465)],.09,ink)
