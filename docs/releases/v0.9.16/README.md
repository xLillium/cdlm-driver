# Hand-stitched hide & fluted glass

[Drive the RIVE 37 GT](https://cdlm-driver.vercel.app/?drive&quality=native&place=chateau&cockpit) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.16/compare.html)

[![The RIVE 37 GT at Place Pierre de Brosse, with the stitched cognac leather and silver-rimmed dials below the Château de Langeais.](https://cdlm-driver.vercel.app/releases/v0.9.16/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.16/compare.html)

At *Place Pierre de Brosse*, follow the stitching above the two right-hand gauges back to the perforated leather under your thumbs. Switch to the chase camera to see the pleats through the rear window, then take the *Pont suspendu de Langeais* at golden hour and watch the sky catch the RIVE lettering.

### What changed on the RIVE 37 GT

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| In shadow, the gloves and wheel merged into one dark shape and the instrument hoods lost their colour. | Perforate the leather rim and knit a vented pattern into the gloves. Stitch the binnacles in *Selle de cognac* saddle leather and give the dials a radial sunburst finish, machined aluminium bezels and anti-reflective sapphire glass. | You can pick out the grip under each hand and read every numeral through the sheen on the dials. **85.5 fps** in the cockpit. |
| In midday sun the four tail lamps looked like flat plastic discs and the seat backs like smooth red panels. | Set fluted Fresnel rings over recessed reflectors in each polycarbonate lens. Stitch vertical pleats into the seats and add fine metallic flakes under a faint orange-peel texture in the *Bleu Paon* clearcoat. | The rings have depth even in daylight. Through the rear glass, light picks out each fold of leather. **93.9 fps** by the château. |
| At dusk the RIVE badge faded into the dark rear panel. | Raise the satin-brushed letters above the textured fascia and give the carbon diffuser a 2×2 twill weave. | The letters catch the sky between the ruby and amber lamps. The rings stay distinct and you can still see the seat pleats and dial bezels through the glass. **95.6 fps** on the bridge. |

### How it ran

Median GPU time · native **1920 × 1080** · WebGPU · RTX 2080 Ti · 360 frames per view. The fps figures above are measured averages for each whole view.

| Matched view | v0.9.15 → v0.9.16 | Change |
|---|---:|---:|
| Place Pierre de Brosse · Cockpit | 6.85 → 6.64 ms | −0.21 ms |
| Château de Langeais · Midday chase | 6.74 → 6.87 ms | +0.13 ms |
| Pont suspendu de Langeais · Golden hour | 5.03 → 5.19 ms | +0.16 ms |

The brightest HDR sample reached **1.082**, below the **1.10** bloom threshold. No warnings or errors were logged. All **188 of 188** tests passed.

### Where the illusion thins

* Above the cognac leather, the charcoal dash still looks a little smooth and slate grey. A darker, more pronounced matte Alcantara grain would help.
* At golden hour the outer silver exhaust rims look bright in the shadow under the bumper. The recess could cast a deeper shadow across the rims, with a little heat tint at the edges.

[Source changes · v0.9.15...v0.9.16](https://github.com/xLillium/cdlm-driver/compare/v0.9.15...v0.9.16) · 7 source files changed, 710 insertions(+), 15 deletions(-)
