# São Paulo

## Rebuild the central map

Use a recent OpenStreetMap extract of São Paulo state with complete ways around the map. Run from the repository root with the local file in place of `sp.osm.pbf`.

```sh
npm run new -- "São Paulo, Brazil" --at="-23.5615,-46.66" --reach 6800 --most 23800 --extract sp.osm.pbf --near="-23.5464,-46.6388" --mid="-23.558,-46.641"
node site/scripts/art/sao-paulo-rails.mjs sp.osm.pbf --grade
npm run ready -- br/sao-paulo
```

Keep [the city settings](../../../packages/opencities/src/builder/cities/br-sao-paulo.mjs) and the [source notes](SOURCES.md) together when changing the data. The [drawing script](../../../site/scripts/art/sao-paulo.mjs) takes a temporary output folder and prints a command for each model.

## Check the ground before drawing the walls

- The usual coastal elevation cutoff leaves bumps under streets here. The plateau needs a 900 m ceiling. Compare the valley near Mercadão, the Paulista ridge, and the bank below MASP. If MASP is filled in, check that the extract includes [the update separating the columns](https://www.openstreetmap.org/changeset/191836756).
- At Museu Paulista, average the ground at the ends of both wings. Draw the stairs above the foot of the terrace. Test the path up from the garden as well as the descent. Only remove the trees inside the formal garden where its model supplies the planting.
- Check the shore of Ibirapuera, the roof of Luz and the Pacaembu pitch when changing the photo. The residual alignment corrections in [the CBERS reader](../../../packages/opencities/src/builder/cbers.mjs) describe the 27 February 2025 pass. Refit them for another date.
- Keep the mapped street trees first. Use canopy peaks to fill gaps, then distribute a separate allowance for continuous canopy inside parks. Testing individual walls and curbs keeps the sidewalk trees along angled buildings.
- Overture fills gaps in the map. Filter the two providers separately and check both the center and the corners of each roof against mapped streets, pitches, pools and open spaces. Aerial detections sometimes cover part of a junction.

## Follow both tracks along the Pinheiros

Use `--grade` once on a fresh scene. It levels the rail bed, clears trees and bridge supports from the running lines and lifts the crossings. For timetable or train changes, rerun the same command without `--grade` to write only `rails.json`.

Keep the tracks separate around the island platforms. Check the stops against the station roofs, since some station nodes mark an entrance. After changing the extract, check that the cycle bridge at Vila Olímpia and the transfer at Pinheiros still cross above the rails. The script recognizes those two paths by their endpoints.
