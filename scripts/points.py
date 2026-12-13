"""Fused local coordinates from the IGN classified point cloud, kept offline."""
import laspy
import numpy as np
from survey_data import LIDAR
from geo import ORIGIN
from laspy.copc import Bounds
from pathlib import Path
from math import floor
def sheets(x0,z0,x1,z1):
    for i in range(floor((x0+ORIGIN[0])/1000),floor((x1+ORIGIN[0])/1000)+1):
        for j in range(floor((ORIGIN[1]-z1)/1000)+1,floor((ORIGIN[1]-z0)/1000)+2):
            yield LIDAR/f'{i:04d}-{j:04d}.laz'
def subset(rect,classes=None,level=None):
    """Query [x0,z0,x1,z1]. Columns east, south, height, class, intensity."""
    x0,z0,x1,z1=rect
    bounds=Bounds(np.array([x0+ORIGIN[0],ORIGIN[1]-z1,-10]),np.array([x1+ORIGIN[0],ORIGIN[1]-z0,200]))
    out=[]
    for file in sheets(*rect):
        with laspy.CopcReader.open(file) as cloud:
            data=cloud.query(bounds=bounds,level=level)
            if classes is not None:data=data[np.isin(data.classification,classes)]
            out.append(np.column_stack([np.asarray(data.x)-ORIGIN[0],ORIGIN[1]-np.asarray(data.y),np.asarray(data.z),data.classification,data.intensity]).astype('f4'))
    return np.concatenate(out)
def around(x,z,rx,rz=None,classes=None):
    if rz is None:rz=rx
    return subset((x-rx,z-rz,x+rx,z+rz),classes)
