# Bilingual street plates

Checked **2026-12-28**. The sources below identify inscriptions, not a complete
inventory of installed signs. `districtSign` matches the place ID, exact street
name and a small window around the indicated stretch. These windows are estimates
from OpenStreetMap corners, not district boundaries. London and New York use
`road-facts.json` and the other cities use `signs.json`.
An unlisted cross street keeps its usual sign, even on the same post.

| District | Streets and limits | Evidence checked 2026-12-28 |
| --- | --- | --- |
| San Francisco Chinatown | California to Broadway, Grant to Stockton: Grant Avenue 都板街, Stockton Street 市德頓街, Waverly Place 天后廟街, Clay Street 企李街, Washington Street 華盛頓街 and Pacific Avenue 柏思域街. | [Official and alternate Chinese names](https://en.wikipedia.org/wiki/List_of_streets_and_alleys_in_Chinatown,_San_Francisco). Omit streets with competing transcriptions such as Jackson. |
| New York Chinatown | Canal Street 堅尼街 from Baxter to Bowery; Mott Street 勿街 from Chatham Square to Canal. | [Canal sign](https://commons.wikimedia.org/wiki/File:Canalstreet.jpg), [official wording](https://zh.wikipedia.org/zh-hk/堅尼街_\(曼克頓\)) and [Mott sign and transcription](https://signs.starrery.com/city/new-york/). |
| Los Angeles Chinatown | West College Street 大學街 between Hill and Spring. The plate says College, with W on the block line. | [College at Broadway, 300 W](https://commons.wikimedia.org/wiki/File:College_Street_and_Broadway,_Chinatown,_LA.JPG). This photo does not establish a Chinese name for Broadway. |
| Honolulu Chinatown | Maunakea Street 摩那基亞街 from Nimitz to Beretania. | [900 block at Nimitz](https://commons.wikimedia.org/wiki/File:Honolulu_Chinatown_Street_sign.jpg). |
| Vancouver Chinatown | Shanghai Alley 上海巷 between West Pender and Taylor; Main Street 緬街 from East Georgia to East Pender; East Georgia Street 佐治東街 only at Main. | [Shanghai Alley inscription](https://paper.xinmin.cn/html/xmwb/2024-08-21/15/191162.html) and [Main and East Georgia signs and bilingual caption](https://commons.wikimedia.org/wiki/File:2010-08_Georgia_and_Main.jpg). |
| London Chinatown | Gerrard Street 爵祿街 between Wardour Street and Gerrard Place. | [Gerrard Street W1 plate](https://commons.wikimedia.org/wiki/File:Bilingual_StreetSign_in_LondonChinaTown.jpg). |
| London Banglatown | Brick Lane ব্রিক লেন from Hopetown Street to Woodseer Street, not north to Bethnal Green Road. | [Brick Lane plates](https://commons.wikimedia.org/wiki/File:Brick_Lane_street_signs.JPG) and [Bengali spelling](https://bn.wikipedia.org/wiki/ব্রিক_লেন). |
| Toronto Koreatown | Bloor Street West between Christie and Bathurst, not the Yonge Street district. | [Bloor plate](https://commons.wikimedia.org/wiki/File:Koreatown_Toronto_sign.jpg), [district legend](https://commons.wikimedia.org/wiki/File:Toronto_Korean_Town_4_\(8438445512\).jpg) and [caption and corridor](https://en.wikipedia.org/w/index.php?title=Koreatown,_Toronto&oldid=1265931580). |

`name2` always holds the non-English inscription. Honolulu and Vancouver draw
Chinese **above** English. The others draw it below, on separate panels in
San Francisco and Banglatown. Toronto's 한국마을 means “Korea Village”: it is
the district legend, not a translation of Bloor. No sign is inferred from a
neighbourhood name alone.

Dubai's [area colours](https://www.wam.ae/en/article/c2mg2z8-urban-planning-committee-rta-and-dubai)
vary. Limit the library's red Zaa'beel 1 plate to the mapped Al Majlis Street
and Street 49 crossing; other corners keep plain signs.

## City plates

Checked 2026-12-28. Savannah's [Bull Street at Bay Street](https://commons.wikimedia.org/wiki/File:Corner_of_Bull_Street_and_Bay_Street,_Savannah,_Georgia.jpg)
shows white mixed-case lettering and an abbreviated suffix on green. Montreal's
[Avenue Viger at Rue Saint-Urbain](https://commons.wikimedia.org/wiki/File:MTL_Rue_Saint-Urbain_Avenue_Viger_signage_2015.jpg)
shows the smaller street type above the name in black on white. Dimensions,
typefaces and colours are estimates; the viewer doesn't infer a borough.
