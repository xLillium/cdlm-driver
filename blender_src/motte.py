"""Champ de la Motte. Metric exterior assemblies on the north verge."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from pavillon import Quartier
import lucarnes, pentes

def build(low):
    S=Quartier('motte',[180,86.,-644],210,low)
    lucarnes.build(S)
    pentes.west(S)
    pentes.middle(S)
    S.finish('Pavillons et jardins. Volumes, cotes des marches, lucarnes et lignes de toit guidés par les retours LiDAR. Élévations arrière et matériaux estimés.')

if __name__=='__main__':
    build(False)
    build(True)
