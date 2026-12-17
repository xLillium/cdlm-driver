# v0.9.43 · A living Langeais

### Sunday in Langeais

[Visit the Sunday market](https://cdlm-driver.vercel.app/?place=marche) · [Watch the four comparisons](https://cdlm-driver.vercel.app/releases/?v=v0.9.43&motion=1)

[![Sunday stalls by Les Halles](https://cdlm-driver.vercel.app/releases/v0.9.43/hero.jpg)](https://cdlm-driver.vercel.app/?place=marche)

Walk under the awnings on Place de l’Europe and into the shade of Les Halles. Four sellers work the counters, shoppers linger over the produce and a paper bag swings with its owner’s stride. The bread, fruit, chalkboards and eight stalls are our interpretation of market day. The [municipal guide, page 11](https://langeais.fr/wp-content/uploads/2025/08/00-LgsPrat20252026web.pdf#page=11) gives the location and Sunday hours.

Choose **Marché du dimanche** on the map for a morning visit at any point in the week. Select **Les Halles** for the usual square. Moving into the evening also packs the market away. Press **F** to walk, then **C** for the first-person view.

### From the library to the château

- Follow a reader from the [library](https://cdlm-driver.vercel.app/?place=bibliotheque) towards the mairie. Look for a book in their hand.
- Near the [tourist office](https://cdlm-driver.vercel.app/?place=tourisme), a pedestrian checks both directions on Rue Thiers. Traffic slows, waits with brake lights on and moves off when the crossing clears. You still control your own brakes.
- On [Rue Gambetta](https://cdlm-driver.vercel.app/?place=gambetta), guests turn towards each other, lift an espresso and set it back down. Listen for a little clink. Fewer guests stay in the rain and the terrace empties on a wet night.

Use WebGPU with traffic enabled to see the residents. The Sunday setting is optional and the crossing is specific to Rue Thiers. The four gallery clips use identical camera paths across 459 frames per version. The cars in the crossing comparison start at the same distances in both builds.

### Checks

All 368 automated checks passed. The market, café and crossing were exercised in the game with the Clio. Eight fixed-camera checks at native 1920 × 1080 on an RTX 2080 Ti stayed within 16.67 ms of GPU time at the 95th percentile, including the rainy market and wet Rue Gambetta by night.

The three-minute Clio drive in night rain averaged 79.5 fps with no frames over 50 ms. The 95th percentile was 20.8 ms on this 144 Hz display, above the 16.67 ms target. The 99th percentile was 27.7 ms. The GPU reported thermal throttling during the drive. The first jump to the château took 41.6 ms.

[Changes since v0.9.42](https://github.com/xLillium/cdlm-driver/compare/v0.9.42...v0.9.43)
