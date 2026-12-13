"""Monochrome type for the historic centre. Rebuild strokes, no picture decals."""
from geo import *
from PIL import Image,ImageDraw,ImageFont
import cv2
# English & French Windows normally supply these. Third option permits Linux CI.
FONTS={
 'roman':['timesbd','georgiab','DejaVuSerif-Bold'],
 'plain':['arial','trebuc','DejaVuSans'],
 'serif':['georgia','times','DejaVuSerif'],
 'thick':['trebucbd','arialbd','DejaVuSans-Bold'],
 'italic':['palai','georgiai','DejaVuSerif-Italic'],
 'sign':['segoeprb','trebucbi','DejaVuSans-BoldOblique'],
 'pen':['segoepr','ariali','DejaVuSans-Oblique'],
 'slim':['bahnschrift','arial','DejaVuSans']
}
def font(name,size):
    for family in FONTS[name]:
        try:return ImageFont.truetype(family+'.ttf',int(size))
        except OSError:pass
    raise FileNotFoundError(name)
WORDS={**{letter:(letter,'thick',.18) for letter in 'TRAITEURBRASSERIERESTAURANT'},
 'patisserie':('PÂTISSIER · CHOCOLATIER','roman',3.65),
 'rabelais':('Maison de Rabelais','italic',2.45),
 'glacier':('SALON DE THÉ · GLACIER','serif',3.72),
 'assurances':('A S S U R A N C E S','plain',1.64),
 'placements':('&  P L A C E M E N T S','plain',1.64),
 'mma1':('M','pen',.28),'mma3':('A','pen',.28),
 'louer':('À LOUER','thick',.60),'local':('Artisanat local','pen',.70),
 'apostrophe':('Apostrophe','pen',1.77),
 'banque':('LCL','roman',.55),'express':('EXPRESS','plain',.62),
 'galerie':('GALERIE DU CHÂTEAU','plain',2.79),'art':('GALERIE D’ART','plain',.95),
 'robes':('Lulu','sign',1.34),'shopping':('SHOPPING','plain',1.56),'gaelle':('GAËLLE','plain',1.20),
 'divine':('La Divine','pen',.76),'atelier':('ATELIER','thick',.42),
 'boucher':('Boucherie    Charcuterie    Traiteur','roman',4.72),
 'maison':('Maison De Loof','italic',1.64),'traiteur':('TRAITEUR','thick',.75),
 'cafe':('Café du Château  Brasserie','thick',7.23),
 'fromagerie':('FROMAGERIE','roman',2.64),'vallee':('La Vallée des Fromagers','italic',1.86),
 'vins':('MAISON DES VINS','roman',5.04),
 'beaute':('Feel Beauty','roman',2.28),'ariane':('B Y   A R I A N E','plain',.84),
 'halles':('Au Coin des Halles','italic',1.67),'coin':('AU COIN','roman',.86),
 'deshalles':('des HALLES','roman',.98),'restaurant':('RESTAURANT','roman',1.08),
 'jardin':('BAR  ET  JARDIN','roman',1.04),'flag':('RESTAURANT','thick',1.34),
 'pause':('Pause Gourmande','sign',2.60),'sucre':('Sucré','thick',.39),
 'sale':('Salé','thick',.32),'boulanger':('Boulangerie   Pâtisserie','serif',3.74),
 'coiffure':('D U O   C O I F F U R E','pen',2.78),
 'homme':('MASCULIN','pen',1.32),'dame':('FÉMININ','pen',1.22),'junior':('JUNIOR','pen',.84),
 'concierge':('La Conciergerie','serif',3.34),'bar':('Bar','serif',.78),
 'terrasse':('TERRASSE','serif',1.42),'hotel':('HÔTEL','roman',1.27),
 'resto':('RESTAURANT','roman',2.36),'langeais':('L A N G E A I S','serif',.62),
 'ardoise':('La carte','pen',.40),'menu':('Menu du jour','pen',.42),'ouvert':('OUVERT','plain',.32),
 'plat':('Plat du jour','pen',.35),'desserts':('Desserts','pen',.29),'boissons':('Boissons','pen',.30),
 'degustation':('Dégustation','pen',.43),'rue':('RUE GAMBETTA','roman',.55),
 'office':('Office de Tourisme','plain',.95),'numero':('Nº','roman',.17),
}
def build():
    W,H=4096,1024
    atlas=Image.new('RGBA',(W,H),(255,255,255,0))
    uv={}
    rows=[]
    for k,(txt,style,m) in {**WORDS,**{str(i):(str(i),'roman',.12) for i in range(1,28)}}.items():
        f=font(style,244)
        l,t,r,b=f.getbbox(txt)
        w,h=r-l,b-t
        im=Image.new('L',(w,h))
        ImageDraw.Draw(im).text((-l,-t),txt,font=f,fill=255)
        width=min(1960,max(68,round(244*m)))
        height=min(170,max(26,round(width*h/w)))
        im=im.resize((width,height),Image.Resampling.LANCZOS)
        rows.append((height,width,k,im))
    x=y=m=10
    for h,w,k,im in sorted(rows,reverse=True):
        if x+w+16>W:y+=m+16;m=0;x=10
        assert y+h+7<H,(y,k)
        rgba=Image.new('RGBA',(w,h),'white');rgba.putalpha(im)
        atlas.paste(rgba,(x,y));m=max(h,m)
        uv[k]=[x/W,1-(y+h)/H,(x+w)/W,1-y/H]
        x+=w+18
    print(len(uv),'panels',y+m)
    target=ROOT/'blender_out/landmark_textures'
    target.mkdir(exist_ok=True,parents=True)
    atlas.save(target/'facades-type.png',compress_level=8)
    dump(ROOT/'blender_src/gambetta_text.json',uv)
if __name__=='__main__':build()
