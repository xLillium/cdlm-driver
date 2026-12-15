# v0.9.22 · Living La Roumer Stream, Surveyed Roof-Seam Rescue & Office de Tourisme Gateway

[Drive Office de Tourisme](https://cdlm-driver.vercel.app/?place=tourisme) · [Drive La Roumer](https://cdlm-driver.vercel.app/?place=river) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.22/compare.html)

[![The teal RIVE between the lit pavilion and the amber windows of the Office de Tourisme at night.](https://cdlm-driver.vercel.app/releases/v0.9.22/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.22/compare.html)

On Allée de la Douve, drag from the ripples beneath the trees on the left to the wall beneath the dormer on the upper right. At the Office de Tourisme, look through the glass for the **ACCUEIL** desk in daylight, then switch to night and follow the light across the threshold to the bicycle hoops.

### What changed along the stream and at the gateway

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| A dormer floated over a missing section of wall on Allée de la Douve. | Split **396** gable junctions and corrected **617** crossed roof pitches across **634 buildings**. At `batiment.327257`, extending a neighbouring roof plane had put the seam at **57.890 m** instead of **45.090 m**. | The plaster wall now meets the roof beneath the dormer. This is one of **1,013** repaired seams. The river timing below includes both the roof and water changes. |
| La Roumer looked flat under the trees, with little sense of depth or current. | Extend the Loire’s WebGPU water effects to inland channels. Local depth charts control underwater fog. Refraction and caustics reveal stones and pebbles beneath the surface, while planar reflections pick up the banks. | Ripples follow the channel past wet stone edges. The bed fades in deeper water. **8.451 ms** on the GPU (**+0.078 ms**). |
| In daylight the visitor centre windows gave little sense of a room behind the glass. | Schlick Fresnel controls reflections by viewing angle. Box-projected, parallax-corrected cubemaps place the welcome desk, Loire maps and brochures behind the panes. | The foyer gains depth. An illustrated *LANGEAIS / Tourisme* plaque, polychrome brickwork, zinc trim and matte anthracite bicycle hoops frame the entrance. **9.263 ms** (**+0.048 ms**). |
| After dark the entrances around Hôtel Errard and the pavilion were hard to pick out. | Illuminate the round *œil-de-bœuf* windows and use light portals to carry the TOURISME foyer glow across the threshold. | Warm light reaches the paving, and the three round windows trace the gables above the doors. **9.703 ms** (**+0.239 ms**). |

### How it ran

WebGPU · RTX 2080 Ti · native **1920 × 1080** · **4× MSAA**. The figures above are 60-frame GPU medians for each complete view, with changes from v0.9.21. **0 of 528 GPU frames** exceeded the **16.67 ms** budget for 60 fps.

The Loire bridge view took **5.654 ms** (**−0.136 ms**). Each colour channel stayed within **1/255** of the previous image. All **203 unit tests** passed.

### Where the illusion thins

* The new upper-right wall on Allée de la Douve looks bare beside the stone quoins below. A little plaster variation would help.
* The short foam streaks repeat in the middle distance. Their spacing could vary more with the current.
* In daylight, the cool reflection in the far-right tourism office bay competes with the interior detail.
* At night, the foyer leans deep amber-orange beside the more neutral gold of the streetlamps. The next lighting pass could bring those colours closer.

[Source changes · v0.9.21...v0.9.22](https://github.com/xLillium/cdlm-driver/compare/v0.9.21...v0.9.22)
