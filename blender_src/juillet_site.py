"""Shared projection of Place du 14 Juillet and the bandstand.

Origin fitted to the eight zinc roof planes of the kiosque. U increases
towards the station. Positive v points from the school to the mairie.
"""
from residence_site import Grid
J=Grid(268.933,44.755,-53.28)
BASE=41.8

# Rows of oblique blue-zone stalls. Start/end are centres of the end
# dividers. Offsets describe the painted angle and occupied depth.
# Cars, colours and the number occupied at once are illustrative.
STANDS=[
 (-76.16,-14.29,5.838,5.07,2.452,'ct.c..e.ct.t.c..etc.c.'),
 (-67.93,-54.39,18.085,5.012,2.627,'..ctc'),
 (-51.29,-22.831,18.064,4.995,2.631,'tt.ect..ct'),
]
def cote(v,u):
    return v-.0132*(u+44.)

# Pollarded tree positions from the IGN canopy. Small asymmetries between
# rows are intentional. The long axis follows the gentle fall of the square.
TILLEULS=[(-76.11,-4.74),(-63.934,-5.015),(-46.159,-5.329),(-36.801,-5.45),
          (-25.412,-5.78),(-13.098,-5.898),
          (-76.252,2.227),(-63.792,1.948),(-36.654,1.494),(-25.102,1.34),(-12.841,.943),
          (-68.124,23.12),(-55.904,22.671),(-43.655,22.426),(-31.492,22.166),(-19.742,21.962)]
