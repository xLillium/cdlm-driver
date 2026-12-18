"""Outward reflections for Gambetta and Anne-de-Bretagne, baked from the mapped streets.

R is the reflected stone / slate / painted joinery response, G is open sky,
B is lamp coverage and A is a biased inverse distance for parallax. Store
linear data losslessly. No colour or radiance from external imagery.
"""
from pathlib import Path
import json
import math
import time
import cv2
import numpy as np
from PIL import Image
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from skyfield import ROOT, raw, ordinary_roofs, surface_triangles, landmark_primitives

F=np.float32
TILE=128
PAD=4
COLUMNS,ROWS=8,9
COUNT=(TILE-2*PAD)*2
TONES={
    'Tuffeau':.89,'Patine':.86,'Taille':.86,'Enduit':.78,'Mineral':.71,'Stone':.77,
    'Ardoise':.225,'Ardoises':.225,'Toit':.249,'Slate':.226,
    'Glass':.09,'Logis':.08,'Veille':.08,'Nuit':.09,'Vitrine':.14,
    'Fer':.083,'Iron':.088,'Paint':.315,'Lampes':.745,'Buis':.185,
    'Cuivre':.31,'Piece':.20,'Bois':.356,'Chene':.33,'Zinc':.43
}
EMISSION={'Lampes':1.,'Nuit':.535,'Veille':.535,'Piece':.14,'Vitrine':.198}


def street(origin):
    # The visible neighbourhood at first-storey height. Keep the high
    # towers even where the base of their building is across the valley.
    triangles=[];values=[]
    def add(tri,tone,lit=0):
        if not len(tri):return
        d=tri[:,0]-origin
        close=d[:,0]**2+d[:,2]**2<182**2
        if not close.any():return
        tri=tri[close]
        triangles.append(tri)
        values.append(np.broadcast_to(F([tone,lit]),(len(tri),2)))
    for tri in ordinary_roofs():
        add(tri,.55)
    for tri in surface_triangles('land',lambda g:g['l'] in ('base','street','edge')):
        add(tri,.222)
    world=json.loads(raw('world.json'))
    sites=json.loads((ROOT/'src/landmarks.json').read_bytes())+world['quarters']
    for site in sites:
        if site.get('requires') and not world.get(site['requires']):continue
        if np.linalg.norm(F(site['position'])-origin)>235:continue
        for mat,xyz,idx in landmark_primitives(site,lambda m:m.get('alphaMode','OPAQUE')=='OPAQUE'):
            key=mat['name'].split(' | ')[-1]
            if key in ('Type','Prairie','Rameaux'):continue
            add(xyz[idx].reshape(-1,3,3),TONES.get(key,.49),EMISSION.get(key,0))
    scene=EmbreeScene()
    TriangleMesh(scene,np.ascontiguousarray(np.concatenate(triangles),dtype='f4'))
    return scene,np.concatenate(values)


def probe(model,eye,angle):
    # Lambert azimuthal equal-area hemisphere. Extend the rim through
    # unused corners, for filtering along the edge under grazing views.
    scene,values=model
    y,x=np.meshgrid(*[np.arange(COUNT,dtype='f4')]*2,indexing='ij')
    q=np.stack(((x.ravel()+.5)*2/COUNT-1,1-(y.ravel()+.5)*2/COUNT),1)
    q/=np.maximum(1.,np.linalg.norm(q,axis=1,keepdims=True))
    z=np.maximum(0.,1-(q*q).sum(axis=1,keepdims=True))
    basis=F([[math.cos(angle),0,-math.sin(angle)],[0,1,0],[math.sin(angle),0,math.cos(angle)]])
    ray=np.concatenate((q*np.sqrt(1+z),z),axis=1)@basis
    # The reflection is captured just outside the reveal. Reject its
    # own window frame. Those occluders are already real geometry.
    pos=eye+basis[2]*.278+ray*.225
    hits=scene.run(pos,ray,output=1)
    valid=hits['primID']>=0
    normals=hits['Ng'][valid]
    normals/=np.maximum(.00001,np.linalg.norm(normals,axis=1,keepdims=True))
    normals*=np.where((normals*ray[valid]).sum(axis=1)>0,-1.,1.).astype('f4')[:,None]
    tone,light=values[hits['primID'][valid]].T
    # Separate the façades from the roofs also on the generic shell.
    u=np.clip(normals[:,1],0,1)
    value=tone*(.628+.211*normals[:,0]-.155*normals[:,2]+.187*u)
    value*=np.where((tone==F(.55))&(u>.40),.44,1)
    sample=np.broadcast_to(F([0.,1.,0.,.20]),(len(q),4)).copy()
    sample[valid,0]=value
    sample[valid,1]=0.
    sample[valid,2]=light
    sample[valid,3]=.2+.8*4/np.maximum(4,hits['tfar'][valid]+.503)
    pixels=cv2.GaussianBlur(sample.reshape(COUNT,COUNT,4),(5,5),.938)
    pixels=cv2.resize(pixels,(COUNT//2,COUNT//2),interpolation=cv2.INTER_AREA)
    pixels=np.pad(pixels,((PAD,PAD),(PAD,PAD),(0,0)),mode='edge')
    return np.uint8(np.clip(pixels*255+.5,0,255))


def main():
    start=time.monotonic()
    cv2.setNumThreads(1)
    plan=json.loads((ROOT/'blender_src/gambetta_site.json').read_bytes())
    front=json.loads((ROOT/'qa/landmarks/landmark_gambetta.json').read_bytes())
    origin=F(front['localENU'])[[0,2,1]]*F([1,1,-1])
    model=street(origin)
    atlas=np.zeros((TILE*ROWS,TILE*COLUMNS,4),'uint8')
    rooms=front['rooms']
    assert 0<len(rooms)<=ROWS*COLUMNS
    for i,entry in enumerate(rooms):
        a=plan['facades'][entry['facade']]['angle']
        eye=origin+F(entry['centre'])[[0,2,1]]*F([1,1,-1])
        part=probe(model,eye,a)
        y,x=divmod(i,COLUMNS)
        atlas[y*TILE:(y+1)*TILE,x*TILE:(x+1)*TILE]=part
    # Five free cells at the end of the atlas cover the opposite fronts
    # at the castle. No extra texture, sampler or shader variant.
    anne=json.loads((ROOT/'qa/landmarks/landmark_anne.json').read_bytes())['probes']
    assert sorted(map(int,anne))==list(range(len(rooms),COLUMNS*ROWS))
    for index,entry in anne.items():
        eye=F(entry['eyes']).mean(0)
        part=probe(model,eye,entry['angle'])
        y,x=divmod(int(index),COLUMNS)
        atlas[y*TILE:(y+1)*TILE,x*TILE:(x+1)*TILE]=part
    dest=ROOT/'public/textures/reflets.webp'
    Image.fromarray(atlas).save(dest,lossless=True,method=5,exact=True)
    assert np.array_equal(np.asarray(Image.open(dest)),atlas)
    print(len(rooms)+len(anne),'street views,',len(model[1]),'triangles,',dest.stat().st_size,
          'bytes,',round(time.monotonic()-start,1),'s')


if __name__=='__main__':main()
