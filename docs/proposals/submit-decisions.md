# Submit decisions: sign in with GitHub and land a Go from the page

A proposal for Andy and William to say yes or no to. Nothing here is built, and nothing on GitHub or Vercel was changed.
Read on `main` at `145d46919`, December 30, 2026.

## Is it possible?

**Yes.** A signed-in person's Go can write the same mark that `npm run finish -- 31 --train` writes today, in their own
name, and the next merge train lands it. The site itself never merges or pushes. Live status on the cards needs no
sign-in, so it can ship first.

## Sketches

The pull requests are invented, and the phone pictures leave out some of the four cards.
[`sketch.html`](submit-decisions/sketch.html) draws them all.

| | Phone | Computer |
| --- | --- | --- |
| 1. Signed out | <img src="submit-decisions/phone-1-signed-out.png" width="260" alt="Signed out, on a phone"> | <img src="submit-decisions/computer-1-signed-out.png" width="520" alt="Signed out, on a computer"> |
| 2. Signed in, choices made | <img src="submit-decisions/phone-2-signed-in.png" width="260" alt="Signed in with choices made, on a phone"> | <img src="submit-decisions/computer-2-signed-in.png" width="520" alt="Signed in with choices made, on a computer"> |
| 3. Confirm | <img src="submit-decisions/phone-3-confirm.png" width="260" alt="The confirm step, on a phone"> | <img src="submit-decisions/computer-3-confirm.png" width="520" alt="The confirm step, on a computer"> |
| 4. After, with mixed results | <img src="submit-decisions/phone-4-after.png" width="260" alt="Mixed results, on a phone"> | <img src="submit-decisions/computer-4-after.png" width="520" alt="Mixed results, on a computer"> |

## Signing in

**Recommended: a GitHub App with one permission, "Commit statuses: write", installed on this one repository.**

| Choice | What it may do | How long | Verdict |
| --- | --- | --- | --- |
| **GitHub App, signing in as the person** | Only what [both the app and the person may do](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app), only on this repository | 8 hours | **Yes** |
| OAuth app | [`repo:status`](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps) reaches the statuses of all the person's repositories, private ones too | [8 hours by default](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps) | Works, but asks for more |
| A personal token pasted into the page | Whatever the person gave it | Until it expires | No. GitHub says an app should [never use one](https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app) |
| A bot with its own key | Marks as the bot | A stored key | No. Trains ignore marks by bots, on purpose |

- **What the one permission allows:** [writing a status needs only "Commit statuses"](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps).
  Merging and pushing need "Contents", which the app wouldn't have.
- **Where the token lives:** encrypted, in a cookie that scripts can't read. There is no database. GitHub also sends a
  refresh token that lasts six months, and the site throws it away, so a sign-in ends after 8 hours.
- **How it ends sooner:** "Sign out" [ends the token at GitHub](https://docs.github.com/en/rest/apps/oauth-applications).
  A person can [revoke the app](https://docs.github.com/en/apps/using-github-apps/reviewing-and-revoking-authorization-of-github-apps)
  in their GitHub settings, and William can uninstall it for everyone.
- **It probably has to be a public app.** GitHub says that only members of the owning organization can authorize
  [a private one](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/making-a-github-app-public-or-private),
  and William's account isn't an organization.

## Submit

**What is written:** one [commit status](https://docs.github.com/en/rest/commits/statuses) for each plain Go, on the exact
commit the person saw, as that person:

```
context      train
state        success
target_url   https://github.com/william-wei-zhu/opencities/pull/31
description  #31 cleared by andyszy for the next merge train, read on main 145d4691994e
```

**What lands it:** the merge train, as now. It checks everything again when it leaves and when it lands. Seven real marks
on December 29 took 12 to 27 minutes from mark to merge, and the live site follows a few minutes later.

**What the server checks first, for each one:** the commit and the card are the ones the person saw, no maintainer has
commented since, GitHub's checks passed, Claude is done, it isn't a draft, on hold or in conflict, it doesn't change
`.github/`, no other open pull request has the same commit, and "Who can merge" lets this person clear it.

| When | What happens |
| --- | --- |
| Someone signs in who may not merge | The page says so, ends their token at once and keeps nothing. They still have "Copy decisions as JSON". GitHub also refuses a status from anyone without write access |
| The pull request moved | It isn't cleared, and the page shows both commits. If it moves a second later, the mark is on the old commit, so the new one isn't cleared |
| A double click, or two tabs | The second one finds the mark and writes nothing. Two marks do no harm either, because only the newest counts |
| Some succeed and others fail | Each has its own result, and one failure doesn't stop the rest. Trying again sends only what is missing |
| GitHub or the site doesn't answer | The page says that it doesn't know yet, and reads the mark from GitHub before it offers to try again |
| Waiting | "Waiting for the next merge train", then "Merged", then "Live". It says Live only when the site runs that commit. If a rule keeps it off the train, the page names the rule |
| Undo before it lands | "Take back" writes a newer `train` mark with `failure`. A train landing at that very moment can still take it |
| Undo after it landed | Someone reverts the merge, as `docs/reviewing.md` describes. The page links there and doesn't do it |
| The label `hold` | A Go doesn't take it off. That Go isn't sent, and the page says that the label comes off first |

**What version 1 leaves to the person or their agent,** as `npm run decided` does now: Not yet, No, a card's own choices, a
Go with a note, a card that names something to do first, one that is out of date or that only Claude wrote, a pull request
assigned to somebody else, and one where Claude isn't sure. "Copy decisions as JSON" stays for these.

### What the button can't prove: that someone read the change

Today `finish` refuses without a record that `npm run review` makes on a computer. That record never reaches GitHub, and
trains don't ask for it. So the button works without it, but that safeguard is gone.

The confirm step puts something in its place: for each pull request, a link to the change at that commit and a box, "I
read this change", which starts empty. That is the person's word, as `--read` is today. It is weaker in one way: GitHub's
page shows the pull request alone, and the command shows it joined with the newest `main`. Whether it is enough is
[question 2](#questions).

### How it could be abused

| Risk | What stops it |
| --- | --- |
| A stolen token | It can only write statuses, on this repository, for at most 8 hours. That could still clear a pull request that passes every check |
| Another website submits for you | The cookie isn't sent from other sites, and the server refuses a request that didn't come from its own page |
| **A bad script on any opencities.dev page submits for you** | **Not stopped today:** all pages share one origin and allow inline scripts, so stricter rules on one page don't help. Give the dev pages their own address, `dev.opencities.dev`, without inline scripts. The old addresses would lead there |
| A bad pull request reads the secrets | They are set for Production only, so previews don't get them. Code on `main` could read them, as it can read the site's other secrets now |
| A maintainer's GitHub account is stolen | The same as today: whoever has it can already clear |

Every mark is public on GitHub, with the name and the time.

## Live status

**It needs no sign-in, and nothing from William.** The site already reads GitHub with its own read-only token and keeps
each answer for 5 minutes. A second, smaller read would ask only about the pull requests on the board, at most every 30
seconds while someone has the page open, and everybody would share its answer.

| Shown | From |
| --- | --- |
| Checks running, failed or passed | The checks on the newest commit |
| Claude's answer | The `claude-review` status |
| Changed since this card | The newest commit, compared with the card's |
| On hold, a draft or in conflict | The label, and what GitHub says about the pull request |
| Cleared, and by whom | The `train` status |
| In a train now | The train's own checks |
| Merged, then live | The pull request, then `/api/version` |

**GitHub's limit is far away.** I measured one read of 25 pull requests: 1 point, about 2 seconds. Every 30 seconds is 120
points an hour, of [5,000](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).
GitHub [prefers webhooks to asking again and again](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api),
but those need somewhere to keep what arrives, so they can wait.

## Steps

| Step | What | Who | Extra cost a month |
| --- | --- | --- | --- |
| 1 | Live status on the cards, in 20 languages | An agent builds it, Andy decides | About $0 |
| 2 | Prove the sign-in on the fork: a test app on Andy's account, one test mark, and the train's own code reading it | Andy registers the test app, an agent does the rest | $0 |
| 3 | Register the real app, install it on this repository, put its client secret and a cookie key in Vercel for Production only, and point `dev.opencities.dev` at the project | **William only** | $0, as far as I found |
| 4 | Sign-in, Submit for a plain Go, and Take back, with the privacy page in 20 languages, `docs/decision-cards.md` and `docs/reviewing.md` | An agent builds it, Andy or William decides | About $0 |
| 5 | Only if wanted: post Not yet, No and notes as comments | An agent builds it, **William approves one more permission** | About $0 |

The cost is Vercel's functions: [$0.60 for a million calls on Pro](https://vercel.com/docs/functions/usage-and-pricing),
plus computing time. One page open for 8 hours every day makes about 29,000 calls a month.

**The privacy page changes in step 4.** It says "OpenCities has no accounts, no cookies and no ads". It would add that if
you sign in on the dev pages, one cookie holds your GitHub sign-in for up to 8 hours, and what you submit is public on
GitHub under your name.

**Why comments wait for step 5.** The permission to comment, "Issues" or "Pull requests",
[also allows changing labels](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps), so a
stolen token could take off `hold`. A new permission also has to be
[approved by William](https://docs.github.com/en/apps/maintaining-github-apps/modifying-a-github-app-registration).

## Questions

1. **Andy: build live status now, on its own?** I recommend yes.
2. **Andy or William: does "I read this change" on the page count as reading it, without `npm run review` on a computer?**
   I recommend yes, for whoever may clear that pull request today. If that is too loose for code, start with pull requests
   that change nothing outside `places/`.
3. **William: will you do step 3, with the separate address?** I recommend yes. Submit works without the address, but then
   a bad script anywhere on the site could use it.
4. **Andy or William: who may submit?** I recommend everyone in "Who can merge", with the limits they have now.
5. **Andy: should Not yet and No be posted on GitHub too?** I recommend not in version 1.

## What I couldn't check

- **That trains count a mark made through an app.** They need its author to be a `User`. GitHub says such requests are
  [attributed to the user](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user),
  but I wrote no test mark. The whole plan depends on it, so step 2 tests it before William does anything.
- Whether other people could authorize a private app that a personal account owns. GitHub's page speaks only of
  organizations.
- Vercel's pages: I could read them only through a search, and I don't know which plan the project is on.
- The live page didn't open from my computer. The sketches follow the code on `main` and the menu in
  [#1331](https://github.com/william-wei-zhu/opencities/pull/1331).
