"""Original cut tuffeau trim sheet for the Rue Gambetta frontages.

Generate before the headless Blender build with the project Python.
The UV origin is bottom left. All eight ribbons tile in U, have 12 px
gutters and share a 2.40 m nominal repeat. No imagery is read here.
"""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1]/'blender_out'/'landmark_textures'
N, H, GUARD = 1024, 128, 12
PITCH = 2.4
DX = PITCH/N


def sat(v):
    return np.clip(v, 0., 1.)


def ease(a, b, x):
    u = sat((x-a)/(b-a))
    return u*u*(3-2*u)


def pulses(u, count, duty=.5, feather=.07):
    return ease(.5*duty+feather, .5*duty-feather, np.abs((u*count+.5)%1-.5))


def veil(rng, nx, ny):
    # Wrapped cubic noise, also valid at the normal map's U seam.
    tile = rng.standard_normal((ny, nx)).astype('f')
    ys, xs = np.mgrid[0:H, 0:N].astype('f')
    return cv2.remap(tile, xs*(nx/N), ys*(ny/H), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)


def ribbon(row):
    rng = np.random.default_rng(37130+row*23)
    y, x = np.mgrid[0:H, 0:N].astype('f')
    u = (x+.5)/N
    t = sat((y+.5-GUARD)/(H-2*GUARD))
    grain = veil(rng, N, H)
    fines = veil(rng, 411, 52)
    lime = veil(rng, 84, 11)
    bedding = veil(rng, 16, 3)
    ochre = veil(rng, 6, 2)
    pits = ease(1.37, 2.45, .87*fines+.31*lime+.24*grain)
    loss = ease(.78, 1.95, .53*lime+.6*fines-.24*grain)
    edge = ease(.12, .005, np.minimum(t, 1.-t)+.026*fines)
    drip = ease(.3, 1.8, .77*veil(rng, 83, 2)+.32*veil(rng, 23, 3)+.29*lime)
    # Height in millimetres. Keep the larger profiles in actual geometry.
    z = .097*grain + .22*fines + .49*lime + .52*bedding - 1.55*pits
    age = 3.8*bedding + 4.1*lime + 5.2*grain + 3.4*fines + 3.2*ochre - 32*pits
    depth = np.zeros_like(u)
    soot = ease(.50, 1., t)*(.14+drip*.75)
    if row == 0:
        # Jamb blocks, 30 cm beds and a rubbed arris on each long edge.
        line = np.abs((8*u+.5+.003*fines)%1-.5)
        joint = ease(.034, .005, line+.007*fines)
        z += 1.9*ease(.009, .058, line)-joint*1.6-.81*edge
        depth += 47*joint+9*edge
        age += (np.floor(8*u)%4-1.6)*2.12
    elif row == 1:
        # Fine beading over a broad scotia, a dark fillet below its lip.
        v = t+.002*lime
        def fillet(centre, width):
            return np.exp(-((v-centre)/width)**2)
        bead = fillet(.14, .062)+fillet(.77, .05)
        hollow = fillet(.255, .031)+fillet(.684, .026)+fillet(.872, .017)
        z += 3.1*bead-1.7*hollow-1.81*fillet(.53,.185)
        depth += 39*hollow-6*bead+6*fillet(.485,.15)
    elif row == 2:
        # The little dentils immediately below the narrow hood mouldings.
        tooth = pulses(u+.00041*fines, 38, .56, .074)
        vertical = ease(.12,.22,t)*ease(.88,.81,t)
        z += (tooth-1)*vertical*6.4 + 3.8*ease(.78,.89,t)
        depth += (1.-tooth)*vertical*61+ease(.34,.11,t)*22
    elif row == 3:
        # Closely spaced reeds in the frieze over the insurance office.
        flute = (.5+.5*np.cos((u+.00024*lime)*np.pi*2*27))**2.5
        plane = ease(.02,.14,t)*ease(.98,.83,t)
        z -= flute*4.5*plane
        depth += (1.-plane)*19+22*flute*plane
    elif row == 4:
        # A low-relief palmette cut into the bakery's panel. Raised, veined
        # leaves taper into a centre stem. The flowers are an interpretation.
        face = (u*6+.5)%1-.5
        a = np.abs(face)*2
        leaves = np.zeros_like(a)
        for width, rise in ((.035,.379),(.37,.354),(.72,.183),(.88,-.038)):
            dx, dy = a-.52*width, t-.263-.52*rise
            norm = np.hypot(width,rise)
            f = (dx*width+dy*rise)/norm
            v = (dx*rise-dy*width)/norm
            leaf = sat(1-(f/(.57*norm+.047))**2-(v/(.092+.015*np.sin(f*9)))**2)
            leaves = np.maximum(leaves,np.sqrt(leaf)*(.7+.3*ease(.0,.034,np.abs(v))))
        lip = ease(.09,.02,np.minimum(t,1.-t))
        curl = np.exp(-((np.hypot(a-.813,t-.67)-.119)/.045)**2)
        z += leaves*5.2+lip*2.7+curl*3.2
        depth += 27*(1.-np.maximum(leaves,curl))-8*lip
    elif row == 5:
        # Broad bed of fine-grained stone for projecting keys and corbels.
        z -= edge*(1.8+loss*2.)
        depth += 4*edge+8*loss
        soot *= .43
    elif row == 6:
        # Worn lower face of a projecting sill. A dark band below the drip.
        lip = ease(.59,.87,t+.009*lime)
        band = np.exp(-((t-.665+.008*fines)/.049)**2)
        z += 4.2*lip - 1.4*band - 1.1*edge*loss
        depth += 39*band+(1.-t)*17
        soot += .21+.7*drip*(1.-lip)
    else:
        # Cut blocks of the cornice. Joint spacing differs from the jambs.
        joint = ease(.014,.0,np.abs((u*4+.5+.0017*lime)%1-.5))
        z -= 2.5*joint
        depth += 44*joint
        soot += (.46+.74*drip)*ease(.46,.93,t)+.3*loss
    z -= loss*(.56+.54*edge)
    weather = sat((soot+.26*edge)*.87)
    brightness = age - depth - 32*weather
    grey = np.stack([225+brightness+1.6*ochre, 214+brightness, 191+brightness-1.71*ochre+4*weather],-1)
    # U wraps. V has independent gutters so adjacent cuts do not touch.
    du = (np.roll(z,1,1)-np.roll(z,-1,1))*(.0005/DX)
    dv = -np.gradient(z,axis=0)*(.001/DX)
    normal = np.stack([du,dv,np.ones_like(z)],-1)
    normal = normal/np.linalg.norm(normal,axis=-1,keepdims=True)
    rough = sat(.786+.02*fines+.076*weather+.05*loss-.018*lime)
    orm = np.stack([np.ones_like(rough)*255,rough*255,np.zeros_like(rough)],-1)
    results = []
    for layer in (grey,127.5*(normal+1),orm):
        a = np.rint(layer).clip(0,255).astype('uint8')
        a[:GUARD] = a[GUARD]
        a[-GUARD:] = a[-GUARD-1]
        results.append(a)
    return results


def main():
    OUT.mkdir(exist_ok=True,parents=True)
    layers = [ribbon(i) for i in range(8)]
    for name, tiles, q in zip(('color','normal','orm'),zip(*layers),(84,86,74)):
        # Blender and the sheet generator use +V upwards. PIL rows go down.
        img = Image.fromarray(np.vstack(tiles)[::-1])
        dst = OUT/('taille-'+name+'.jpg')
        img.save(dst, quality=q, optimize=True, subsampling=0)
        print(dst.name, img.size, dst.stat().st_size)


if __name__ == '__main__':
    main()
