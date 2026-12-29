# A picture judge, second trial: the same view before and after

**In short:** the first trial ([picture-judge.md](picture-judge.md), pull request #1112) found that most faults were not in the picture, and suggested two fixes: aim the camera at the spot the pull request changed, and show the judge the same view before and after. This trial did both, for the same 122 targets. It changed less than hoped:

- **The pictures still mostly don't show the fault:** 6 of 40 faulty targets plainly, and 1 more only side by side.
- **The judges flagged about as many faulty targets as before:** 8 of 40 when both models must agree, against 11 of the same 40 in trial 1.
- **Fewer doubts on fine places:** 3 of 40, against 4 in trial 1.
- **Asking only for faults that are new**, not in the before picture, cuts the doubts on fixed places from 21% to 3%. It also cuts the faulty targets caught to 10%.

Under the strict rule with only new faults, it caught 3 faulty targets. Two are real faults of the map: the false hill in Tel Aviv and a new sign in Las Vegas. The third is a camera inside a neighbouring building in Fort Lauderdale, a fault of the picture.

So a before and after picture makes a judge quieter about what didn't change. It does not make it see more.

This is a trial. Nothing here changes the site, the checks or the review.

## What was tried

1. **Targets.** These are the 122 targets of the first trial (42 faulty, 35 after a fix, 45 fine), now in `picture-judge-2/targets.json`. Each target now also has a before commit and a spot:
   - **The before commit** is the commit before the target's own change, taken from the pull request's history.
   - **The spot** is a [lat, lon] to look at. It comes from three places:
     - a review comment that names one (25 targets);
     - the pull request's own changed files, such as a building's outline or a model's `at` (48);
     - otherwise, the map's own spot for the building (49).
2. **Pictures.** A job in a separate test repository took each target's pictures at its after commit first, then again at its before commit from exactly the same camera. The job is `picture-judge-2/shoot.mjs.txt`. It used Linux with software graphics, at 1024×640. Unlike the first trial, it didn't search for a framing. The camera is centred on the spot, close enough to show the whole building, and looks down from the same angle each time. The two pictures were put side by side, labelled BEFORE and AFTER (`compose.py`), into 209 composites covering 114 targets.
   - 11 faulty targets added their place, so they have no before. Their left half says "not on the map before this change".
   - 8 targets have no composite:
     - Munnar's job ran out of time, which lost two fine targets (fine-0 and fine-34);
     - fine-7 (Paris) got no before picture;
     - five (faulty-15, faulty-38, fine-30, fine-49 and after-10) got no usable picture at either commit, and the cause was not traced.

     Three more (faulty-10, after-15 and after-22) lost the before picture of one facing.
3. **Blind judging.** The composites got random names and were cut into 11 batches. Each judge saw only its batch and `picture-judge-2/rubric.md`. That is the first trial's rubric, with the same ten faults, plus two changes:
   - judge the AFTER half, using BEFORE only to see what changed;
   - mark each fault `new` if BEFORE doesn't show it.

   Two models judged, `gpt-6-sol` and `claude-sonnet-5.6`, each three times. Every reading was a new session. All answers are in `picture-judge-2/pictures.json`, and `picture-judge-2/score.py` prints every table below. `trial1-results.json` is the first trial's answers by target, for the comparison.
4. **Looking.** Before trusting any score, I looked at the composites of every faulty target that has an after picture: 71 composites of 40 targets. `picture-judge-2/visibility.json` records what I saw.

## The fault is still mostly not in the picture

Of 40 faulty targets, the fault is plainly in the after picture in 6:
- the false hill under the Tel Aviv towers;
- the Turku ship drawn as a grey block in the river;
- the Fremont Street canopy in Las Vegas;
- the white tower rising through the Islamabad glass towers (below);
- the flat slab over houses in Islamabad;
- one camera inside a building in Fort Lauderdale.

In one more, a new pink sign beside a Las Vegas hotel, the fault shows only side by side. The first trial found 7 of the 26 it looked at.

On the 26 targets that both trials looked at, the new framing gained two and lost two:
- **Gained:** the Las Vegas sign, now side by side, and the Fort Lauderdale camera. That camera is inside a neighbouring building both in the faulty picture and after the fix, a fault of the picture rather than the one the pull request fixed (a link view inside the tower).
- **Lost:** the Rome slab and the stubby Rheinturm. The fixed, close camera framed the church front without the slab, and the tower without its top.

The reasons for the other 33 are the same as in the first trial:
- **Too small at this distance:** drawn people, signs and footpaths.
- **It needs knowing what should be there:** a wrong opening view, which this trial didn't shoot differently.
- **Only on foot or at night:** shop windows and lights.
- **No visible difference:** before and after look the same, because the fault was in something the camera doesn't show.

A spot from the pull request did put the right building in the middle. But a building-sized frame is still far too wide for a fault a few metres across.

| A pair that makes the fault plain (Islamabad): claude-sonnet-5.6 flagged it 3 of 3 times, gpt-6-sol never | A fault of the picture (Nonthaburi, a fine target): the after half draws its buildings see-through, and both models flagged it |
|---|---|
| ![](picture-judge-2/pair.jpg) | ![](picture-judge-2/artefact.jpg) |

## What the models said

The rules are as in the first trial:
- **Loose:** a target is flagged when at least two of its three readings name some fault on any of its pictures. "Both" needs both models to flag it.
- **Strict:** both models, each by a majority of its readings, give the same name on the same picture.
- **"Fine" and "after":** targets where no fault had been reported, so a flag there is a doubt nobody had, not always a mistake.

| Any fault named | gpt-6-sol | claude-sonnet-5.6 | both, loose | both, strict |
|---|---|---|---|---|
| faulty | 10/40 (25%) | 15/40 (38%) | 8/40 (20%) | 6/40 (15%) |
| fine | 4/40 (10%) | 4/40 (10%) | 3/40 (8%) | 3/40 (8%) |
| after the fix | 10/34 (29%) | 12/34 (35%) | 7/34 (21%) | 6/34 (18%) |

| Only faults marked new | gpt-6-sol | claude-sonnet-5.6 | both, loose | both, strict |
|---|---|---|---|---|
| faulty | 7/40 (18%) | 9/40 (22%) | 4/40 (10%) | 3/40 (8%) |
| fine | 3/40 (8%) | 1/40 (2%) | 1/40 (2%) | 1/40 (2%) |
| after the fix | 3/34 (9%) | 7/34 (21%) | 1/34 (3%) | 1/34 (3%) |

**Against the first trial, on the same targets** (loose; trial 1 / trial 2):

| | gpt-6-sol | claude-sonnet-5.6 | both |
|---|---|---|---|
| faulty (40) | 12 / 10 | 15 / 15 | 11 / 8 |
| fine (40) | 8 / 4 | 7 / 4 | 4 / 3 |
| after the fix (33) | 8 / 10 | 9 / 12 | 7 / 7 |

The closer, fixed camera halved each model's doubts on fine places (8 to 4 and 7 to 4); with both models it went from 4 to 3. It did not help on faulty ones, and it raised the doubts on fixed ones. Most of the doubts on fixed places repeat the same doubt on the faulty picture, and the `new` mark removes nearly all of them.

**What the strict flags were.**
- **Faulty (any fault, 6):**
  - real faults of the map: the Tel Aviv false hill, the new Las Vegas sign, and another Las Vegas sign that is flagged just as much after its fix;
  - faults of the picture, flagged in the faulty picture and again after the fix: the camera inside a building in Fort Lauderdale, a near roof filling the frame in Paris, and the camera inside a glass tower in Osaka.
  - With only new faults, the strict rule keeps 3: Tel Aviv, the new Las Vegas sign, and Fort Lauderdale, whose before half is empty because the place was new.
- **Fine (3):**
  - In Thalassery and Nonthaburi, the after half draws the buildings around the subject see-through, while the before half, from the same camera, draws them solid. Both models called it a broken shape. I didn't establish whether the map or the picture job causes it. Either way, it is a real thing to look at, not the judge's mistake.
  - In Calgary, the subject is hidden behind towers.
- **After the fix (6):**
  - the two Las Vegas signs and the cameras inside buildings in Fort Lauderdale and Osaka, all flagged on the faulty picture too;
  - in Rome, a near roof fills the frame;
  - in Stockholm (Slussen), the after half has lost the deck and tunnel mouth that the before half shows, and the tracks end in open ground. Both models marked it new, and it is the one fixed place that the strict rule kept with only new faults. Whether the fix really removed the deck, or the picture failed to draw it, was not checked.

So of the 12 strict flags on faulty and fixed targets, 6 are faults of the picture, 1 is the Tel Aviv hill, 4 are the two Las Vegas signs flagged both before and after their fix, and 1 (Stockholm) is unchecked. On fine targets, 1 of the 3 (Calgary) is a fault of the picture and the other 2 are untraced.

**Pairs.** 32 targets have both a faulty and an after composite. A model tells a pair apart when it flags the faulty target and not its after target. Counted loosely:
- gpt-6-sol told 4 pairs apart, and claude-sonnet-5.6 told 6;
- both models, each on its own, told 2 of the same pairs apart: Tel Aviv and Paris (a picture fault).

With only new faults:
- each model told 6 pairs apart;
- both, each on its own, told 2 of the same pairs apart: Tel Aviv and Fort Lauderdale (a picture fault).
- The strict rule (`score.py`'s "both, strict" pair line) told 3 apart: those two and the new Las Vegas sign, which claude-sonnet-5.6 also doubted after its fix, though not under the strict rule.

In the first trial, both models each on their own told 4 of the same pairs apart, counted loosely.

**The visible faults.** Of the 6 plain faults, both models flagged 2 loosely and 2 strictly: Tel Aviv and Fort Lauderdale. claude-sonnet-5.6 alone flagged two more, the Islamabad tower and slab, which it called something passing through a building. Both models missed:
- the Turku ship, which gpt-6-sol flagged once in three;
- the Fremont Street canopy.

They also caught the one fault that shows only side by side, the new Las Vegas sign.

**By fault.** Readings that named any fault, and how many named the target's own fault, of three per target:

| fault | targets | gpt-6-sol | claude-sonnet-5.6 |
|---|---|---|---|
| false-hill | 1 | 3 / 3 of 3 | 3 / 3 of 3 |
| duplicate | 3 | 1 / 0 of 9 | 5 / 3 of 9 |
| other: a block standing in for a model | 8 | 6 / 0 of 24 | 8 / 0 of 24 |
| floating | 3 | 3 / 0 of 9 | 3 / 0 of 9 |
| sunk | 5 | 4 / 0 of 15 | 9 / 0 of 15 |
| blocks-road-water | 3 | 4 / 0 of 9 | 2 / 0 of 9 |
| through | 3 | 3 / 0 of 9 | 4 / 0 of 9 |
| out-of-frame | 6 | 3 / 3 of 18 | 3 / 3 of 18 |
| wrong-colour | 2 | 1 / 0 of 6 | 0 / 0 of 6 |
| people-logo-text | 5 | 6 / 3 of 15 | 2 / 2 of 15 |
| seam at a border | 1 | 3 / 0 of 3 | 3 / 0 of 3 |

The three out-of-frame catches are all Fort Lauderdale, a camera inside a building. None is a wrong opening view.

**Repeated readings.** The three readings of one composite disagreed on whether there is a fault in 15% of composites for gpt-6-sol and 13% for claude-sonnet-5.6. In the first trial it was 16% and 9%. A majority of three is still needed.

## What this adds to the first trial

- **Before and after helps the judge stay quiet.** With the `new` mark, both models together doubted 1 of 34 fixed places and 1 of 40 fine ones. Hillsides, real signs and odd but old shapes look the same in both halves, and the judges left them out.
- **It doesn't help the judge see.** What a judge catches still depends on what the frame shows. A frame the size of a building shows a false hill, a block in a river or a tower through a tower. It mostly doesn't show a footpath, a pier, a small sign or a shop window; one sign in Las Vegas showed only side by side.
- **Before and after doesn't exist for a new place.** For 11 of the 42 faulty targets, the change added the place, so there is nothing before. The after half alone can still show a fault, as the Tel Aviv hill did, but that is the first trial's single picture again. Those are the pull requests that most need a look.
- **It catches faults of the picture.** Cameras inside buildings, near roofs filling the frame and see-through neighbours were flagged by both models. They were 6 of the 12 strict flags on faulty and fixed targets. In a pipeline, these would have to be told apart from faults of the map, or they would teach people to ignore the comment.

## What a picture judge still can't carry

The first trial's list stands:
- a fault the frame doesn't show;
- whether a view shows the right landmark;
- small signs, logos and drawn people;
- subtle colour, a seam at a border, and anything at night or on foot;
- clearing anything.

With both models and only new faults, the judge missed 36 of 40 faulty targets (90%), so its silence says nothing.

## What it would cost

- **Judging:** about the same as the first trial. A composite is one image of 1544×480, roughly the tokens of one 1024×640 picture, and a pull request would still have about 6–10 of them. With two models and three readings each, that is roughly $0.10–$0.40 a pull request at list prices.
- **Pictures:** before and after doubles the picture job. At the after commit and at the base commit, the job checks out the commit, builds the place and shoots it. In the test repository, that took a median of about 7 minutes of runner time per place and commit.

## If the project wants to go on

- **Try framing closer than the building.** A spot from the pull request is enough to aim. The guess, not tested here, is that the camera has to come within a few tens of metres, or go down to street level, to show most of these faults. That is a change to the picture job, not the judge, and it needs its own trial.
- **Use before and after, and count only new faults,** for pull requests that change a place that already exists. Post the doubt in one advisory comment with the composite, the fault's name and where, as the first trial proposed. A new place gets single pictures, judged as in the first trial.
- **Check the picture before judging the map.** A blank or one-colour frame means the camera is inside something. A frame where buildings turn see-through between the two halves should be reported as a picture problem, not a map fault.
- **Measure again** with `score.py` after any change to the framing or the rubric.

## Limits of this trial

- **Small counts.** Most faults have one to five targets.
- **One person** looked at the 71 composites of the 40 faulty targets, and nobody checked what I saw.
- **The pictures come from a test job**, not from `site/scripts/shots.mjs` or the review's own pictures, and the software graphics draw no night lights.
- **Some targets are left out.** Eight targets have no composite, two of them because Munnar's job timed out (see "What was tried").
- **The before commit is the commit before the change**, not the base of the pull request. For a pull request with many commits, those can differ.
- **The see-through buildings** in two fine places weren't traced to a cause.
