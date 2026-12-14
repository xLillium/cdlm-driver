"""Rectify observed walls along the small streets of the historic core.

All views are evaluated locally from authorised, attributed Panoramax images.
Only original modelling and the metric survey, never image pixels, are used by
the game. The camera fit is a local check, not a survey of parcel boundaries.
"""
from photometry import *
from photowalk import bourg
from scipy.spatial import cKDTree
from shapely.ops import unary_union
from collections import defaultdict
from roofmesh import SurveyRoof
from meshpack import Batch
from transfer import Projection
import photometry
BLOC=SAVE/'bourg'
BLOC.mkdir(exist_ok=True,parents=True)

def pairs():
    keys=[key for key,row in bourg() if key in entries()]
    table=[]
    for j,k in enumerate(keys):
        for i in range(j+1,min(len(keys),j+3)):
            for az in (66,246) if j<24 else (352,172):
                a=match(keys[j],keys[i],az)
                table.append(np.c_[np.full(len(a),j),np.full(len(a),i),a])
        print(k,sum(len(e) for e in table),flush=True)
    np.save(BLOC/'ties.npy',np.concatenate(table))
    dump(BLOC/'keys.json',keys)

if __name__=='__main__' and 'match' in sys.argv:pairs()
