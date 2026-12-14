"""Precompute clear sky for a ground observer in the Loire valley.

Spherical optical paths, exponential molecular and aerosol profiles, a
triangular ozone layer and Cornette-Shanks aerosol phase. The second pass
integrates the sky and terrain over solid angle at each atmospheric sample
height. A local isotropic return estimate accounts for subsequent bounces.
See docs/lighting.md for sources, dimensions and model limitations.
"""
import math
import struct
import numpy as np
from scipy.ndimage import map_coordinates
from geo import ROOT, zipdata, dump

# Kilometres, inverse kilometres and per-steradian radiance for unit incident
# light. The aerosol loading and ground albedo are estimates for summer.
R, TOP = 6371., 100.
BR = np.array([.005802, .013558, .03310])
BM = .00465
ABS = .00050
OZONE = np.array([.000650, .001881, .000085])
LAND = np.array([.17, .204, .132])
G = .795
W, H, D = 48, 72, 81
N_AIR, N_SUN = 54, 105


def solar(t):
    # Dense sampling around civil twilight and the visible horizon.
    return np.where(t < .625, t*.704-.22, (t-.625)*1.68+.22)


def solar_index(s):
    return np.where(s < .22, (s+.22)/.704, (s-.22)/1.68+.625)


def boundary(h):
    return -np.sqrt(1-(R/(R+h))**2)


def length(h, mu):
    origin = (R+h)*mu
    closest2 = (R+h)**2-origin**2
    space = np.sqrt((R+TOP)**2-closest2)-origin
    land = -origin-np.sqrt(np.maximum(0,R**2-closest2))
    hits = mu < boundary(h)
    return np.where(hits,land,space), hits


def extinction(alt):
    ray = np.exp(-alt/8)[..., None]*BR
    particles = np.exp(-alt/1.2)[..., None]
    ozone = np.maximum(0,1-np.abs(alt-25)/15)[..., None]*OZONE
    return ray + particles*(BM+ABS) + ozone, ray, particles*BM


def column(h, mu, n):
    span, land = length(h, mu)
    t = span[..., None] * np.linspace(0,1,n+1)**1.85
    width = np.diff(t)
    mid = t[..., :-1]+width*.5
    radii = np.sqrt((R+h)**2+mid*(mid+2*(R+h)*mu[..., None]))
    return span, land, mid, width, radii


def throughput():
    # Optical depth towards the Sun. Parameterize by distance from the local
    # geometric horizon so grazing paths use most of the angular samples.
    w, h = 448, 257
    result = np.empty((h,w,3))
    for j in range(h):
        y = TOP*(j/(h-1))**2
        mu = boundary(y)+1e-10+(1-boundary(y))*np.linspace(0,1,w)**2
        _, _, _, width, r = column(y,mu,128)
        depth = extinction(r-R)[0]*width[..., None]
        result[j] = np.exp(-depth.sum(-2))
    return result


def tap(lut, y, x):
    u, v = np.broadcast_arrays(y*(lut.shape[0]-1), x*(lut.shape[1]-1))
    return np.stack([map_coordinates(c,(u,v),order=1,mode='nearest')
                     for c in np.moveaxis(lut,-1,0)],axis=-1)


def sunlight(lut, y, mu):
    base = boundary(y)
    # Approximately half a degree solar diameter at the planet's limb.
    cover = np.clip((mu-base)/.0092+.5,0,1)
    u = np.sqrt(np.maximum(0,(mu-base)/(1-base)))
    return tap(lut,np.sqrt(y/TOP),u) * cover[..., None]


def sky_paths(y, view, n):
    span, hit, t, ds, r = column(y,view,n)
    extinction_rgb, molecular, aerosol = extinction(r-R)
    depth = extinction_rgb*ds[..., None]
    end = np.cumsum(depth,axis=1)
    weight = np.exp(depth*.5-end)*ds[...,None]
    return (t,r-R,weight*molecular,weight*aerosol,
            span,hit[:, None]*np.exp(-end[:,-1]))


def sky_ray(lut, bounce, y, path, view, toward, bearing):
    t, alt, air, haze, span, soil = path
    cosine = (view*toward + np.sqrt(np.maximum(0,(1-view*view)*(1-toward*toward)))*bearing)
    p = 3/(16*np.pi)*(1+cosine*cosine)
    phase = (p*2*(1-G*G)/(2+G*G)/(1+G*G-2*G*cosine)**1.5)
    sun = ((R+y)*np.asarray(toward)[...,None]+t*cosine[...,None])/(R+alt)
    direct = sunlight(lut,alt,sun)
    integral = (air*p[...,None,None]+haze*phase[...,None,None])*direct
    if bounce is not None:
        ambient = tap(bounce,np.sqrt(alt/TOP),solar_index(sun))
        integral += (air+haze)*ambient
    colour = np.sum(integral,axis=-2)
    if np.any(soil):
        ground_cos = ((R+y)*toward+span*cosine)/R
        diffuse = sunlight(lut,0.,ground_cos)*np.maximum(0,ground_cos[...,None])/np.pi
        colour += diffuse*soil*LAND
    return colour


def second_order(lut):
    feedback = np.empty((N_AIR,N_SUN,3))
    # Gauss-Legendre on either side of the discontinuity at the horizon.
    roots, weights = np.polynomial.legendre.leggauss(11)
    Sun = solar(np.linspace(0,1,N_SUN))[:, None, None]
    azimuth = np.cos((np.arange(12)+.5)*np.pi/12)[None,None,:]
    for j in range(N_AIR):
        y = TOP*(j/(N_AIR-1))**2
        limb = boundary(y)
        views = np.r_[limb+(1+roots)*.5*(1-limb), -1+(1+roots)*.5*(limb+1)]
        area = np.r_[weights*(1-limb),weights*(1+limb)]*.25
        path = sky_paths(y,views,40)
        # Broadcast analytic phase over azimuth, retaining the altitude of
        # each segment, including the increase on near-horizontal paths.
        path3 = tuple(q[:,None,...] for q in path)
        light = sky_ray(lut,None,y,path3,views[None,:,None],Sun,azimuth)
        single = (light.mean(axis=2)*area[None,:,None]).sum(axis=1)
        returned = ((path[2]+path[3]).sum(axis=1)+path[-1]*LAND)
        fraction = (returned*area[:,None]).sum(axis=0).clip(0,.82)
        feedback[j] = single/(1-fraction)
    return feedback


def build():
    print('Integrating optical paths', flush=True)
    lut = throughput()
    print('Estimating hemispheric return', flush=True)
    bounce = second_order(lut)
    y = .055
    views = np.linspace(0,1,H)**2
    path = sky_paths(y,views,96)
    path3 = tuple(q[:,None,...] for q in path)
    bearing = 1-2*np.linspace(0,1,W)[None,:]**2
    solar_grid = solar(np.linspace(0,1,D))
    maps = np.empty((D,H,W,4),dtype='<f2')
    exposure = []
    print('Assembling radiance volume', flush=True)
    for k,s in enumerate(solar_grid):
        radiance = sky_ray(lut,bounce,y,path3,views[:,None],float(s),bearing)
        beam = sunlight(lut,y,np.array([s]))[0]
        # Cosine-weighted sky irradiance at ground level.
        hemisphere = np.trapezoid(radiance, x=np.arccos(bearing[0]), axis=1)*2
        sky = np.trapezoid(hemisphere*views[:,None], x=views, axis=0)
        exposure.append([*np.round(beam,6), *np.round(sky,6)])
        maps[k,:,:,:3] = radiance
        maps[k,:,:,3] = np.mean(beam)
    assert np.isfinite(maps).all() and (maps>=0).all()
    dst = ROOT/'public/textures/diffusion.bin.gz'
    zipdata(dst, struct.pack('<4I',0x314d5441,W,H,D)+maps.tobytes())
    dump(ROOT/'src/irradiance.json',exposure)
    print('Radiance volume',maps.shape,'compressed',dst.stat().st_size)
    for angle in [40,20,11,5,1,0,-2,-4,-7,-9,-11]:
        i = round(solar_index(math.sin(math.radians(angle)))*(D-1))
        print(angle,'beam and diffuse',np.round(exposure[i],3),'zenith',
              np.round(maps[i,-1,0,:3].astype(float)*18,4),'west',np.round(maps[i,20,0,:3].astype(float)*18,4))


if __name__ == '__main__':
    build()
