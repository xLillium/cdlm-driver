"""Reseat overhanging LiDAR crown estimates on the new garden banks.

The automatic detector sees the top of a canopy, not its trunk. Preserve
all stems and their order. Fit the smallest practical root offset to soil
above water, outside the roads. Hedge colliders use the same adjusted
endpoints as the visual lengths. Scatter the estimated wet-margin plants
as an extra block so gardens elsewhere retain their original rotations.
"""
from geo import *
from douve import reach,LEVEL
from transfer import Projection


class Banks:
    def __init__(self):
        bed,_=reach()
        self.bed=bed
        self.roots=bed.buffer(3.35)
        self.rim=bed.buffer(.14)
        self.zone=bed.envelope.buffer(5)
        self.ground=Projection(('ground',),clip=self.zone)
        groups=[shp.from_wkb(row.decode()) for row in (WORK/'surfaces.bin').read_bytes().splitlines()]
        self.hard=shp.union_all([g.intersection(self.zone) for g in groups])
        self.avoid=self.hard.buffer(.38).union(self.rim)
        for g in (self.roots,self.bed,self.avoid):shp.prepare(g)
        p=np.mgrid[-18:19,-18:19].reshape(2,-1).T
        self.moves=p[np.argsort((p*p).sum(axis=1),kind='stable')]*.2

    def roots_at(self,rows,cols):
        # Rows are in world metres. Candidate offsets are decimetre-exact
        # so the compressed meadow and shrub buffers retain their support.
        x,z,y=cols
        near=(rows[:,x]>-303)&(rows[:,x]<-6)&(rows[:,z]>-101)&(rows[:,z]<-23)
        indices=np.flatnonzero(near)
        p=rows[indices][:,[x,z]]
        indices=indices[shp.contains_xy(self.roots,*p.T)]
        for idx in indices:
            pos=rows[idx,[x,z]]
            ground=self.ground.height(pos)
            if ground is None:continue
            if ground>LEVEL+.036:
                rows[idx,y]=ground
                continue
            candidates=pos+self.moves
            candidates=candidates[~shp.contains_xy(self.avoid,*candidates.T)]
            heights=self.ground.lookup(candidates)
            take=np.flatnonzero(heights>LEVEL+.054)
            assert len(take),pos
            k=take[0]
            rows[idx,[x,z]]=candidates[k]
            rows[idx,y]=heights[k]

    def boundary(self,a,b,elev):
        line=LineString([a,b])
        if not self.roots.intersects(line):return a,b,elev
        axis=np.linspace(a,b,max(len(elev),int(line.length/.5)+1))
        if self.rim.intersects(line):
            shifts=self.moves
            # Apply a single translation to preserve length, fence divisions,
            # colliders, gate widths and the original grade direction.
            for off in axis:
                trial=off+shifts
                shifts=shifts[~shp.contains_xy(self.avoid,*trial.T)]
            if len(shifts):
                a=(np.asarray(a)+shifts[0]).round(3).tolist()
                b=(np.asarray(b)+shifts[0]).round(3).tolist()
        samples=np.linspace(a,b,len(elev))
        h=self.ground.lookup(samples)
        good=h>LEVEL
        elev[good]=h[good]
        return a,b,elev

    def sedges(self):
        rand=np.random.default_rng(954404)
        contour=self.bed.buffer(.277).exterior
        samples=np.arange(0,contour.length,.57)
        xy=shp.get_coordinates(shp.line_interpolate_point(contour,samples))
        xy=(xy+rand.normal(0,.122,xy.shape)).round(1)
        height=self.ground.lookup(xy)
        dist=shp.distance(shp.points(xy),self.hard)
        # Leave narrow runs of open earth between groups of rushes.
        take=(height>LEVEL+.022)&(height<LEVEL+.32)&(dist>1.17)
        take&=np.sin(samples*.67)+np.cos(samples*2.7)+rand.uniform(-.9,.9,len(samples))>-.36
        n=take.sum()
        x,z=xy[take].T
        return np.stack([x,height[take],z,rand.uniform(.24,.624,n),
            np.minimum(dist[take]-.14,rand.uniform(.35,.91,n)),
            np.where(rand.random(n)<.85,3,0),rand.uniform(.585,.91,n)],axis=1)


@lru_cache
def banks():
    return Banks()
