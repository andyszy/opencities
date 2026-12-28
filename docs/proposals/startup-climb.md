# Opening time on butter, 28 December 2026

**No engine change kept.** The third candidate opened faster in all 28 warm pairs, but London from above missed the picture limit, and the speed checks missed memory and freeze limits. That made three attempts without a result that passed every check.

## What took time

Baseline `298efb6b8f14a0a4994d8c5fff9db0cc93479f6a`, Apple M2 on Asahi Linux, Chromium 153.0.8010.36. Every visit checked for Apple M2 on ANGLE Vulkan (Mesa, Borealis), not software rendering. Only Paris, London and Fareham were prepared, without the unrelated Bay connector and shared decks.

Two warm visits with marks, in ms. Downloads overlap construction; the first column includes parsing and unpacking. Early shader preparation overlapped other work (42–87 ms in Paris, 79–102 in London). Ready means `mountCity` to `onReady`, not GPU presentation.

| Place | Through base data | Renderer and ground | Setup to squares | Opening squares | Terrain load and yield | Final preparation to ready |
| --- | --- | --- | --- | --- | --- | --- |
| Paris | 133 / 133 | 240 / 262 | 92 / 48 | 1319 / 1341 | 96 / 125 | 49 / 112 |
| London | 202 / 198 | 382 / 398 | 86 / 99 | 832 / 849 | 129 / 124 | 51 / 49 |

CPU samples pointed to `cornersOf` (writing, looking for repeats and splitting attributes), Paris sections and London models. I tried:

1. Copy each attribute one vertex at a time instead of one component at a time, unrolling sizes 3 and 4. Slower; discarded.
2. Instead, pack positions, walls, normals, building data, paint and indices straight from the float corner list into final buffers for square buildings, sections and models. Avoids intermediate attributes and a second pass. London won only five pairs.
3. On top of 2, write roads and sidewalks directly to a preallocated float buffer, using scalar coordinates instead of vectors and copied lines. This tests the combination, not the roads alone. It passed timing twice but failed the other checks below.

## Paired opens

Preselected warm `PHONE=1` (390 × 844, DPR 2, 4× CPU slowdown), Paris and London separately. A temporary copy of `frames.mjs` stopped after ready and renderer identification, before the route. Same compressed localhost server logic, separate roots, fresh contexts, one discarded visit each, then AB, BA alternating. Require about 20% or seven faster pairs in both cities, then repeat in a fresh browser. Cold used `speed.mjs`'s `FIRST=1` shader changes. Times rounded to ms in pair order; percentages compare unrounded medians. The apparent London tie in 3 favored B by 0.7 ms.

| Attempt | City | A baseline | B candidate | Medians A → B | Faster |
| --- | --- | --- | --- | --- | --- |
| 1 | Paris | 2001,1926,1980,1992,1984,1974,1961 | 2064,1981,2042,2028,2000,2041,1891 | 1980 → 2028 (+2.4%) | 1/7 |
| 1 | London | 1681,1713,1674,1633,1693,1770,1662 | 1618,1746,1670,1673,1763,1739,1700 | 1681 → 1700 (+1.2%) | 3/7 |
| 2 | Paris | 1989,1952,2027,1959,2065,2021,1963 | 1828,1916,1902,1830,1842,1948,1806 | 1989 → 1842 (−7.4%) | 7/7 |
| 2 | London | 1799,1632,1757,1683,1632,1758,1766 | 1670,1678,1599,1611,1633,1673,1566 | 1757 → 1633 (−7.1%) | 5/7 |
| 3 | Paris | 1938,1948,1908,2089,1967,2038,2008 | 1868,1810,1869,1900,1793,1844,1923 | 1967 → 1868 (−5.1%) | 7/7 |
| 3 | London | 1820,1713,1703,1646,1668,1648,1686 | 1595,1613,1569,1593,1645,1571,1686 | 1686 → 1595 (−5.4%) | 7/7 |
| Repeat | Paris | 2033,1945,1926,2027,1972,1929,2039 | 1868,1787,1895,1835,1837,1807,1884 | 1972 → 1837 (−6.9%) | 7/7 |
| Repeat | London | 1691,1672,1634,1698,1682,1701,1752 | 1586,1576,1625,1679,1590,1669,1566 | 1691 → 1590 (−6.0%) | 7/7 |
| Cold 3 | Paris | 2136,2158,2146,2133,2108,2082,2008 | 1964,1860,1977,1985,1963,2039,1891 | 2133 → 1964 (−7.9%) | 7/7 |
| Cold 3 | London | 1769,1953,1769,1754,1896,1679,1754 | 1598,1704,1681,1786,1672,1750,1632 | 1769 → 1681 (−5.0%) | 5/7 |

## Why 3 stayed out

Changed RGB pixels out of 1,316,640 per view, including credits. Reduced motion alone left up to 2% street drift from idle animation, so these use fixed animation timestamps, seeded randomness, trains at 90 s and the same walk starts. Above used 2300 m and rise 1.35. Draw and triangle counts matched in all 15 fixed views.

| Place | Opening | Above | Street | Sunset | Night |
| --- | ---: | ---: | ---: | ---: | ---: |
| Paris | 22 | 580 | 0 | 17 | 49 |
| London | 81 | **2685 (0.204%)** | 0 | 123 | 114 |
| Fareham | 0 | 0 | 0 | 0 | 0 |
| London baseline vs itself | 104 | **2742 (0.208%)** | 0 | 118 | 111 |

The same-build control also failed 0.05%, so this does not establish a visual regression. A separate check of roads, sidewalks and square geometry found identical index and attribute bytes in 902 comparisons across the three places. All 12 corner and square-mount tests passed on butter.

Single `speed.mjs` checks adapted for Vulkan and the same server, A → B. Shape buffers and opening data stayed equal. London exceeded 150 MB even on A. Freeze times crossed 200 ms; these samples do not establish whether the candidate caused the differences.

| Place | Warm opens ms | Warm freeze ms | Cold freeze ms | Warm heap MB | Cold heap MB | Shapes / data MB |
| --- | --- | --- | --- | --- | --- | --- |
| Paris | 1824 → 1993 | 121 → 234 | 145 → 210 | 73 → 75 | 86 → 83 | 225 / 1.30 |
| London | 1947 → 1681 | 172 → 130 | 256 → 210 | 175 → 183 | 176 → 181 | 200 / 1.95 |
| Fareham | 765 → 836 | 90 → 161 | 209 → 218 | 41 → 45 | 31 → 36 | 67 / 0.45 |

Next: isolate London's same-build drift with frame-by-frame captures and compare retained heap after identical upload and collection points. Then retest fused packing and roads separately, with paired long-task traces, before considering either for the viewer.
