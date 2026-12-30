> [!IMPORTANT]
> **This is a draft. Please don't merge it yet.**
> - It contains #1463, the queue with rows and swiping, and waits for that to merge first.
> - `RULES` and `SECOND_READ` are off, and stay off until the maintainers decide.
> - To see only what this adds: `git diff 4ef52301 7877a8d7` in a checkout of this branch (57 files, +3495 −215).

## What this adds

"Don't ask me again" on `/dev/queue`. Andy asked for it, and said yes to site and map code landing without a person, for people who can merge and after a second read by a stronger Claude. It builds on #1418, which has merged, and on #1463.

**Everything here is off, and nothing changes until somebody turns it on.** Two switches do that, `RULES` and `SECOND_READ`. Each is a repository variable and a variable in Vercel, and only the value `on` counts.

- **A box beside each Go.** Ticking "Don't ask me again about detailed 3D models" lets later pull requests of that kind land by themselves, when every check and Claude pass. Before Submit, it says which open ones that lets in now. A Go goes on to the next card as in #1463, except where this box shows, so that nobody misses it. When Claude wasn't sure, one can instead tell it a sentence for next time, such as "A road that moves less than a meter is fine."
- **A page with every choice,** `/dev/queue/rules`, "When to ask a person". It shows who chose what and when, has a switch for each kind, and names the open pull requests that each would let in now. While `RULES` is off, people who are signed in see it with "Off for now", and it changes nothing.
- **Only people who can merge everything can let more land,** or give Claude a sentence. Anybody who can write to the repository on GitHub can make more ask. GitHub takes a status from anybody who can write, also without our page, so the trains, Claude's review and the page all look up who made each one in "Who can merge". That table stays as it is, and so does whose Go counts for what.
- **A new name, address or other free text asks a person.** When `facts.json`, `street.json` or `about.json` gains one that `main` doesn't have for that building, it asks, whoever the author is, because it could be a private home. The same goes for free text that the site shows, such as a building's use.
- **"Ask me first"** holds a single pull request until somebody gives it a Go. When one that landed is taken back, its kinds ask a person again. Small changes don't, as before.
- **The second read.** With `SECOND_READ` on, Claude Sonnet reads site and map code again after the first read passed, and answers as the check `claude-second-read`.

It moves developer retention and satisfaction: maintainers answer a question once and not every time.

**Please decide these yourself, because they always need a person:**

- **Cost.** The second read costs up to about $0.72 for each version of a pull request. We expect about $50 to $100 a month, and **Andy hasn't confirmed that yet.** It runs whenever `SECOND_READ` is on, also while nobody has chosen that code lands by itself.
- **What lands.** Small changes land by themselves today, and can be told to ask. Five more kinds can be let in: the site's words and guides, tests and drawing scripts, detailed 3D models, a live place's map and facts, and site and map code. Guides, tests and code land by themselves only when their author can merge everything, because people and coding agents run them, or do what they say, on their own computers. Translations can be by anybody. New places, guides, tests and code by everybody else, the site's `prompt.` lines for coding agents, licenses, privacy, secrets, costs, new packages, sign-in and whatever decides what lands can't be chosen, and always ask. So does any file that `site/scripts/kinds.mjs` doesn't know, and any pull request that a maintainer wrote on.
- **Sign-in and privacy.** With `RULES` on, somebody who can write to the repository but isn't in "Who can merge" also gets the cookie with a sign-in, only to make more of these ask. Submit still refuses them. The privacy page says so, in all 20 languages.
- **How small changes land.** With `RULES` on, only merge trains land anything by itself, so `TRAINS` has to be `land`. The older direct merge then does nothing.
- **How little it lets in today.** Of 124 open pull requests on December 30, no single choice would have let one in, because most have several kinds. All of them together would have let in two, #1421 and #1432. That was counted before the last fix, which only makes more ask. What holds the rest are new places, and builder code, drawing scripts and tests by people who can't merge everything.

For a reviewer: `site/scripts/kinds.mjs` says what kind a pull request is and how a choice is kept. `site/scripts/by-rule.mjs` is what a train asks before it lands one. `site/src/lib/rule-desk.ts` and `site/src/app/api/rules/` write a choice. "When to ask a person" in `docs/reviewing.md` says what is promised, and how to turn it on and off.

A choice is a commit status on the first commit of `main`, because the site's GitHub app may write those and not issues. It has who and when, and nobody can edit or delete it.

## Picture

With `RULES` on, the box beside a Go, on a computer and in the sheet of the swiping view on a phone:

| On a computer | On a phone |
| --- | --- |
| ![The box beside a Go](https://raw.githubusercontent.com/andyszy/opencities/a443186a3ecd2d570298f3b6c5b18efd0de7b066/joined-box-computer.png) | ![The box in the swiping view](https://raw.githubusercontent.com/andyszy/opencities/a443186a3ecd2d570298f3b6c5b18efd0de7b066/joined-box-phone.png) |

![Before Submit writes anything](https://raw.githubusercontent.com/andyszy/opencities/a443186a3ecd2d570298f3b6c5b18efd0de7b066/joined-confirm-computer.png)

| The page while `RULES` is off, as it ships | The same on a phone |
| --- | --- |
| ![The page while RULES is off](https://raw.githubusercontent.com/andyszy/opencities/4c65d65b63ec511bda9ff99c112d5366e9265c22/rules-off.png) | ![The same on a phone](https://raw.githubusercontent.com/andyszy/opencities/4c65d65b63ec511bda9ff99c112d5366e9265c22/rules-off-phone.png) |

With `RULES` on, for somebody trusted only with cities, "By itself" can't be chosen:

![For somebody trusted only with cities](https://raw.githubusercontent.com/andyszy/opencities/4c65d65b63ec511bda9ff99c112d5366e9265c22/rules-cities-person.png)

The pull requests in the first three pictures are made up. Those in the others are real, read on December 30.

## Sources

None: no heights or shapes.

## Checks

- [ ] My branch has the newest `main`, and `npm run check`, `npm run neighbors` and `npm test` pass. I changed no limit or check to get there
- [x] I looked at it on the running site, from far away and up close, or it changes nothing that anyone can see there
- [x] Nothing was copied or traced from Google, Apple, Bing, Yelp or Tripadvisor

The first box is open because this was built in a cloud session without the files of all places, and because #1463 comes first. The branch is at `7877a8d7` and has the newest `main` (`da902143`), no new packages, and no changed limit. What was run there, in `site/`:

- `npx tsc --noEmit` and `npx tsc -p tsconfig.scripts.json --noEmit`: passed.
- `node --test tests/*.test.mjs`: **804 of 813 passed, and 9 failed. The same 9 also fail without this change,** on #1463 alone (`4ef52301`, 737 of 746 passed) on the same machine.
  - Seven need the files of all places, which that machine doesn't have:
    - no place shows its country, in any language
    - a more populous London comes first, but only among equally good matches
    - a country still finds its places, in any language
    - each city that takes turns is on the map, once
    - a landmark is found from anywhere, also with a typing mistake
    - a large city's shops are searched within a few frames
    - Seoul has no other unrecorded buildings over 11 m in the palace grounds
  - Two work with git in temporary repositories. Why they fail on that machine wasn't traced, so the checks on this pull request should show whether they pass:
    - a batch goes in with one push, never forces, and leaves out another commit or a conflict
    - git finds the way between two versions, and undoes a whole merge without touching later work
- `npx next build`: passed, with a stand-in answering for GitHub.
- Not run: `npm run check`, `npm run neighbors` and `npm run speed`, because nothing in `places/`, the engine or the builder changed.
- Tried on the running site with a stand-in for GitHub, before #1463 was joined, on a computer's and a phone's width: the box and Submit, a sentence for Claude, turning kinds on and off, "Ask me first", "Undo", a Go that was refused (its choice is then not saved either), somebody who may choose but not merge, and somebody who may do neither. Somebody trusted only with cities was refused by the page and by the server, and nothing was written.
- Tried again after joining #1463: the box in a card and in the swiping view's sheet, the question before Submit, and the queue with both switches off. Then no box shows and the API answers 404 to anybody who isn't signed in. Submit itself wasn't pressed again after the join.
- Models from another family reviewed it in parts, and every finding that was medium or higher is fixed. The last reading, by a GPT model, looked for a way to land something without a person. It found one medium: new free text, such as a building's use, didn't ask. It asks now, and the test fails without the fix. Its two low findings are in the list below. **No second model has read that last fix or the join with #1463.**

**Only the first real use can show:** choices kept as statuses, whether GitHub tells the app who can write, that trains land by a choice, and the second read against the real Claude. Turn on `RULES` first, choose "The site's words, and guides by people who can merge everything", and watch one land. `SECOND_READ` can follow later.

**Small things that stay:**

- A train that has already started keeps the value of the switches it started with. Choosing "Asks" on the page stops a kind at once.
- The sentences go into Claude's instructions as somebody wrote them. Only people who can merge everything can add one, everybody can see it, and it can't change what always asks, because the scripts decide that and not Claude.
- When a small change is taken back, small changes don't ask again by themselves. That is how it works today.
- The page doesn't read what is inside files. One that a train leaves to a person, for example because of an email address in a guide, shows under "Automatic" for two hours and then under "Needs a person".
- After a newer commit, the page doesn't know a pull request's kinds until it has read the files again, up to 5 minutes later. Until then it shows no box, and one that lands by itself can show under "Needs a person". Trains read the files themselves.
- Only texts whose name starts with `prompt` count as prompts for coding agents. A few others, such as `report.shape`, are put into a longer prompt and count as ordinary words.
- The server keeps its answer for 30 seconds, so another visitor can see an older choice for that long.
- Until the choices have loaded, or while GitHub doesn't answer, small changes show under "Automatic" even if they were told to ask.
- "This lets in now" asks for the newest list, which can be 30 seconds old. When there is no answer, it names those that the page had last.
- Two devices that choose the same thing at the same moment write it twice, which changes nothing.
- An empty sentence for Claude is left out without a word at Submit. A hint stands beside the field.
- Somebody who can write but isn't in "Who can merge", and was signed in before `RULES` was turned on, has to sign in again.
- Up to ten second reads in one round can delay the next first reads by some minutes.
- When somebody leaves "Who can merge", what they had let in asks a person again, until somebody else chooses it.
- Changed names in `place.json` don't count as new names. Only the three files above are compared.
- Andy's sketch showed histories such as "Your last 12 like this". They are left out, because nothing keeps them.
- While `RULES` is off, somebody who isn't signed in gets a prompt to sign in on `/dev/queue/rules`, not a 404.
- `SECOND_READ` is a switch of its own. Both have to be off for everything to work exactly as it does on `main`.

A change to the engine or the builder also needs pictures of three cities before and after, and `npm run speed`. This changes neither.
