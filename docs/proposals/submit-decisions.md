# One review queue that you can submit from

A proposal for Andy and William to say yes or no to. Nothing here is built, and nothing on GitHub or Vercel was changed.
Read on `main` at `de9876c8e`, December 30, 2026.

## In short

**Yes, it is possible.**

- **One list.** The review queue and the decisions become one page with filters: Needs a person, Automatic, With the
  author, Landed.
- **Sign in with GitHub, for all of opencities.dev,** and stay signed in for 7 days.
- **Submit really does it.** Go lands with the next merge train. Not yet and No reach the author on GitHub, with your note.
- **"Don't ask me again"** lets Andy and William choose what lands by itself and what asks a person.
- **Nobody's permissions change,** and nobody has to read code to press Go.

The list with live status needs no sign-in, so it can ship first.

## Sketches

Everything in them is invented. [`sketch.html`](submit-decisions/sketch.html) draws them all.

| | Phone | Computer |
| --- | --- | --- |
| 1. Signed out | <img src="submit-decisions/phone-1-signed-out.png" width="260" alt="Signed out, on a phone"> | <img src="submit-decisions/computer-1-signed-out.png" width="520" alt="Signed out, on a computer"> |
| 2. Choices, a note and "Don't ask me again" | <img src="submit-decisions/phone-2-choices.png" width="260" alt="Choices made, on a phone"> | <img src="submit-decisions/computer-2-choices.png" width="520" alt="Choices made, on a computer"> |
| 3. Confirm | <img src="submit-decisions/phone-3-confirm.png" width="260" alt="The confirm step, on a phone"> | <img src="submit-decisions/computer-3-confirm.png" width="520" alt="The confirm step, on a computer"> |
| 4. After, with mixed results | <img src="submit-decisions/phone-4-after.png" width="260" alt="Mixed results, on a phone"> | <img src="submit-decisions/computer-4-after.png" width="520" alt="Mixed results, on a computer"> |
| 5. In automatic review, with the account menu open | <img src="submit-decisions/phone-5-automatic.png" width="260" alt="In automatic review, on a phone"> | <img src="submit-decisions/computer-5-automatic.png" width="520" alt="In automatic review, on a computer"> |
| 6. Landed | <img src="submit-decisions/phone-6-landed.png" width="260" alt="Landed today, on a phone"> | <img src="submit-decisions/computer-6-landed.png" width="520" alt="Landed today, on a computer"> |
| 7. When to ask a person | <img src="submit-decisions/phone-7-rules.png" width="260" alt="The rules, on a phone"> | <img src="submit-decisions/computer-7-rules.png" width="520" alt="The rules, on a computer"> |

## One list

It stays at `/dev/queue`, and `/dev/decisions` leads there. The menu becomes Dev pages, Metrics, Review queue.

| Filter | What is in it |
| --- | --- |
| **Needs a person** | Whatever waits for a decision, and why: a rule asks, or Claude isn't sure |
| **Automatic** | Checks running, Claude reading, or on a merge train. "Ask me first" takes one out |
| **With the author** | Drafts, conflicts, changes asked for, on hold |
| **Landed** | The last 24 hours: by itself, with the rule that let it in, or on whose Go |

**Live status needs no sign-in, and nothing from William.** The site already reads GitHub with its own read-only token. A
small read at most every 30 seconds, only while someone has the page open, gives everybody the same answer. I measured one
read of 25 pull requests: 1 point, about 2 seconds. GitHub allows
[5,000 an hour](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).

| Shown | From |
| --- | --- |
| Checks running, failed or passed | The checks on the newest commit |
| Claude's answer | The `claude-review` status |
| Changed since this card | The newest commit, compared with the card's |
| On hold, a draft or in conflict | The label, and what GitHub says about the pull request |
| Waiting for a train, or on one | The `train` status, and the train's own checks |
| Merged, then live | The pull request, then `/api/version` |

## Signing in

**One GitHub App, registered by William in advance, for the whole site.** There is no test app and no second address.
`dev.opencities.dev` never existed: it was my idea for keeping the button away from the other pages, and it isn't needed.

- **7 days.** GitHub's own token [always lasts 8 hours](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens),
  so the site quietly renews it. If a renewal ever fails, you tap Sign in again.
- **In the header:** "Sign in", then your picture with a small menu: your name and Sign out.
- **Where it is kept:** encrypted, in one cookie that scripts can't read. There is no database.
- **Sign out** [ends the app's access at GitHub](https://docs.github.com/en/rest/apps/oauth-applications), so a copy of
  the cookie stops working too. It also signs you out on your other devices.
- **Visitors who can't merge** can sign in as well. The site keeps only who they are and ends their GitHub token at once.
  Nothing on the site needs it yet, so I would show the button on the dev pages first.

**Why a GitHub App:** it can do only what
[both the app and the person may do](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app),
only on this repository. An OAuth app that can comment and close needs
[`public_repo`](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps), which also allows
changing the code of every public repository that the person can push to.

| [Permission](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps) | What for |
| --- | --- |
| Commit statuses: write | Go, and Take back |
| Pull requests: write | Not yet, No, and opening it again |
| Issues: write | Comments, and the rules |

It has no "Contents" permission, so it can't push or merge.

### William's part, once

1. Open [this filled-in form](https://github.com/settings/apps/new?name=OpenCities&url=https://opencities.dev&callback_urls[]=https://opencities.dev/api/auth/callback&public=true&webhook_active=false&statuses=write&pull_requests=write&issues=write)
   and press Create. If the name is taken, any other works.
2. Install the app on `opencities` only.
3. Make a client secret, and put it in Vercel with the client ID and a random key for the cookie, for Production only.

The first real test is a Go on one of Andy's own pull requests with the label `hold`, so nothing can land.

## Submit

Everything is written on GitHub, in the name of the person who pressed the button. That is where it is kept.

| Choice | What GitHub gets | What happens next |
| --- | --- | --- |
| **Go** | The same `train` mark that `npm run finish -- 31 --train` writes, on the exact commit you saw. A note goes first, as a comment | The next train checks everything again and lands it. Seven marks on December 29 took 12 to 27 minutes |
| **Go, when Claude isn't sure** | Also the comment `Clearing COMMIT: reason` that the rules ask for today. The reason is your note, or that you decided it on the review queue | The same |
| **Not yet** | A [review that asks for changes](https://docs.github.com/en/rest/pulls/reviews), with your note. On your own pull request, a comment | The author hears from GitHub, and it moves to With the author |
| **No** | Your note as a comment, and the pull request closes | The author hears from GitHub. "Open it again" undoes it |
| **Decide later** | Nothing | It stays |

- **Your note** starts with the card's draft, if it has one. Nothing is posted before you confirm.
- **Nobody has to read code.** The checks run and Claude reads every version. Go is your decision, not a promise that you
  read it. `docs/reviewing.md` still says "Read every line of code before you run or merge it", so that line changes.
- **When Claude says no,** or couldn't read the files, trains refuse it today. The page then doesn't offer Go.
- **Roles stay as they are** in "Who can merge". The page follows that list, and trains check it again.

| When | What happens |
| --- | --- |
| Someone who may not merge signs in | They can read everything. They get no Submit, and still have "Copy decisions as JSON" |
| The pull request moved | That one isn't sent, and the page shows what changed. If it moves a second later, the mark is on the old commit and doesn't count |
| Somebody else asked for changes | That Go isn't sent, and the page says who asked. Trains refuse it today too |
| A double click, or two tabs | The second one finds the first and writes nothing |
| Some succeed and others fail | Each has its own result. Trying again sends only what is missing |
| GitHub doesn't answer | The page says that it doesn't know yet, and looks before it offers to try again |
| Undo before it lands | "Take back". A train landing at that very moment can still take it |
| Undo after it landed | Someone reverts the merge, as `docs/reviewing.md` describes. The page only links there |
| The label `hold` | A Go doesn't take it off. The page says so and doesn't send that Go |

## Don't ask me again

**Why it matters:** from December 27 to 29, 630 pull requests were merged. Claude had answered 373 of them: 193 green and
157 "isn't sure". Only 10 landed without a person. So there are two things to turn off, and the box offers both:

- **This kind:** "Guides and words land by themselves when the checks and Claude pass."
- **Only this question:** one sentence that Claude knows from then on, such as "A road that moves less than a meter is fine."

Only Andy and William see the box. The confirm step names the open pull requests that a new rule would let in right away.
"Ask me next time", on something that landed, makes its kind ask again. All the rules are on one page, where you can change
them.

| Kind | Today | My advice |
| --- | --- | --- |
| Small changes to one place | By itself | Keep |
| Guides and words, tests and tools | Asks | Turn off first |
| Detailed 3D models, a live place's map and facts | Asks | Next, when their record is good |
| New places | Asks | Wait. In our own trial, exact rules alone missed a needed change in 18 of 55 |
| Site and map code, by people who can merge | Asks | Can be turned off, with a second read by a stronger Claude |
| Site and map code, by everyone else | Asks | Keep asking at first |
| Licenses, privacy, secrets, costs, new packages, sign-in, and whatever decides what lands | Asks | **Always asks. It can't be turned off on the page** |

- **What decides the kind** is the list of changed files, never the title or the description. Claude flags the always-asks
  topics that a file list can't show, such as a cost.
- **Brakes:** two changes taken back among the last ten already stop everything that lands by itself. One taken back would
  also make its own kind ask again.
- **Where the rules are kept:** as numbered comments by Andy or William on one public, locked issue, "When to ask a
  person". The newest one counts. If one was edited or is missing, everything asks. A file on `main` would be the other
  way, but the app would then need the permission to push.
- **"Ask me first"** is a comment on the pull request. A maintainer's comment on somebody else's already stops it from
  landing by itself. The script has to learn the same for your own.
- **Nothing changes until one of you ticks a box.**

## How it could be abused

| Risk | What stops it |
| --- | --- |
| A stolen cookie | It works only through our server, for at most 7 days, and Sign out ends it. Until then it can do what the page can: mark, comment, close, change a rule. It can't push, and trains still need every check and Claude |
| Another website submits for you | The cookie isn't sent from other sites, and the server refuses a request that didn't come from its own page |
| A bad script on any opencities.dev page | It could press the button for someone who is signed in. I know of no such hole. The checks and the always-asks list still hold |
| A pull request that talks Claude into a yes | Its kind comes from the files, so it can't talk its way into another kind. Within a kind that you turned off, this risk is real, so start with words and tests |
| A pull request that reads the secrets | They are set for Production only, so previews don't get them. Code on `main` could read them, as it can read the site's other secrets now |

Every decision and every rule is public on GitHub, with the name and the time.

## Steps

| Step | What | Who | Extra cost a month |
| --- | --- | --- | --- |
| 1 | One list with live status, no sign-in | An agent builds it, Andy decides | About $0 |
| 2 | Register the app and add the three values. This can happen now, beside step 1 | **William** | $0 |
| 3 | Sign-in, Submit with Go, Not yet, No and notes, and Take back. Also the privacy page in 20 languages, `docs/decision-cards.md` and `docs/reviewing.md` | An agent builds it, Andy or William decides | About $0 |
| 4 | "Don't ask me again" and the rules | An agent builds it, Andy or William decides | About $0, or see below |

- **Vercel's functions** cost [$0.60 for a million calls on Pro](https://vercel.com/docs/functions/usage-and-pricing), plus
  computing time. One page open for 8 hours every day makes about 29,000 calls a month.
- **A second read by a stronger Claude** would be only for code that lands by itself. At the size of a middle review today,
  one read costs about 6 cents with Sonnet or 11 cents with Opus. About 30 pull requests with code turn green each day, so
  reading all of them once would be about $50 or $100 a month, and more when they change after that.
- **The privacy page changes in step 3.** It says "OpenCities has no accounts, no cookies and no ads". It would say instead
  that if you sign in, one cookie keeps you signed in for up to 7 days, and what you submit is public on GitHub under your
  name.

## Questions

1. **Andy: build step 1 now?** I recommend yes. It needs nothing from William.
2. **William: will you register the app now,** with the form above? I recommend yes, so step 3 doesn't wait.
3. **Andy: does No close the pull request?** I recommend yes, always with a note. It can be opened again.
4. **Andy or William: may site and map code ever land without a person?** I recommend yes for people who can merge, after a
   second read by a stronger Claude, and not for everyone else at first.

## What I couldn't check

- **That trains count a mark made through an app.** They need its author to be a `User`. GitHub says that such requests are
  [attributed to the user](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user),
  but I wrote no test mark. Submit depends on it, and the first test on a held pull request shows it.
- Whether other people could use a private app that a personal account owns. GitHub's page speaks
  [only of organizations](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/making-a-github-app-public-or-private),
  so the form makes it public.
- The prices of Vercel and [Claude](https://platform.claude.com/docs/en/about-claude/pricing): I could read them only
  through a search. I don't know which Vercel plan the project is on.
- How often Claude misses something in a new place, or in code. I found no measurement of it.
- The live page didn't open from my computer. The sketches follow the code on `main`.
