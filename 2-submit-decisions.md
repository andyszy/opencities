Title: Sign in with GitHub and submit decisions from the review queue

## What this adds

People in "Who can merge" can sign in with GitHub on `/dev/queue`, answer the cards, and press **Submit**. Andy asked for this, so that a decision no longer has to be copied as JSON and run by an agent. It follows #1357, which made the one live list.

- **Submit** first shows what it will do and the exact words it will post, and asks GitHub again. Then the person's own account writes it. **Go** sets the same mark as `npm run finish -- 31 --train`, so the next merge train checks everything again and lands it. **Not yet** asks for changes, and **No** comments and closes. A Go can be taken back until a train lands it, and a closed pull request can be opened again.
- **Nobody can do more than before.** The "Who can merge" table is the same, and the server asks it and the account's number at every Submit. A Go counts only for the commit that the page showed. It is refused, with the reason, after a newer commit, a new comment by a person, `hold`, a failed check or a conflict, or when Claude hasn't passed it.
- **Sign-in** uses the GitHub App [OpenCities Decisions](https://github.com/apps/opencities-decisions), which William owns. It lasts 7 days in one encrypted cookie, and the site stores nothing. Without `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_SECRET` the button isn't there and the rest works, so forks need nothing.
- **No ticks on the decisions board.** Andy found that they felt like accepting terms. Questions on a card are plain lines, an open one never stops a Go, and a card's "First" shows beside its Go before Submit.

It moves developer retention and satisfaction: maintainers decide where they read, and authors get the answer on their pull request.

**Please decide these yourself, because they always need a person:**

- **Sign-in and privacy.** The privacy page has a new part, "If you sign in", in all 20 languages. The line about cookies now says that one is set only if you sign in.
- **What lands.** `site/scripts/clearing.mjs` is new. It holds the rules about marks that five scripts shared, so that the site uses the same ones. One rule of `auto-merge.mjs` changes on purpose: a small change no longer merges by itself while its commit has an explicit Not yet or a taken-back mark. A commit without a mark merges as before. New marks say "on main X", because nobody claims to have read it, and marks with the old words still count.
- **`docs/reviewing.md`** now says that a Go on the page relies on Claude's review, and that you read every line before you run code or merge it by hand.

For a reviewer: what Submit writes, and when it refuses, is in `site/src/lib/decide.ts` (`submit`, `whyNot`, `undo`). The sign-in is `site/src/lib/sign-in.ts`, the browser's side is `site/src/lib/ask.ts` and `site/src/components/submit.tsx`, and "Submit on the page" in `docs/decision-cards.md` says what is promised.

## Picture

![What Submit asks before it writes anything](https://raw.githubusercontent.com/andyszy/opencities/9f6f3510a16a923b9fc535b2df70fef967bc8b58/question.png)

| What happened, and the account menu | The question on a phone |
| --- | --- |
| ![What happened, and the account menu](https://raw.githubusercontent.com/andyszy/opencities/9f6f3510a16a923b9fc535b2df70fef967bc8b58/happened.png) | ![The question on a phone](https://raw.githubusercontent.com/andyszy/opencities/9f6f3510a16a923b9fc535b2df70fef967bc8b58/question-phone.png) |

The pull requests in the pictures are made up.

## Sources

None: no heights or shapes.

## Checks

- [ ] My branch has the newest `main`, and `npm run check`, `npm run neighbors` and `npm test` pass. I changed no limit or check to get there
- [x] I looked at it on the running site, from far away and up close, or it changes nothing that anyone can see there
- [x] Nothing was copied or traced from Google, Apple, Bing, Yelp or Tripadvisor

The first box is open because this was built in a cloud session without the files of all places. The branch has the newest `main` (`b3b11cbc`), no new packages, and no changed limit. What was run there, in `site/`:

- `npx tsc --noEmit` and `npx tsc -p tsconfig.scripts.json`: passed.
- `node --test tests/*.test.mjs`: 726 of 735 passed. The other 9 fail the same way on plain `main` there: 2 make commits, which that session's commit signing refuses, and 7 need the files of all places. GitHub's `tests` check runs them.
- `npx next build`: passed, with a stand-in answering for GitHub.
- Not run: `npm run check`, `npm run neighbors` and `npm run speed`, because nothing in `places/`, the engine or the builder changed.
- Tried on the running site with a stand-in for GitHub, on a computer's and a phone's width: Go with a note, Not yet, No, "Open it again", Take back, a connection that breaks during Submit, `hold` added midway, GitHub down, signing out, two tabs at once, and people who may clear less or nothing.
- Two other models, one of them from another family, looked for ways to land something wrongly, in several rounds. What they rated medium or higher is fixed, apart from the note under "Small things that stay", and tests that fail without the fixes cover everything but the parts that only a browser shows. The one that checked the sign-in found no way for an outsider to sign in or land anything. The fixes after the last round have tests, but no other model has read them.

**Only the first real use can show:** the trip to GitHub and back when signing in, that a merge train counts a mark set through the app, and GitHub's answers to the page's own queries. Try it first with one small pull request: Go, then Take back, then Go.

**Small things that stay:**

- GitHub can't compare before it writes a mark. When a Take back and a Submit cross within a fraction of a second, the last look repairs it some seconds later.
- Two devices that send the same decision within a second can post a note twice, or set the same mark twice.
- A note can also go out twice when its commit is dated in the future and somebody speaks in between, on a pull request with more than 100 comments, or when Claude becomes unsure within seconds of the note.
- A Go within the same second as one's own Take back is answered "Taken back" and has to be sent again.
- The "Who can merge" table lists names, not account numbers. If somebody gives up a listed name and another person takes it, only GitHub's own permission stops them.
- After a Take back, another open tab can show "Waiting" for up to 90 seconds.
- If GitHub is so slow that the server is stopped after two minutes, the page says that the Go may still go live and offers Take back.
- If somebody revokes the sign-in in the middle of a Submit, the page asks them to sign in again and doesn't mention an older Go of theirs that may still land.
