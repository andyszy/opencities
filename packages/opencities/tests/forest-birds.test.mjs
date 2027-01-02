import assert from "node:assert/strict";
import test from "node:test";
import PLACES from "../src/engine/explore/wildlife-places.json" with { type: "json" };
import { LOOKS } from "../src/engine/explore/bird-looks.ts";
import { habitOf } from "../src/engine/explore/bird-ways.ts";
import { chooseFlock, fitOf } from "../src/engine/explore/bird-choice.ts";
import { animalsOf } from "../src/engine/explore/wildlife.ts";

const FOREST = ["white-rumped-shama", "red-billed-leiothrix", "oahu-amakihi", "oriental-pied-hornbill", "great-hornbill"];

test("the new forest birds sit alone or in pairs, and a tree suits them better than a town", () => {
  for (const id of FOREST) {
    assert.equal(LOOKS[id].way, "song", id);
    const habit = habitOf(id, LOOKS[id].way);
    assert.deepEqual(habit.many, [1, 2], id);
    assert.ok(habit.seats.tree > habit.seats.ground + habit.seats.lawn, id);
    assert.ok(fitOf(id, "forest") > fitOf(id, "town"), id);
  }
});

test("Oahu lists the hill birds, Khao Sok lists the hornbills, and a place without those sightings lists neither", () => {
  const laie = Object.fromEntries(animalsOf("us/laie").birds);
  assert.ok(laie["white-rumped-shama"] > laie["oahu-amakihi"]);
  assert.equal(laie["oahu-amakihi"], 1);
  assert.equal(laie["great-hornbill"], undefined);
  const sok = Object.fromEntries(animalsOf("th/khao-sok").birds);
  assert.ok(sok["oriental-pied-hornbill"] > sok["great-hornbill"]);
  assert.equal(sok["great-hornbill"], 1);
  assert.equal(sok["white-rumped-shama"], undefined);
  const york = Object.fromEntries(animalsOf("us/new-york").birds);
  for (const id of FOREST) assert.equal(york[id], undefined, id);
  assert.ok(PLACES["us/laie"].birds.includes("white-rumped-shama"));
});

test("in the forest the new Oahu birds can be chosen, and downtown still prefers the town list", () => {
  const list = animalsOf("us/laie").birds;
  let seed = 3;
  const chance = () => { let t = (seed = (seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const count = (habitat, id) => {
    let n = 0;
    for (let i = 0; i < 500; i++) if (chooseFlock(list, habitat, i % 4, false, [], chance) === id) n++;
    return n;
  };
  assert.ok(count("forest", "white-rumped-shama") > count("town", "white-rumped-shama"));
});
