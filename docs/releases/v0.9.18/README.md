# Living Langeais townsfolk, café patrons & heritage driver craft

[Drive Château de Langeais](https://cdlm-driver.vercel.app/?place=chateau) · [Drag across matched views](https://cdlm-driver.vercel.app/releases/v0.9.18/compare.html)

[![Two patrons at the Pâtissier Chocolatier terrace, one in a green hoodie and the other in a blue scarf and plum cardigan.](https://cdlm-driver.vercel.app/releases/v0.9.18/hero.jpg)](https://cdlm-driver.vercel.app/releases/v0.9.18/compare.html)

On *Place Pierre de Brosse*, press **F** to step out of the RIVE and watch the sky slide across your helmet as you turn. Stroll past the *Pâtissier Chocolatier* café terrace and look for the glint in the eyes of the woman in the blue scarf.

### What changed around Langeais

| What looked artificial | Technique | Visible & FPS impact |
|---|---|---|
| Faces and hands looked like painted clay in the shade. | Use pre-integrated subsurface scattering to soften the transition from sunlight to shadow across different skin tones. | Lighter cheeks, noses and fingers pick up a warm blush. Deeper complexions keep their warmth in shadow. The full café view took **6.226 ms** (≈161 fps). |
| Eyes looked dry and dark hair merged into a single silhouette. | Add a Fresnel reflection to the cornea that follows the blink. Shift the anisotropic highlight along each hair tangent. | A small catchlight disappears as the lids close. A soft band of light crosses straight bangs, while cool skylight picks out individual curls. |
| Knitwear, denim and leather caught the same light. | Give wool and cotton a soft sheen at grazing angles. Use a fine satin grain on leather bags, boots and gloves. | The weave shows along the scarf and cardigan. On [Rue Anne de Bretagne](https://cdlm-driver.vercel.app/?place=anne), the resident’s bag stands out against the coat. The street view took **5.964 ms** (≈168 fps). |
| The helmet looked as dull as the racing suit. | Layer automotive clear coat over the shell, reflect the live Touraine sky in the lacquer and smoked visor, and give the dark teal *RIVE 37* Nomex suit a cloth sheen. | The sky moves across the shell while soft highlights follow the folds of the suit. Wetness tracks the rain as street detail changes with distance. The Château walk took **5.964 ms** (≈168 fps). |
| Shoes seemed to float above the cobbles and seated feet met the table pedestal. | Project soft elliptical contact shadows from analytical capsules and adjust the seated ankle targets. | Shadows follow each step on sunny stone and shaded pavement. Seated patrons’ shoes clear the pedestal. |

### How it ran

WebGPU · native **1920 × 1080** · 4× MSAA · RTX 2080 Ti. The timings cover each whole view. The fps figures are GPU-time equivalents. All three views stayed inside the **16.67 ms** budget for 60 fps.

The brightest character sample reached **1.077** in HDR, below the **1.10** bloom threshold. Neither skin nor the white helmet triggered bloom in these samples. All **188 of 188** unit and integration tests passed. The production build completed cleanly.

### Where the illusion thins

* The character silhouettes still look stylized up close.
* In deep parasol shade, upturned faces and hands catch a little too much bounce light. The next pass could soften that fill and broaden the sharp sheen along the green hoodie to better suggest heavy cotton fleece.

[Source changes · v0.9.17...v0.9.18](https://github.com/xLillium/cdlm-driver/compare/v0.9.17...v0.9.18) · 4 source files changed, 781 insertions(+), 8 deletions(-)
