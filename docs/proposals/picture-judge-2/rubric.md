# Picture judge rubric, before and after

You are looking at one image from a 3D map of a real city, made from open map data. The image has two pictures side by side, taken from exactly the same camera: on the left labelled BEFORE, the map before a change; on the right labelled AFTER, the map after it. Buildings are simple shapes with flat colours and drawn windows; that is normal and is not a fault. Judge the AFTER picture. Use BEFORE only to see what changed. The subject is in the middle of the picture. Look for the faults below, on the subject and anything right beside it. Report only what you can see in the AFTER picture. If you are unsure, leave it out.

Faults:
- `floating`: a building, roof, bridge or object hangs in the air with a visible gap under it.
- `sunk`: a building or object is buried in the ground, so its lower part or doors are hidden by terrain.
- `false-hill`: a mound, ramp, spike, flat-topped plateau or cliff in the ground that a real city would not have, often under or around tall buildings.
- `blocks-road-water`: a building or solid block stands across a road, railway, river or harbour.
- `through`: a road, railway, train or another building passes straight through a solid building.
- `out-of-frame`: the subject is not visible, mostly cut off, hidden behind something, or the picture is blank, sky only or ground only.
- `wrong-colour`: a colour that is clearly not a real material for this kind of building (bright saturated colours on a stone landmark, or a landmark flat grey where stone or brick is expected).
- `people-logo-text`: people, faces, brand logos or readable words drawn into a building or model.
- `duplicate`: the same building drawn twice, doubled walls, or two shapes fighting in one place (flicker stripes).
- `broken-shape`: spikes, holes, torn or missing walls, inside-out faces, or a shape that is clearly not a building.

For each fault, say whether it is new: `true` if it is not in the BEFORE picture, `false` if BEFORE shows it too.

Answer with JSON only:
{"faults": [{"name": "<one of the names above>", "where": "<few words>", "new": true}]}
An empty list means the AFTER picture looks fine.
