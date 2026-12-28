# Automation plan: faster reviews, measured speed, and a daily pulse

**Status:** first proposal, December 28, 2026, for William, Andy, Ben, Boxuan and Ruben. Apart from the fix in #732, nothing here is switched on. Section 9 lists who decides what.

Numbers are **measured** unless the text says **calculated** (worked out from measured numbers or listed prices) or **assumed** (a guess to be checked).

## 1. The short version

**Start with reviews.** Let a machine take pictures and fly the tour for every new place, as advice only. If that proves reliable, let data-only new places from trusted contributors merge by themselves. This is still far from 95%: most pull requests carry code, and a person must read code.

| What was asked for | What we found | What to do first |
| --- | --- | --- |
| Automate reviews | By file names alone, 28% of past merges fit a rule that a machine could check. About 10% could merge with no person at all | Picture and tour report on GitHub, advice only |
| Test graphics speed automatically | It works, but the noise hides small gains: don't trust changes of 1 to 3% | Count draws and triangles on every pull request. Time frames only for code that a person has read |
| Judge realism and delight | A model compares two pictures well. Its 0-100 score is not reliable yet | A "does anything look broken?" check. No public score |
| Measure how much is filled | 230 places, 5,018,807 buildings, 32,948 km² | A daily page that leads with buildings |
| Compare machines and costs | Free GitHub machines and two computers that Andy owns are enough for the proof | Rent no graphics machines yet |

**The two success metrics from the meeting:**

- **Area or pull requests added per day: ready now.** Area alone misleads, because whoever builds a place chooses how large its square is. So we report three numbers together (section 6).
- **A realism score from 0 to 100 against street-level pictures: not ready.** No person has rated the test pictures, and many places lack open photos.

## 2. Where review time goes today

We sorted all 398 merged pull requests and the 44 open ones by the files they change (read December 28, 01:20 UTC).

| Kind | Merged | Share | Median hours to merge |
| --- | --- | --- | --- |
| Small change that fits today's automatic rule | 28 | 7.0% | 0.8 |
| Building or 3D model only, outside that rule | 2 | 0.5% | 5.7 |
| New place, data only | 40 | 10.1% | 3.6 |
| Existing place, data only | 9 | 2.3% | 0.6 |
| **Place plus code** | **235** | **59.0%** | 2.4 to 7.8, by type |
| Code or site only | 82 | 20.6% | 0.7 |
| Documents and other | 2 | 0.5% | not listed |
| **All** | **398** | | **3.3** |

- **New places are the main work.** 209 of the 398 merges added one, but only 40 of those had no code.
- **The load is growing and sits with one person.** Merges went from 13 on December 24 to 247 on December 27. William's account did 68% of all merges.
- **Of the 44 open ones, 29** already have a comment from a maintainer.

**Already automatic:** the checks, tests and build, the size report, Claude's reading of every new version, and merging for small changes. [The rule for small changes](reviewing.md#small-changes-merge-by-themselves) began late on December 27, and did three of the 54 merges since (#659, #663, #677). We build on all of this.

**Fixed on December 28:** GitHub leaves out the text of very large files, and Claude's check counted them as unread. #732 fixes that, and Andy merged it under #720.

- **It works on #513.** The status went from "couldn't read 4 large files" to "Claude isn't sure, so a person decides". Claude now quotes one of those files, and asks about the license of an unpublished photo.
- **#567, #507 and #623 still need a rerun.**
- **It won't clear most holds.** Of 19 errors we looked at, 18 said that Claude wasn't sure. #732 also tells Claude that other checks cover generated files, but we haven't shown that this makes it less unsure.

## 3. Automating reviews

### The lanes

A lane is a group of pull requests that follow the same rule. `lanes.mjs` sorts them by the file names in GitHub's own list. The other checks will lower these counts.

| Lane | Exact rule | Of 398 merged | Author had 3 or more earlier merges | Who merges |
| --- | --- | --- | --- | --- |
| **Small** (today) | Today's rule, unchanged | 28 (7.0%) | not required | By itself |
| **New place** | Adds only known data files, in one new place's folder | 29 (7.3%) | 8 | By itself, later |
| **New place, own code** | The same, plus new files that only this place uses: `builder/cities/<country>-<place>.mjs` or `site/scripts/art/<place>*` | 48 (12.1%) | 33 | A person, after a short read of the code |
| **3D model** | One live place: model files, and the building, map and credit files beside them | 2 (0.5%) | 0 | A person decides on rights |
| **Existing place** | Known data files in one live place, beyond today's rule | 4 (1.0%) | 4 | By itself, last |
| **A person** | Everything else, including any change to `styles.ts` | 287 (72.1%) | 153 | A person |

These rules are stricter than the sorting in section 2, so they are the better guide to what could merge by itself. **If lessons stay in each place's own `LESSONS.md`, the new-place lane grows from 29 to 39.**

### What replaces each step

| Step today | Replaced by | What stays with a person |
| --- | --- | --- |
| Checks, tests, types, neighbors | GitHub's checks | Nothing |
| Look at the place in 3D | Six pictures, and a model that looks for a short list of faults | Audits, and anything the model finds |
| Fly the tour | A browser on GitHub, without a graphics card | Tours that fail |
| Speed | Sizes at or below 75% of the [limits](../BUILDING.md#speed) | Places above that |
| Names, credit, no country shown | Scripts and Claude | Cases where Claude isn't sure |
| Copyright and licenses | Nothing | **Every doubt** |
| Reading code | Nothing | **Always** |

**One small trial.** On Torbay (#679), the pictures and the tour worked without a graphics card. `gpt-6.2-sol` found a church part that we had lifted into the air 4 times out of 4, with no false alarm in 6 tries, at about $0.01 per pull request. `gemini-4-neon` found it 0 times out of 4. We improved the instructions after seeing the fault, so this isn't proof.

**Fix this first:** the picture script waits a fixed 4.5 seconds. Without a graphics card it showed the wrong view for three of five landmarks and still reported success. It must wait until the picture stops changing.

### Trust, audits and stopping

- **Trust:** the author has three earlier merges that weren't taken back. Newer authors get the same report, and a maintainer decides.
- **Audits:** a person looks at the first 10 merges in a lane, then at 1 in 5.
- **Circuit breaker:** a lane stops by itself when 2 of its last 10 merges are labeled `taken-back`.
- **Override:** the label `hold` or a maintainer's comment stops a merge, as today.
- **Unknown is never a pass.** Without a clear answer, a person looks.

### Keeping strangers' code away from our keys

A pull request can bring code from someone we don't know. So the work has two parts:

1. **One job runs the pull request** on a throwaway GitHub machine. It gets no secrets, no shared cache and none of our computers.
2. **A second job runs only `main`'s code.** It checks that the pictures belong to the newest commit, and never runs anything from the first job. GitHub explains [why this split matters](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target).

A pull request with code could fake its own pictures. So pictures count only when nothing but place data changed.

### Where it runs: GitHub only

Andy's Merge Marshal, on his Mac mini, tests several changes together and merges them. **Don't use it here as it is.** It separates jobs only by user account, so a stranger's code could reach his network or keys. Borrow these ideas instead:

- **From Merge Marshal:** merge in groups so that the site deploys once, check again just before merging, and show publicly why each pull request waits.
- **From holo,** Andy's project on governing a shared world: publish the exact instructions that the model gets, tie each verdict to one commit, and show the reason, model and cost of every decision. Claude's review already does the first two.

### How far this is from 95%

**With today's mix of pull requests, 95% isn't reachable.** Calculated from the 398 merges, by file names alone:

| If this were true | Share that could skip a person |
| --- | --- |
| Today's rule | 7% |
| Plus data-only lanes for authors with three merges | about 10% |
| Every lane, for every author, with nobody reading a place's own code | 28% |
| All code for one place became plain data, for new and existing places | 45% |
| Shared builder code also always came in a pull request of its own | 65%, not counting the extra pull requests |
| The rest: engine, site and documents | 35%, which a person should read |

To get closer, change what people send:

1. **Turn a place's own code into settings.** Then nobody has to read it.
2. **Keep "shared code first, then the city".** Then the city can be data only.
3. **Aim at the right number.** We suggest 95% of *data-only* places, and a useful answer within the hour for everyone else. The hour is an assumption to test.

## 4. Graphics speed

### What the new test measures

`frames.mjs` flies a fixed route over a place and measures how long the computer needs for each picture (a "frame"). It waits each time until the graphics chip has finished.

- **It measures** the work for each frame, and how many draws and triangles it takes.
- **It doesn't measure** frames per second as a visitor sees them, freezes, or loading during the flight. `npm run speed` still tests opening, freezes and memory.
- **Its phone mode isn't a phone.** It has a small screen and a slowed processor, but the computer's own graphics chip.

### How much the results jump around

We measured the same version seven times. The table shows the gap between the lowest and highest run, as a share of the middle one. The typical frame is the median. 95% of frames are faster than the slow frame.

| Machine | Places | Typical frame | Slow frame, from the air | Slow frame, walking |
| --- | --- | --- | --- | --- |
| butter, desktop | Fareham, Paris, London | 1 to 10% | 1 to 8% | 14 to 32% |
| butter, phone mode | Fareham, Paris, London | 3 to 19% | 4 to 32% | 13 to 20% |
| Mac mini, desktop | Fareham only | 1 to 2% | 2% | 2% |
| Mac mini, phone mode | Fareham only | 5 to 8% | 4 to 8% | 8% |

Draws and triangles were identical every time from the air, and nearly so while walking.

**Thresholds to start with:** look closer when the typical frame changes by 10%, or the slow frame or opening time by 20%. **Some results jumped further than that with no change at all,** such as London in phone mode and Fareham on foot. So compare two versions on one machine, taking turns, seven times. All seven must agree, and a second round must confirm it. Timing stays advice until it has been tested over several days.

### Three tiers

1. **Every pull request: counts only.** Free GitHub machines count draws and triangles without painting. On Fareham this took 8 seconds on butter and matched both graphics chips.
2. **Code that a person has read: timed frames** on fixed machines, plus `main` every night.
3. **Now and then: real phones,** for heat, battery and smoothness.

### Letting agents improve the speed

An AI agent can change one thing, measure, keep it if it helps, and repeat. It follows these rules:

- **Choose one number and one route before starting.** With many to pick from, one looks better by luck.
- **Looks must not change.** Pictures of the same views may differ in at most 0.05% of pixels, as in `BUILDING.md`.
- **Keep some routes hidden from the agent,** and test them every night.
- **Reject** missing files, lower resolution, less detail, or a browser that fell back to drawing without the graphics chip.
- **A person reads the code** before it runs on our machines, and before it is merged.

### Which machine

A modest graphics chip is a good thing, as Andy noted, because OpenCities should run well on ordinary visitors' computers. **Our recommendation: butter as the modest machine that must stay fast, and an M4 as the high tier.**

| Option | Cost | Verified | Not verified |
| --- | --- | --- | --- |
| **butter** (M2, 8 GB, Linux) | Owned. About $0.003 of power for a 35-minute comparison (calculated, assuming 25 W and $0.20 per kWh) | 64 visits without a crash | Results over several days. Its graphics driver is a development version, so it doesn't stand for most Linux computers |
| **Mac mini** (M4, 16 GB) | Owned | Lowest noise, on Fareham | Paris and London. Running with nobody logged in. It also does other work, so strangers' code must never run there |
| **Andy's laptop** (M4 Pro, 24 GB) | Owned | It uses the real graphics chip | Repeat runs. People also use it, so it is a poor fixed machine |
| **GitHub with a T4 graphics card** | [$0.052 a minute](https://docs.github.com/en/billing/reference/actions-runner-pricing), also for public projects | Price only | Speed and noise. It needs a Team or Enterprise plan |
| **RunsOn**, T4 on spare Amazon machines | [About $0.0047 a minute](https://runs-on.com/pricing/), plus Amazon's other costs | Price only | Everything else |
| **Macs from GitHub, [Blacksmith](https://www.blacksmith.sh/pricing), WarpBuild, Namespace** | $0.102, $0.08, $0.08, and from $0.04 a minute | Price only | Whether the browser gets the graphics chip |
| **Real phones** (AWS Device Farm) | $0.17 a minute, or $250 a month for a slot | Price only | Whether our test runs there |

**About the "Astra 6.3 3D stack":** we found no published guide with that name. The closest are OpenAI's [photorealistic browser game](https://developers.openai.com/blog/building-afterlight-with-astra), Jose Mijares's [builder notes](https://joseamijares.com/blog/gpt-6-3-astra-3d-scenes-builder-notes), and a [collection of prompts](https://github.com/smallchao/awesome-gpt-6.3-3d). Their useful advice: signal when the scene is ready, and let the agent look at pictures of its work.

## 5. Judging realism and delight

We compared 24 spots in Paris, Honolulu and Fareham with open photos, using two models.

**What works: comparing.** Shown a photo, the true view and a deliberately wrong one, the models chose the true view in 375 of 432 tries (87%). Those were large mistakes, such as another city, not small ones.

**What doesn't work yet: a score for each place.**

- **It barely notices big errors.** Doubling the height of plain buildings lowered realism by only 6 to 10 points.
- **It is uncertain.** With eight spots, a place's average can be off by 10 to 15 points.
- **The models disagree on delight,** by 20.4 points on average.

**Open photos are uneven.** This is how often a random spot had a usable one:

| | On a street | At a building |
| --- | --- | --- |
| Paris | 90% | 75% |
| Fareham | 40% | 23% |
| Honolulu | 30% | 7% |

Failed requests counted as no photo, so the true numbers may be higher. We haven't tried Mapillary.

### First product: "does anything look broken?"

This needs no photos. Both models were sure of a fault at six of the 24 spots. By eye, four look real, including a floating wing of the Louvre. One was our camera inside a building, and one was a false alarm.

**Make this the same check as the pictures in section 3,** and start with `gpt-6.2-sol`. The trials disagree about `gemini-4-neon`: it saw the floating wing in Paris every time, and missed the floating church part in Torbay every time. A blind test with 30 good and 30 broken places has to settle it.

### Before anyone sees a realism score

1. **Calibrate with people.** Three people compare about 100 pairs of pictures, and we count how often the models agree.
2. **Choose spots first, then look for photos.** Publish how many spots had one. Never count a missing photo as zero.
3. **Stop gaming.** Keep the spots secret, change some every week, and keep a hidden fixed set. The model that builds a place never judges it.
4. **Keep delight separate.** The model judges it without the photo, so a pretty but wrong city could score well.

### Street View: a question for William

Andy decided on December 28, 2026 to evaluate both open pictures and Street View, and to bring this question to William. So far we tested only open pictures.

| For using Street View | Against |
| --- | --- |
| It would probably fill many gaps, with known directions and dates | [Google's terms](https://cloud.google.com/maps-platform/terms) (3.2.3), as we read them, forbid storing its pictures and using them to test models. A [second policy](https://developers.google.com/maps/documentation/tile/policies) forbids analyzing them by machine |
| A score isn't a copy of a picture | An agent that keeps improving a place against that score could copy it indirectly |
| | Our own rule forbids even looking at Google's pictures to draw a shape. Openness is our first principle |

**Recommendation: open pictures only,** unless Google gives written permission. This isn't legal advice.

## 6. How much is filled, and the daily pulse

Andy decided on December 28, 2026 to report three numbers together, and never area alone:

| Number | Today | Read it with care |
| --- | --- | --- |
| **Buildings drawn** (the headline) | 5,018,807, plus 2,548,101 blocks that each join several small houses | Dense maps leave some out. London draws 41,665 of 238,100 |
| **Share with real data** | **Not measured yet.** People have contributed 4,196 building files and 1,791 models, about 0.12% if each is a different building (calculated) | It needs a definition. We suggest: its height or shape comes from a survey, the map or a source, not from an estimate |
| **Ground covered** | 32,948 km² (354.65 billion sq ft), each spot counted once | Set by each place's chosen size. It includes sea, and parks are 15% of it |

Buildings themselves cover 7.2% of that ground. On December 27, 73 new places added 7,501.2 km². `coverage.mjs` measures all places in 86 seconds, and can say what one pull request adds.

**The pulse** is a daily page plus a short message. The trial message gave places and area but not buildings, so it has to change to this:

```
OpenCities pulse, Dec 28. Map: 5,018,807 buildings in 230 places.
With real data: not measured yet. Ground: 32,948 km².
Last 24 h: 237 PRs opened, 261 merged, 1% by itself. 20 first-time contributors.
Median open to merge: auto 1.9 h, by a person 4.3 h.
Waiting for a person: 28, oldest open 31.6 h.
```

**Delivery, as decided on December 28, 2026:** WhatsApp's terms don't allow an unattended post into our existing group, and we found no official way to do it. So one person taps [a prefilled link](https://faq.whatsapp.com/5913398998672934), picks the group and sends. If the group moves to Slack or Discord, a webhook (a private address that accepts messages) is ready to post by itself.

The page goes on GitHub Pages of the main repository. Only an admin can switch that on, and Andy has write access. Until William does, the link leads nowhere.

## 7. Machines and cost

| Work | Where | Why |
| --- | --- | --- |
| Checks, pictures, tour, frame counts, pulse | GitHub's standard machines | Free for public projects, and thrown away after each job |
| Reading pictures and text with a model | GitHub, in a job that runs only `main`'s code | The keys stay away from pull requests |
| Timed frames, modest and high tier | butter and an M4 | Fixed machines. Only code that a person has read |
| Full local reviews | Maintainers' own computers | As today, with the caps below |

**Limit what runs at once.** On December 28, one full `npm run prepare-data` nearly filled a laptop, and a local review of 26 places started 54 checks at the same time. So: at most four checks at once, only the places that a job needs, and one heavy job (a browser or a build) per machine. The draft frame-count workflow still prepares every place, so change that first.

**Monthly costs, calculated** for 30 days, from measured trial costs and list prices:

| Item | Proof phase | 60 pull requests a day | 250 a day |
| --- | --- | --- | --- |
| Standard GitHub machines | $0 | $0 | $0 |
| Picture check, one model once, $0.01 each | under $20 | $18 | $75 |
| The same with 8 spots, two models, about $0.20 each | only for tests | $360 | $1,500 |
| Timed frames on our own machines | power only | power only | power only |
| *If rented instead:* GitHub T4, 10 minutes each | not used | $936 | $3,900 |
| *If rented instead:* RunsOn, 10 minutes each | not used | about $85 | about $353 |

- **Not included:** Claude's existing review, whose cost we didn't measure, and agents that improve the speed.
- **Our own machines have a limit.** A full comparison takes about 35 minutes on butter, so at most about 41 a day (calculated).
- **Weekly realism scores** for 280 places at 20 spots would cost about $300 with both models, or $72 with one. Calibrate the score first.

**The $500 to prove the flow,** on Andy's keys. The split is a proposal:

| Stream | Budget | Pays for |
| --- | --- | --- |
| Spent so far | about $13 | Judge trial $10.90, review pictures $1.94 |
| Picture check | $100 | The blind test, then advice on real pull requests |
| Judge | $75 | Calibration with people, and planted faults |
| Agents that improve the speed | $150 | A few supervised rounds. We have no measured cost for this |
| Reserve | $162 | Reruns and surprises |

Each stream stops at its budget.

**Later,** William forms an LLC or C-corp with its own bank account, API account and GitHub Actions billing. Then these move:

- **API keys** become repository secrets of the company, and Andy's keys are deleted.
- **The repository** moves to a GitHub organization, with clearer roles. GitHub's machines with graphics cards need its Team or Enterprise plan.
- **At least two people hold admin,** so that nothing waits for one person.

## 8. Rollout

| When | Step | Done when | Undo |
| --- | --- | --- | --- |
| **This week** | Rerun Claude on #567, #507 and #623 | None says that it couldn't read a large file | Revert #732 |
| | Cap local checks at four | A review of 26 places never starts more than four at once | Revert |
| | Make the picture script wait for a still picture | All five landmarks are right without a graphics card | Revert |
| | Switch on the pulse page | It appears three days in a row, and one person sends the message | Switch off Pages |
| **Next** | Picture and tour report, advice only | It misses nothing that a person finds on 20 real places, and passes the blind test of 30 good and 30 broken ones | Disable the workflow |
| | Frame counts on every pull request, advice only | It finishes on GitHub, and `main` gives the same counts each time | Disable the workflow |
| | Timed frames on butter and an M4, every night | A week of `main` against itself raises no false alarm | Stop the job |
| | Compare 100 pairs with three people | We know how often the models agree with people | Nothing to undo |
| **Later** | Data-only new places from trusted authors merge by themselves, 2 a day at first | 10 audited merges, none taken back | Turn the lane off, revert the merge |
| | Then existing places, and one-click merges for own code after a person has read it | The same | The same |
| | Agents improve the speed | One gain confirmed on both machines and the hidden routes, with the same looks | Revert that change |
| | Move to the company's accounts | Every job runs without Andy's keys | Keep Andy's keys until it does |

## 9. Decisions needed

**William**

1. **May data-only new places from authors with three earlier merges go live without a person?** Yes, after the advice-only step passes its test.
2. **May the realism judge use Street View?** No. Open pictures only.
3. **Will you switch on GitHub Pages, or make Andy an admin?** Make Andy an admin.
4. **Should Claude stop answering "unsure" about speed, pictures and business names?** For speed and pictures, yes, once the picture report exists. For names, only where a script checks them.
5. **Should new places keep their lessons out of shared documents?** Yes. It adds 10 of the 398 to the new-place lane.
6. **When will the company and its accounts exist?** Before the $500 runs out.

**William or Andy**

7. **Is "95% of data-only places, and a useful answer within the hour for the rest" the right goal?** Yes. 95% of everything would mean merging code that nobody has read.
8. **What does "real data" mean for a building?** The definition in section 6.
9. **Who pays for the picture check after the proof, and what is its monthly cap?** The company, with a cap of $100. That covers the one-model check at 250 a day.

**Andy**

10. **Which machine is the modest one that must stay fast?** butter, with an M4 as the high tier.
11. **Is the split of the $500 right?** Start with it, and look again when half is spent.

## 10. What isn't done or proven

- **Nothing new has run on GitHub.** All three workflows are drafts.
- **The picture check was tried on one place,** and never blind. We don't know how many faults it misses.
- **Timing noise was measured on one day.** The Mac mini saw only Fareham, and the M4 Pro has no repeat runs.
- **We haven't measured a real speed change** with the new test.
- **The history is about four days of merges,** so trends may not hold.

**Where the trials disagree:**

- **Open pull requests with a Claude error:** one count found 21 and another 19.
- **Pull requests waiting for a person:** the pulse says 28 and the lane count says 35 go to a person. The first leaves out those whose checks haven't passed.
- **What `prepare-data` writes:** `BUILDING.md` says about 1 GB, and we saw several GiB.

**The files.** They are trials and aren't on `main` yet. Run them from the top of the repository. All but `lanes.mjs`, `coverage.mjs` and `pulse.mjs` need prepared places and a browser.

| File | How to run it |
| --- | --- |
| [lanes.mjs](../site/scripts/lanes.mjs) | `node site/scripts/lanes.mjs LIST.json` counts the lanes in a list of pull requests |
| [lanes.test.mjs](../site/tests/lanes.test.mjs) | `node --test site/tests/lanes.test.mjs` |
| [frames.mjs](../site/scripts/frames.mjs) | `RUNS=7 B=../other-checkout node site/scripts/frames.mjs fr/paris` compares two versions |
| [judge.mjs](../site/scripts/judge.mjs) | `OUT=.cache/judged node site/scripts/judge.mjs coverage fr/paris`, then `choose`, `shoot`, `judge` and `report`. It costs money and stops at `CAP` dollars |
| [coverage.mjs](../site/scripts/coverage.mjs) | `node site/scripts/coverage.mjs --json out.json`, or `--since origin/main` for what a branch adds |
| [pulse.mjs](../site/scripts/pulse.mjs) | `node site/scripts/pulse.mjs --coverage out.json --out pulse` writes the page and the message, and sends nothing |
| [place-lane.yml.txt](proposals/place-lane.yml.txt) | Draft workflow for pictures and the tour. It needs a small script that isn't written yet |
| [claude-review-pictures.md](proposals/claude-review-pictures.md) | Draft instructions for the model that looks at the pictures |
| [frames.yml.txt](proposals/frames.yml.txt) | Draft workflow for frame counts |
| [pulse.yml.txt](proposals/pulse.yml.txt) | Draft workflow for the daily pulse |
