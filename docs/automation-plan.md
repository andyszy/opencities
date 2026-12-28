# Automation plan: faster reviews, measured speed, and a daily pulse

**Status:** first proposal, December 28, 2026, for William, Andy, Ben, Boxuan and Ruben. Apart from the fix in #732, nothing here is switched on. Section 9 lists who decides what.

Numbers are **measured** unless the text says **calculated** (worked out from measured numbers or listed prices) or **assumed** (a guess to be checked).

## 1. The short version

**Automate as much as we can, and make it safe by isolation, not by reading.** Test code from a pull request only on a throwaway machine or in a browser's sandbox (the wall around every web page). Then nobody has to read it first.

**Start with reviews.** Let a machine take pictures and fly the tour for every new place, as advice only. If that proves reliable, let data-only places from trusted contributors merge by themselves, and then places with their own code. That reaches at most about 22%, or 18% if only trusted contributors count, and not 95%. For most of the rest, a machine must first show that other cities didn't change.

| What was asked for | What we found | What to do first |
| --- | --- | --- |
| Automate reviews | By file names alone, 28% of past merges fit a rule that a machine could check. About 10% could merge with no person while a person still reads code, and about 22% if nobody has to read a place's own code | Picture and tour report on GitHub, advice only |
| Test graphics speed automatically | It works, but the noise hides small gains: don't trust changes of 1 to 3% | Count draws and triangles on every pull request. Time only those that can change the viewer's speed, about eight together, with nobody reading them first for safety. Not built yet |
| Judge realism and delight | A model compares two pictures well. Its 0-100 score is not reliable yet | A "does anything look broken?" check. No public score |
| Measure how much is filled | 230 places, 5,018,807 buildings, 32,948 km² | A daily page that leads with buildings |
| Compare machines and costs | Free GitHub machines and two computers that Andy owns are enough for the proof. With trains (section 4), one butter is enough for the timing even at 250 pull requests a day | Rent no graphics machines yet |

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

**Already automatic:** the checks, tests and build, the size report, Claude's reading of every new version, and merging for small changes. [The rule for small changes](reviewing.md#small-changes-merge-by-themselves) began late on December 27, and did three of the 54 merges since (#659, #663, #677).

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
| **New place, own code** | The same, plus new files that only this place uses: `builder/cities/<country>-<place>.mjs` or `site/scripts/art/<place>*` | 48 (12.1%) | 33 | A person today. By itself once the code is fenced in, see below |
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
| Speed | Sizes at or below 75% of the [limits](../BUILDING.md#speed), then counts for each place, and timed trains for the viewer (section 4) | Places above that, and slowdowns that a train confirms |
| Names, credit, no country shown | Scripts and Claude | Cases where Claude isn't sure |
| Copyright and licenses | Nothing | **Every doubt** |
| Reading a place's own code, for safety | A fixed list of what it may import and call, and Claude | Code that breaks the list, or where Claude isn't sure |
| Reading shared code, for mistakes | Before and after pictures, counts and speed in other cities | Changes that are meant to be seen, and code that runs in the site's build |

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

1. **One job runs the pull request** on a throwaway GitHub machine, with no secrets and no shared cache.
2. **A second job runs only `main`'s code.** It checks that the results belong to the newest commit, and treats them as data. GitHub explains [why this split matters](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target).

**When a pull request changes only a place,** draw its map files with `main`'s viewer. Its own code then can't fake the pictures. When it changes the viewer, it could, so those pictures are evidence and not proof.

### Letting a place's own code in without a reader

`docs/reviewing.md` says to read every line before running or merging it. For a place's own code, the reason is safety. Three things could replace the reader. **None is built:**

1. **Before a merge, it runs only on throwaway machines,** never on a maintainer's computer.
2. **A script checks a fixed list** of what the file may import and call: no network except through our own approved helpers, no files outside its place, no other programs, and no code made while it runs. This looks workable: we searched the city files on `main`, and none starts a program, writes a file or calls the network directly.
3. **Claude reads it with the same narrow rules.** It already reads every pull request as text. That helps, but a model can be fooled, so it isn't a wall.

**The real blocker is what happens after the merge.** Whatever is on `main` can run in the site's build, and that build can read the site's secrets. So either the list must be strict enough to trust, or the build must stop showing its secrets to code from places. We recommend both.

- **City files don't seem to run in that build today.** We followed the imports and found no path to them. That isn't a test, and one new import would change it.
- **They do run on maintainers' computers.** `npm test` loads every city file, and so does building any place. That is the nearer risk, and only the fixed list covers it.
- **Drawing scripts are harder.** 31 of the 48 pull requests in this lane have files in `site/scripts/art/`. Many of those scripts write files, so they wouldn't pass the list. People run them by hand, and would have to do so on a throwaway machine.

### What replaces the reader for shared code

Here the main question is "does this break another city?" A machine can answer much of it: build several other cities before and after, then compare pictures, draws, triangles and speed. No check does this today.

- **If something was meant to change,** a person sees the pictures side by side and decides whether it is better.
- **It proves only the cities and views that we test,** so change some of them every week.
- **It says nothing about secrets.** Shared code does run in the site's build, so it needs a reader until that build has no secrets.

### Merging in trains

A train is a group of pull requests that are tested and merged together. Maintainers already push several merges at once, so that the site deploys once. The merge job on `main` can do the same. **This isn't built:**

1. **Take the cleared ones.** A lane or a person has said yes to each, and its own checks have passed.
2. **Put them on the newest `main`,** one ordinary merge for each, so everyone keeps their credit and one can be taken back alone. Whatever doesn't merge cleanly waits for the next train.
3. **Check the result once, just before pushing:** `npm run check`, `npm run neighbors`, the tests and the build, on a throwaway machine without secrets. Two changes can each pass alone and fail together.
4. **Push all of them at once,** so the site deploys once. If `main` moved, start again from step 2. If a check fails, split the train to find the cause, and let the rest go.

**There are two kinds of train, with the same rules.** Places and other changes leave as soon as they pass. Changes to the viewer also wait for the timing in section 4, and the same train then carries them to `main`. Places can go in while a viewer train is being timed, because they don't change its result. The train then repeats step 3, but not the timing.

**The first merges in a new lane still go one at a time,** so that each audit is clear. GitHub's own [merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) also tests changes together. We haven't checked whether we can use it here.

### Where it runs: GitHub only

Andy's Merge Marshal, on his Mac mini, tests several changes together and merges them. **Don't use it here as it is.** It separates jobs only by user account, so a stranger's code could reach his network or keys. Borrow these ideas instead:

- **From Merge Marshal:** merge in trains, as above, and show publicly why each pull request waits.
- **From holo,** Andy's project on governing a shared world: publish the exact instructions that the model gets, tie each verdict to one commit, and show the reason, model and cost of every decision. Claude's review already does the first two.

### How far this is from 95%

**We can't show a way to 95% with today's mix of pull requests.** Calculated from the 398 merges, by file names alone. Failed checks and an unsure Claude will lower every row.

| Step | Total that could skip a person | What it needs |
| --- | --- | --- |
| Today's rule | 28 (7.0%) | Nothing |
| Plus data-only lanes, for authors with three merges | 40 (10.1%) | Picture and tour report |
| Plus new places whose only code is a city file, for every author | 57 (14.3%) | The fixed list, and an answer about secrets |
| Plus new places with drawing scripts, for every author | **88 (22.1%)** | A safe way to run those scripts |
| Plus data-only lanes and 3D models, for every author | 111 (27.9%) | Trust in new authors, and a machine that settles rights. We propose neither |
| **What remains: shared code, several places at once, and the rest** | **287 (72.1%)** | Before and after proof in other cities. **We don't know how many it would clear** |

If a place's own code also needs an author with three earlier merges, 22% becomes 73 (18.3%).

**Changing what people send helps too.** If all code for one place became plain settings, 45% could skip a person. If shared builder code also always came in a pull request of its own, as "shared code first, then the city" asks, that becomes 65%, not counting the extra pull requests. The other 35% is the engine, the site and documents.

**So aim at this first:** 95% of *data-only* places, and a useful answer within the hour for everyone else. For viewer changes, that answer is the counts and pictures, because the timing waits for its train. The hour is an assumption to test. Raise the goal when the before and after proof has a record.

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

**Thresholds to start with:** look closer when the typical frame changes by 10%, or the slow frame or opening time by 20%. **Some results jumped further than that with no change at all,** such as London in phone mode and Fareham on foot. So compare two versions on one machine, taking turns, seven times. All seven must agree, and a second round must confirm it. Because of this noise, timing stays advice until it has been tested over several days.

### Three tiers

1. **Every pull request: counts.** Free GitHub machines count draws and triangles without painting, in the place that it changes. On Fareham this took 8 seconds on butter and matched both graphics chips. A new place has no "before", so its first counts are only a record.
2. **Changes to the viewer: timed frames, in trains.** About eight pull requests share one full comparison on butter. Every night, the full comparison of `main` with the day before runs on butter and an M4, with hidden routes.
3. **Now and then: real phones,** for heat, battery and smoothness.

### Which pull requests need timing

The test places stay the same: Fareham, Paris and London, from a fixed copy. So a new place, a building or a change to the builder can't change their speed. Only these paths can:

- **The viewer:** `packages/opencities/src/engine/`. `prepare.mjs` bundles `engine/index.ts` and what it imports into `opencities.js` and `viewer/`. Today that is 130 of our files, all in this folder, plus three.js. It also copies the fonts from `engine/explore/signs/fonts/`.
- **The versions of three.js and the bundler:** `package.json`, `package-lock.json`, `packages/opencities/package.json` and `site/package.json`.
- **How files are prepared:** `site/scripts/prepare.mjs` and `packages/opencities/src/weight.mjs`.
- **The leaf pictures that the viewer loads:** `site/public/drive/`.

**Between 24% and 40% of past merges changed one of these,** counted from the full file lists:

| Of 398 merged | Count | Share |
| --- | --- | --- |
| Changed one of these paths, not counting `engine/styles.ts` | 96 | 24.1% |
| Changed only `engine/styles.ts` among them | 62 | 15.6% |
| **Both** | **158** | **39.7%** |

`styles.ts` holds every place's own style, so most of those 62 probably changed nothing in the test places. A small script could compare the styles of the three test places before and after, and skip the timing when they are equal. Until it exists, plan for 40%. `lanes.mjs` can apply this list of paths, but doesn't yet.

### Timing code that nobody has read

**This is a design. It isn't built or tested.** It has three steps:

1. **Build on a free GitHub machine.** A job without secrets builds the viewer, prepares only the few test places, and uploads the finished files. Only this step runs the pull request's code outside a browser.
2. **Time on butter.** For a train, the first step builds `main` and the whole train. Butter serves both sets of files as they are and opens them in Chrome, so the code runs only in the browser's sandbox, as on any website. This job has no secrets, and never runs `npm install`, a build or a script from the pull request.
3. **Report from `main`.** A trusted job reads the numbers as data and posts them.

`frames.mjs` already serves finished files. Handing them over and connecting butter are missing.

| What could go wrong | What we do about it |
| --- | --- |
| **The sandbox is off.** The browser tool that we use, Playwright, switches it off unless told otherwise, and `frames.mjs` doesn't tell it | Switch it on, and show that it works on butter, **before any stranger's code runs there** |
| Code breaks out of the sandbox | A fixed, updated Chrome. A user of its own with an empty home. Rules on Tailscale (Andy's private network) and a firewall, so that it reaches nothing else, at home or outside. A machine that does nothing else, so butter and not the Mac mini, which runs a live merge queue |
| **A stranger asks for butter directly.** On a public repository, a pull request can change its workflow to use our machine. GitHub [advises against this](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/manage-access) | Don't connect butter as an ordinary runner. A small script from `main` on butter asks GitHub for finished files. A real runner can wait for a GitHub organization, which can limit it to one workflow |
| The files are harmful | Limits on size and kind, no links to other files, and a check that they come from the right workflow and commit |
| The page draws less to look faster | Exact counts, pictures that differ in at most 0.05% of pixels, and hidden routes |
| The page fakes its own numbers. `frames.mjs` counts inside the page that it tests | Take the pictures and the time from outside the page, not built yet. Until then, a good number **never approves a merge by itself**. It only means that timing doesn't stop the train |

### Timing in trains

1. **Gather.** Cleared changes to the viewer wait in a queue. A train leaves when eight are waiting, or when the oldest has waited four hours (both assumed). Clearing says that we want the change. It isn't needed to time it safely.
2. **Compare once.** Butter compares `main` with `main` plus the whole train.
3. **If it isn't slower, timing doesn't stop them,** and they merge together, as in section 3.
4. **If it is slower, confirm it and search.** Test half of the train, then half of the slower half. With eight, that takes three more comparisons. With one to confirm the slowdown and one to check the rest without the culprit, it is five more.

**Butter runs one comparison at a time,** and each takes about 35 minutes (calculated from measured runs). In this table, the lower number leaves out the 62 that changed only `styles.ts`, and the higher one includes them:

| Calculated, for each day | 60 pull requests | 250 pull requests |
| --- | --- | --- |
| Pull requests that need timing (24.1% to 39.7%) | 14 to 24 | 60 to 99 |
| Trains of eight, rounded up | 2 to 3 | 8 to 13 |
| Butter's time if no train is slower | 1.2 to 1.8 hours | 4.7 to 7.6 hours |
| Butter's time if one train in four needs a search | 2.6 to 3.9 hours | 10.5 to 17.1 hours |
| For comparison: each one timed alone | 8.4 to 14 hours | 35 to 58 hours |

- **The arithmetic,** for the highest number: 250 x 39.7% = 99, and 99 / 8 = 13 trains. 13 x 35 minutes = 7.6 hours. If one in four needs five more, each train takes 2.25 comparisons on average, so 17.1 hours.
- **It assumes that slowdowns are rare.** We don't know how rare, or how often noise will look like one. If every train needed a search, trains of eight would take six comparisons instead of eight, and save little.
- **On a quiet day, trains leave before they are full.** With the four-hour limit that is at most six by the clock, or 3.5 hours, and 7.9 if one in four needs a search.
- **So one butter is enough,** also at 250 a day. The nightly comparison adds about 35 minutes. Add a second modest machine only if trains wait more than four hours for butter.

**A short timing for one pull request stays possible.** It takes about 5 minutes (one place, one set of routes, one screen size), needs no reader, and gives an author an early hint. It never decides. At 250 a day it would add 5 to 8 hours, so skip it when a train is waiting.

**What trains cost us:**

- **A speed-up can hide a slowdown** in the same train. The test protects the speed of `main` as a whole, and only a search says who caused a change. The counts for each pull request still show most added drawing.
- **Several small slowdowns can add up** to one large one. That is good to catch, but the search may then find no single cause, and a person decides.
- **The answer comes later:** up to four hours of waiting, 35 minutes for the comparison, and about three more hours if there is a search.
- **Conflicts:** whatever doesn't merge cleanly with the others waits for the next train.
- **Three places aren't all places.** A change that slows only parks, say, shows up in counts or hidden routes, or not at all.

### Letting agents improve the speed

An AI agent can change one thing, measure, keep it if it helps, and repeat. It follows these rules:

- **Choose one number and one route before starting.** With many to pick from, one looks better by luck.
- **Looks must not change.** Pictures of the same views may differ in at most 0.05% of pixels, as in `BUILDING.md`.
- **Keep some routes hidden from the agent,** and test them every night.
- **A machine rejects** missing files, lower resolution, less detail, or a browser that fell back to drawing without the graphics chip.
- **It runs like any pull request,** fenced in and with nobody reading first. While it searches, it uses the short timing. To merge, it takes a train like everyone else.

### Which machine

A modest graphics chip is a good thing, as Andy noted, because OpenCities should run well on ordinary visitors' computers. **Our recommendation: butter as the modest machine that must stay fast, and an M4 as the high tier.**

| Option | Cost | Verified | Not verified |
| --- | --- | --- | --- |
| **butter** (M2, 8 GB, Linux) | Owned. About $0.003 of power for one train of 35 minutes (calculated, assuming 25 W and $0.20 per kWh) | 64 visits without a crash | Results over several days. Chrome's sandbox there. Its graphics driver is a development version, so it doesn't stand for most Linux computers |
| **Mac mini** (M4, 16 GB) | Owned | Lowest noise, on Fareham | Paris and London. Running with nobody logged in. It also runs a live merge queue, so no code from forks, unless a fenced-off user is set up for it |
| **Andy's laptop** (M4 Pro, 24 GB) | Owned | It uses the real graphics chip | Repeat runs. People also use it, so it is a poor fixed machine |
| **GitHub with a T4 graphics card** | [$0.052 a minute](https://docs.github.com/en/billing/reference/actions-runner-pricing), also for public projects | Price only | Speed and noise. It needs a Team or Enterprise plan |
| **RunsOn**, T4 on spare Amazon machines | [About $0.0047 a minute](https://runs-on.com/pricing/), plus Amazon's other costs | Price only | Everything else |
| **Macs from GitHub, [Blacksmith](https://www.blacksmith.sh/pricing), WarpBuild, Namespace** | $0.102, $0.08, $0.08, and from $0.04 a minute | Price only | Whether the browser gets the graphics chip |
| **Real phones** (AWS Device Farm) | $0.17 a minute, or $250 a month for a slot | Price only | Whether our test runs there |

**About the "Astra 6.3 3D stack":** we found no published guide with that name. The closest are OpenAI's [photorealistic browser game](https://developers.openai.com/blog/building-afterlight-with-astra), Jose Mijares's [builder notes](https://joseamijares.com/blog/gpt-6-3-astra-3d-scenes-builder-notes), and a [collection of prompts](https://github.com/smallchao/awesome-gpt-6.3-3d). Their useful advice: let the agent look at pictures of its work.

## 5. Judging realism and delight

We compared 24 spots in Paris, Honolulu and Fareham with open photos, using two models.

**What works: comparing.** Shown a photo, the true view and a deliberately wrong one, the models chose the true view in 375 of 432 tries (87%). Those were large mistakes, such as another city.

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
| Checks, pictures, tour, frame counts, pulse, and building files for the timing | GitHub's standard machines | Free for public projects, and thrown away after each job |
| Reading pictures and text with a model | GitHub, in a job that runs only `main`'s code | The keys stay away from pull requests |
| Timed trains of viewer changes | butter | A modest, fixed machine that does nothing else. It only opens finished files in a browser |
| Putting trains together, and merging them | GitHub, in a job that runs only `main`'s code | It has the right to push. The checks of the train run in another job, without secrets |
| Full comparison every night | butter and an M4 | Both tiers. The M4 gets no code from forks |
| Full local reviews | Maintainers' own computers | As today, with the caps below |

**Limit what runs at once.** On December 28, one full `npm run prepare-data` nearly filled a laptop, and a local review of 26 places started 54 checks at the same time. So: at most four checks at once, only the places that a job needs, and one heavy job (a browser or a build) per machine. The draft frame-count workflow still prepares every place, so change that first.

**Monthly costs, calculated** for 30 days, from measured trial costs and list prices:

| Item | Proof phase | 60 pull requests a day | 250 a day |
| --- | --- | --- | --- |
| Standard GitHub machines | $0 | $0 | $0 |
| Picture check, one model once, $0.01 each | under $20 | $18 | $75 |
| The same with 8 spots, two models, about $0.20 each | only for tests | $360 | $1,500 |
| Timed frames on our own machines | power only | power only | power only |
| *If rented instead:* GitHub T4, $1.82 for each train | not used | $328 (6 trains a day) | $710 (13 a day) |
| The same, if one train in four needs a search | not used | $737 | $1,597 |
| *If rented instead:* RunsOn, about $0.16 for each train | not used | about $30 | about $64 |

- **Not included:** Claude's existing review, whose cost we didn't measure, and agents that improve the speed.
- **Our own machines have a limit.** One butter can do at most about 41 full comparisons a day with no pause (calculated). The busiest case above needs about 30, and one more every night.
- **The rented prices assume** that a T4 is as fast as butter. Nobody has tested that.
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
| | Sort pull requests by the paths in section 4 | It gives 96 and 158 for the 398 past merges | Disable the script |
| | Fence in butter, and switch on Chrome's sandbox | A test page can't reach the network, other files or another user | Disconnect butter |
| | The fixed list for city files, advice only | It passes the good files on `main`, and stops ten planted bad ones | Disable the check |
| | Timed frames of `main` on butter and an M4, every night | A week of `main` against itself raises no false alarm | Stop the job |
| | Timed trains of viewer changes, advice only | It finds a slowdown that we plant in a train of eight. For a week, no files come from the wrong commit, and one butter keeps up | Stop the script on butter |
| | Compare 100 pairs with three people | We know how often the models agree with people | Nothing to undo |
| **Later** | Data-only new places from trusted authors merge by themselves, 2 a day at first | 10 audited merges, none taken back | Turn the lane off, revert the merge |
| | Merge cleared pull requests in trains | Ten trains merge with one deploy each, a planted conflict waits, and a planted failure is found | Merge one at a time again |
| | Then existing places | The same audits | The same as for new places |
| | Then new places with a city file, without a reader | The fixed list is required, the build hides its secrets from code of places, and the same audits | The same |
| | A slower train stops itself | Two weeks of advice with no false stop | Back to advice only |
| | Before and after proof for shared code, advice only | It finds every planted change in other cities, and stays quiet when nothing changed | Disable the workflow |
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
7. **Should the site's build stop showing its secrets to code from places?** Yes. Build the site in a step without secrets, and use the keys in a separate one. This is the real blocker for merging code without a reader.

**William or Andy**

8. **May a new place's own code merge without a person, under the fixed list?** Yes for city files, once the list is a required check and question 7 is settled. Not yet for drawing scripts. `docs/reviewing.md` has to change with it.
9. **Is "95% of data-only places, and a useful answer within the hour for the rest" the right first goal?** Yes. We have no evidence yet for 95% of everything.
10. **What does "real data" mean for a building?** The definition in section 6.
11. **Who pays for the picture check after the proof, and what is its monthly cap?** The company, with a cap of $100. That covers the one-model check at 250 a day.

**Andy**

12. **Which machine is the modest one that must stay fast?** butter, with an M4 as the high tier.
13. **Who connects butter and fences it in on Tailscale?** Andy. Let it fetch finished files, and don't register it as a runner on the public repository.
14. **How large is a train, and when does it leave?** Eight, or after four hours. Look again after two weeks of real trains.
15. **Should every viewer change also get a short timing?** Only when butter is free, and only as a hint.
16. **Is the split of the $500 right?** Start with it, and look again when half is spent.

## 10. What isn't done or proven

- **Nothing new has run on GitHub.** All three workflows are drafts.
- **Timing unread code isn't built.** The handover, the script on butter, its fence, Chrome's sandbox and measuring from outside the page are missing.
- **Trains aren't built,** for timing or for merging. We don't know how often a train will be slower, or how often noise will stop a good one.
- **Sorting by path isn't built,** nor is the script that would skip most changes to `styles.ts`.
- **Merging code without a reader isn't built.** The fixed list, Claude's narrow rules, a build without secrets, and the comparison of other cities are missing.
- **We don't know how much shared code that comparison would clear.** So nothing here supports a number above the ones in section 3.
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
| [frames.yml.txt](proposals/frames.yml.txt) | Draft workflow for frame counts. Its notes are out of date: they allow only code that a person has read |
| [pulse.yml.txt](proposals/pulse.yml.txt) | Draft workflow for the daily pulse |
