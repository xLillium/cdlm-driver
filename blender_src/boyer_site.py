"""Survey grid of Place Léon Boyer. Coordinates in metres relative to the hall.

The numbered parking aisles and one-way directions remain OSM ways.
Separate measured edges describe only the paving, bays and car positions.
The row at the south end is split by the diagonal street wall.
"""
from residence_site import Grid

F=Grid(189.5,-263.55,12.58)
# left, right, near, far, occupancy. The exact parked cars are illustrative.
RANGS=[
 (-21.582,-1.442,26.764,31.85,'..tcttce'),
 (-21.632,-1.465,37.492,42.392,'c.tctevt'),
 (-21.632,-1.465,42.546,47.432,'tcce.ctc'),
 (-21.535,-1.442,52.862,57.704,'etccvtce'),
 (-21.535,-1.442,57.907,62.773,'.ttc.ctc'),
 (-7.239,-1.442,68.346,73.351,'cv'),
]
# West-facing single strip parallel to the trees. The first and last
# spaces have blue markings and a wider door clearance.
ARBRE=[
 (27.745,31.134,'.'),(31.134,48.55,'ctect.e'),
 (48.55,68.59,'c.tteect'),(68.59,71.205,'v'),(71.205,74.55,'.')
]
EAST=(5.429,10.288)
ARBRES=[(11.203,29.52,6.8,1.691),(11.208,34.792,9.52,2.52),
        (11.241,39.786,5.09,1.723),(11.304,45.069,8.514,2.369),
        (11.404,49.781,5.359,1.512),(11.42,54.95,7.991,2.152),
        (11.41,64.709,9.524,2.245),
        (11.527,69.70,4.921,1.255),(11.508,75.247,7.846,1.697)]
GLOBES=[(-4.132,42.461),(-4.151,57.799)]
