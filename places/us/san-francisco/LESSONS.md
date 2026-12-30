# What we learned about San Francisco

- **The Golden Gate Bridge is three models, drawn by `site/scripts/art/golden-gate-bridge.mjs`.** A model can reach 500 m from its own spot, and the bridge is 2 km long. Run the script again after `npm run new` or `npm run roads`, because it also edits `scene.json`: it takes out the two cables that the laser scan left there, sets the road's height, removes the posts under the bridge and adds the two walkways.
- **A laser scan can't draw a bridge like this.** It gave the towers rows of office windows, made the cables wobble and missed the vertical ropes. Take the sizes from the bridge district's page, and only the line, the road's height and the cables' curve from the scan.
- **A part that hangs over water needs `terrainFit`.** Without it, the lowest corners of a model are drawn down to the ground, so the middle of the bridge grew two false piers.
- **Lane lines go 0.12 m above the map's road.** The builder also lowers a bridge's model by 0.2 m, so the script adds that back.
- **The Bay Bridge still has the old cables from the scan,** without vertical ropes.
