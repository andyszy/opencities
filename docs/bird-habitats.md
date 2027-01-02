# Where each bird lives

The birds of a place still come from sightings in [`wildlife-places.json`](../packages/opencities/src/engine/explore/wildlife-places.json). Those counts favor towns, because that is where most people watch birds. The habitat of the spot where someone is standing now weighs that list, so a wooded hill is not filled with the birds of the streets.

Each kind's habitat comes from [AVONET](https://doi.org/10.6084/m9.figshare.16586228.v7): Tobias, J. A. et al. (2022), *AVONET: morphological, ecological and geographical data for all birds*, Ecology Letters 25, 581–597, [doi:10.1111/ele.13898](https://doi.org/10.1111/ele.13898). The dataset is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We used the BirdLife sheet of Supplementary dataset 1, version 7, fields `Habitat`, `Habitat.Density` and `Primary.Lifestyle`. Where a name in that sheet differed, the eBird or BirdTree sheet supplied the same fields. The profiles are in [`bird-habitat.json`](../packages/opencities/src/engine/explore/bird-habitat.json). We changed the scores only by mapping those fields onto the six habitats the map can see: town, park or lawn, open grass, forest, water's edge and farmland. No city has its own list.

A bird that AVONET places on the ground, and not in forest, keeps a lower forest score. Closed woods are not the open woodland or the streets where those birds feed. That is a mapping of the source fields, not a list for one city.

Street chickens are the exception in the scores only. AVONET records *Gallus gallus* as the forest junglefowl. The birds on these maps are the free-roaming hens people report in towns, and the existing rule that keeps a flock of hens on those streets stays.

The license asks for a credit. This page is that credit.

## Forest birds added from sightings

Five forest birds were missing from the shapes, though GBIF records them. On Oʻahu the hills around Lāʻie, from 2016 to 2026, CC0 and CC BY: white-rumped shama, 118 records; red-billed leiothrix, 86; Oʻahu ʻamakihi, 7. At Khao Sok: oriental pied hornbill, 91; great hornbill, 77. The ʻamakihi is near threatened and the great hornbill is vulnerable, so each keeps a weight of 1. The others use the same square-root weights as the rest of the list.

They use the songbird way: one or two birds, and a tree more often than the ground. Length and, where the page gives it, weight come from Wikipedia pages checked on 2027-01-02: [white-rumped shama](https://en.wikipedia.org/wiki/White-rumped_shama), [red-billed leiothrix](https://en.wikipedia.org/wiki/Red-billed_leiothrix), [Oʻahu ʻamakihi](https://en.wikipedia.org/wiki/O%CA%BBahu_%CA%BBamakihi), [oriental pied hornbill](https://en.wikipedia.org/wiki/Oriental_pied_hornbill), [great hornbill](https://en.wikipedia.org/wiki/Great_hornbill). The other measurements are scaled from the white-eye or the jungle crow, because those pages do not give them. Habitat weights follow the forest habitat those pages describe, not a new AVONET extract.
