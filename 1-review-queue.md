## What this adds

`/dev/queue` now holds every open pull request in one list, and `/dev/decisions` leads there. Andy asked for this: the two pages showed the same pull requests in two ways.

- **Four tabs:** Needs a person, Automatic, With the author, and Landed (the last day), plus All. Each pull request is in exactly one of them, by the same rules that `auto-merge.mjs` and the trains use, and says why it is there.
- **Live:** while the page is open it asks every 30 seconds where each pull request stands: checks, Claude's review, labels, conflicts, whether it landed and whether opencities.dev already runs it. All visitors share one answer, so GitHub is asked at most about 4 questions per half minute, 2 of its 5,000 points an hour for each.
- **Cards and choices** work as before, with the same "Copy decisions as JSON" for `npm run decided`. Each card now shows the commit it is about. A choice still counts only for that commit and card, but a note is no longer lost when either changes.
- Nothing here writes to GitHub and there is no sign-in. "Submit" is the next pull request.

It moves developer retention and satisfaction: maintainers have one place to look, and authors can see whose turn it is.

For a reviewer: the rules are in `site/src/lib/queue.ts` (`standing`, `tabOf`) and `site/src/lib/decisions.ts` (`placed`), the live answer is `site/src/app/api/queue/route.ts`, and the page is `site/src/components/review.tsx`. A comment in `.github/workflows/claude-review.yml` still names the old page, because trains don't take changes to `.github/`.

## Picture

![The review queue on a computer](https://raw.githubusercontent.com/andyszy/opencities/0293bcc047f38ecf9aacf43a75078fc640e41abe/wide.png)

| Needs a person, on a phone | Landed |
| --- | --- |
| ![Needs a person, on a phone](https://raw.githubusercontent.com/andyszy/opencities/0293bcc047f38ecf9aacf43a75078fc640e41abe/phone.png) | ![Landed, on a phone](https://raw.githubusercontent.com/andyszy/opencities/0293bcc047f38ecf9aacf43a75078fc640e41abe/phone-landed.png) |

## Sources

None: no heights or shapes. What GitHub's answers cost was measured with its own `rateLimit` field.

## Checks

- [ ] My branch has the newest `main`, and `npm run check`, `npm run neighbors` and `npm test` pass. I changed no limit or check to get there
- [x] I looked at it on the running site, from far away and up close, or it changes nothing that anyone can see there
- [x] Nothing was copied or traced from Google, Apple, Bing, Yelp or Tripadvisor

The first box is open because it was built in a cloud session without the files of all places. The branch has the newest `main`, and no limit or check changed. What was run there:

- `npx tsc --noEmit -p .` in `site/`: passed.
- `node --test tests/dev.test.mjs tests/decisions.test.mjs tests/language.test.mjs tests/only-text.test.mjs tests/review-tools.test.mjs tests/auto-merge.test.mjs tests/claude-review.test.mjs tests/dashboard.test.mjs`: 173 of 185 passed. The other 12 make commits in throwaway folders, which that session's commit signing refuses. GitHub's `tests` check runs them.
- Not run: `npm run check`, `npm run neighbors` and `npm run speed`, because nothing in `places/`, the engine or the builder changed.
- Tried on the running site with the real pull requests, on a phone's and a computer's width: every tab, links to one pull request, back and forward, writing a note, and a new reading while the page is open.
- A second model read the whole change and found ten problems, such as a row that vanished while being typed in. All ten are fixed.
