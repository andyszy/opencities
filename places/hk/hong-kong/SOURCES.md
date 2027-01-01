# Sources for Hong Kong

These parts of the map are under other terms than the rest of the city data. See [DATA-LICENSE.md](../../../DATA-LICENSE.md).

- **Hong Kong:** ground heights from [GEDTM30 v1.2](https://zenodo.org/records/18887460) by OpenGeoHub and the Open-Earth-Monitor project (Ho et al., 2025), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OpenCities resampled them and lowered streets that were too steep.

## South Island Line pilot train (checked 2026-12-31)

- [Southern District Council, *New Trains of the South Island Line (East) – Supplementary Paper*](https://www.districtcouncils.gov.hk/south/doc/2012_2015/en/committee_meetings_doc/TTC/158/TTC_2012_13_EN_Supplementary.pdf), provided by MTR Corporation (2012): ten sets of three Changchun-built cars; white-toned body with dark window/door surrounds, a red line at the top and a streamlined front. This is a medium-capacity **subway** line, not the separate Light Rail system.
- [MTR South Island Line route](https://www.mtr.com.hk/en/corporate/operations/route_sil.html): Ocean Park and Wong Chuk Hang are on this line, which has open-air track in the Hong Kong map.
- [*港鐵南港島綫列車*](https://zh.wikipedia.org/zh-hk/S-Train_(%E6%B8%AF%E9%90%B5)) (Wikipedia, used where no primary car-length specification was available): S-Train / DKZ50, 22.77 m for each end car, 21.60 m for the middle car, 67.14 m overall, five door pairs per car. For OpenCities' fixed 0.6 m gap between cars, the rendered bodies are shortened by an estimated 0.4 m each to keep the same overall length. Nose depth and paint shades are estimates, not color specifications.
- Open photo of the S-Train at Ocean Park Station: [file page](https://commons.wikimedia.org/wiki/File:MTR_SouthIslandLine_STrain_A511-B906-A512_OCP.jpg), [original file](https://upload.wikimedia.org/wikipedia/commons/f/fa/MTR_SouthIslandLine_STrain_A511-B906-A512_OCP.jpg), by **Plaraildaisuki**, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Referenced for context only; no photo, texture or traced geometry is included.
- The current train renderer supports only two or three door pairs per car: the pilot uses three approximated positions (center and about 26% of body length either side), **not** the real five. Exact positions of all five pairs were not verified. Accurate boarding positions need a shared engine extension for five independently animated and platform-checked doors per side. The cab shape likewise only approximates the panoramic, driverless front. Other MTR lines have different or mixed fleets, so this pilot does not assign them S-Trains.

## South Island Line station pilot (checked 2027-01-01)

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The adapter uses the seven MTR entrance rows in [signs.json](signs.json) (read 2026-12-27), including the Traditional Chinese and English names and the builder's estimated inward bearings, not surveyed sign orientations. Stop-pair centers are rounded from [rails.json](rails.json). `SIL` is a service key, not a badge or a paint specification.

| Station | Route 6, westbound (stop → platform) | Route 7, eastbound (stop → platform) | Station footprint in [scene.json](scene.json) and [facts.json](facts.json) |
| --- | --- | --- | --- |
| 海洋公園 Ocean Park | 1 → 19 | 3 → 18 | `w391176774` |
| 黃竹坑 Wong Chuk Hang | 2 → 21 | 2 → 20 | `w302998785` |

These are zero-based indices in this snapshot, not public platform numbers. Both directions run on bridge tracks. The test probes the deck triangles 4 m sideways from each stop, not a boarding distance. At Wong Chuk Hang the two polygons meet along a seam. The westbound edge is over 3 m from the track center at the stop, beyond the current 2.5 m door check there. A station match does not guarantee boarding.

**Access check, not a walkable route.** Heights below are meters above map zero. The straight approaches from nearby road vertices are clearance probes, not mapped pedestrian links.

- Ocean Park: from road 10124 at (east 724, south 4358) to the 263° entrance is 8.9 m. The station shell blocks the entrance at ground level (10.9 m). Nearby raised road 567 at (730, 4355) is at 23.1 m, not the platforms at 27.1–27.3 m. The platform samples are above the modeled station roof.
- Wong Chuk Hang: from road 7923 at (−45.5, 4435.5) to the 210° entrance is 11.9 m. The shell blocks the entrance at ground level (9.2 m) and overlaps the platforms at 15.0–15.4 m. Both ends of nearby steps `w454129801` and `w454129802` in [stairs.json](stairs.json) fall inside that footprint. They do not establish a connection to either deck.

The operator's station plans could not be opened for this check. Still needed: entrance IDs and levels (including any footbridge approaches), connected pedestrian ways through the concourse, gate openings, and stair or lift endpoints with heights on each level. The station blocks need verified openings and clearance before enabling a street-to-platform route. No exit letters, level assignments or access geometry were inferred.
