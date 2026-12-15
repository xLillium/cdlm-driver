# Opal globes, coach glass & café terraces

[Drive Cinéma](https://cdlm-driver.vercel.app/?place=cinema&drive&quality=native) / [Gare](https://cdlm-driver.vercel.app/?place=gare&drive&quality=native) / [Collège](https://cdlm-driver.vercel.app/?place=college&drive&quality=native) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.17/compare.html)

[![The RIVE facing Cinéma Jean-Hugues Anglade on Place Léon Boyer, with opal globes above the parked cars on the left.](https://cdlm-driver.vercel.app/releases/v0.9.17/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.17/compare.html)

On *Place Léon Boyer*, slide across the lamp on the left until you can trace the iron scrolls between the globes, then look for the sky in the glass above the cinema doors. Switch to *Gare* for the glowing pizza kiosk beside the crossing, then to *Collège* to pick out the seat backs behind the Rémi coach’s tinted windows.

### What changed around Langeais

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| At *Cinéma Jean-Hugues Anglade*, a white halo swallowed the edges of the globes in daylight. The posters looked pasted onto the wall. | Shade the frosted opal glass separately from the light inside. Recess the slate-blue doors, fit handles and add angle-dependent reflections to the arched window and all four poster cases. | The daytime HDR peak fell from **2.516 to 1.029**. The ironwork stays sharp at noon and the lamps still glow at dusk and night (**2.023 / 2.861**). **−0.151 ms** by day, **+0.028 ms** at night. |
| On *Place Joseph Martin*, the La Fringale pizza dispenser was a black box. The station arches looked flat. | Fit a lit touchscreen, contactless terminal, collection slot and *24H / 24* poster into a satin charcoal cabinet. Set reflective fanlights and metal push bars into slate-blue station doors. | You can spot where to order from across the road. Timber slats on the cycle shelter and clear *TER Val de Loire* signs mark the station entrance. **−0.142 ms** at the station. |
| Outside *Collège Marie-Amélie Le Fur*, a fixed reflection smeared the windscreen and blue side panes hid the cabin. | Tint the coach glass, light the amber SCOLAIRE matrix and projector lamps, and layer road dust over the lower paintwork. Give the curved entrance canopy ribs and a sky reflection. | Seats show through the tint. The coach lights and reflective crossing signs stand out against the trees. The Z-TER train also picks up the sky in its alloy and glass. **−0.078 ms** at the collège. |
| Shop windows looked flat, and the painted signs and roller shutters caught the light alike. | Use Schlick Fresnel reflections on bevelled plate glass, with live rain response. Tune the lacquer on each *enseigne* and stretch highlights along the corrugated zinc coating at *Le Reinitas*. | Look straight through the glass at night or skim past for street reflections. Ochre *Concept Optique*, navy *Café du Château* and the raised crimson lettering at *La Fringale* keep distinct finishes. |
| Bare tables made the terraces feel closed. | Set 75 collision-checked pieces of tableware on 25 tables in two instanced draws. Pair crimson metal chairs with a folded canvas parasol sculpted along each pleat. | The tables look set for service. The shopfront and terrace changes together added **0.137–0.279 ms**. HDR peaks stayed at **0.983–1.063**, below the **1.10** bloom threshold. |

Explore the shopfronts and terraces on [Rue Thiers](https://cdlm-driver.vercel.app/?place=thiers), [Rue Gambetta](https://cdlm-driver.vercel.app/?place=gambetta) and around the [Kiosque](https://cdlm-driver.vercel.app/?place=kiosque).

### How it ran

WebGPU · native **1920 × 1080** · RTX 2080 Ti · 360 frames per view. The figures below measure GPU time for each whole view across the civic changes. Lower times leave more of the frame available for rendering. Gameplay FPS was not measured here.

| View | GPU time | Change |
|---|---:|---:|
| Cinéma · Day | 7.621 ms | −0.151 ms |
| Cinéma · Night | 7.905 ms | +0.028 ms |
| Gare | 9.019 ms | −0.142 ms |
| Collège | 6.555 ms | −0.078 ms |
| Mairie | 8.148 ms | +0.143 ms |
| Rue Thiers · Night rain | 9.502 ms | −0.061 ms |

All **188 of 188** tests passed. In a blind comparison, reviewers unanimously preferred the new version in all three views, with a score of **7/10** and no severe defects.

### Where the illusion thins

* Up close at the station, the pizza poster runs a little too orange-yellow and the fine print below *24H / 24* looks soft.
* The collège canopy reflects the sky almost like a mirror. Frosted polycarbonate should scatter more of that light.
* The bright white fascia at *Le Reinitas* could use a little weathering. The gold *DUO COIFFURE* lettering loses contrast at an angle, and the herb pots on *La Fringale*’s tables could use finer detail.

[Source changes · v0.9.16...v0.9.17](https://github.com/xLillium/cdlm-driver/compare/v0.9.16...v0.9.17) · 8 source files changed, 1,597 insertions(+), 25 deletions(-)
