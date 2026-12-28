import assert from "node:assert/strict";
import { test } from "node:test";
import { districtSign } from "../src/engine/explore/signs/districts.js";

// Both points are on the same street where it extends beyond the district.
for (const [id, name, style, name2, inside, outside] of [
  ["us/san-francisco", "Grant Avenue", "san-francisco-chinatown", "都板街", [37.795148, -122.406495], [37.798778, -122.407227]],
  ["us/new-york", "Canal Street", "new-york-chinatown", "堅尼街", [40.716831, -73.997766], [40.719401, -74.001881]],
  ["us/los-angeles", "West College Street", "los-angeles-chinatown", "大學街", [34.064026, -118.237482], [34.065304, -118.241167]],
  ["us/honolulu", "Maunakea Street", "honolulu-chinatown", "摩那基亞街", [21.311234, -157.864778], [21.314465, -157.859692]],
  ["ca/vancouver", "Main Street", "vancouver-chinatown", "緬街", [49.278585, -123.099776], [49.28229, -123.099611]],
  ["ca/vancouver", "Shanghai Alley", "vancouver-chinatown", "上海巷", [49.280618, -123.104942], [49.278585, -123.099776]],
  ["gb/london", "Gerrard Street", "london-chinatown", "爵祿街", [51.511772, -0.131138], [51.519279, -0.071768]],
  ["gb/london", "Brick Lane", "london-banglatown", "ব্রিক লেন", [51.519279, -0.071768], [51.524875, -0.071695]],
  ["ca/toronto", "Bloor Street West", "toronto-koreatown", "한국마을", [43.6645, -79.4158], [43.667, -79.403]],
]) {
  test(`${id}: ${name} only in the signed corridor`, () => {
    assert.deepEqual(districtSign(id, ...inside, name), { style, name2 });
    assert.equal(districtSign(id, ...outside, name), undefined);
  });
}

test("a signed corner does not confer its style on another street or place", () => {
  assert.equal(districtSign("us/los-angeles", 34.064026, -118.237482, "North Broadway"), undefined);
  assert.equal(districtSign("us/los-angeles", 34.064026, -118.237482, "East College Street"), undefined);
  assert.equal(districtSign("us/los-angeles", 34.1016, -118.305, "Hollywood Boulevard"), undefined);
  assert.equal(districtSign("us/other", 40.716831, -73.997766, "Canal Street"), undefined);
  assert.equal(districtSign("gb/london", 51.519279, -0.071768, "constructor"), undefined);
});
