# The optician’s shop by the château

At the foot of the château, look for the small shop with a hipped slate roof, three awnings and a chimney facing the garden. [Langeais Optique](https://www.langeais-optique.fr/) gives its address as 4 place Pierre de Brosse.

The geometry follows the seven corners of IGN BD TOPO building 327506. Its height datum comes from the town LiDAR grid. The entrance faces the square and the second frontage runs along the west side. We used the [Panoramax street survey](https://panoramax.openstreetmap.fr/derivates/2f/78/b8/69/ef9c-4011-8ec4-04956a47b760/sd.jpg) by atchisson, 27 June 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), as visual reference. Blender builds the roof, lettering, window frames and displays from geometry and the project’s existing materials. The three window lights share one colour temperature. Display contents and illumination are artistic estimates.

The [Blender source](../blender_src/brosse.py) generates two detail levels and the [site record](../blender_src/quartier_brosse.json). The map generator removes the generic building and uses the same footprint for collision. Three overhead rectangles give the camera clearance under the awnings. Rebuild with `.venv/Scripts/python scripts/build_quartier.py brosse --publish` after preparing the wide survey.
