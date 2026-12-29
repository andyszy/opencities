# Report what's wrong

Someone who sees a mistake opens the building, presses "Report what's wrong", taps one or more tags and sends them. The same button is on the page of a park's peak or waterfall.

## What is stored

| List | What it holds |
| --- | --- |
| `reports` | The place, the map id of the building, the tags and the version of the site. Deleted after 180 days, by the same daily job as old city requests |
| `limits` | How often a connection sent a report, under a code made from its address. It is shared with the [city requests](city-requests.md) and deleted after a day |

One connection can send 10 reports in an hour and 30 in a day, and everybody together 500 in a day. A report that arrives twice counts once.

## Where things are

| Part | File |
| --- | --- |
| The button and the tags on the page | `site/src/components/report.tsx` |
| The list of tags, and how a report is read and checked | `site/src/lib/report.ts` |
| Taking, listing and deleting reports, and the limits | `site/src/lib/reports.ts` and `site/src/app/api/reports` |
| The database and the sign-in at Google | `site/src/lib/database.ts` |
| The list for maintainers | `site/scripts/reports.mjs` |

## What to keep

- **Nobody can type in a report,** and it has no picture. Everything in it comes from a list or is a map id. Whatever else is sent is left out
- **We don't keep who sent a report,** and nothing about one goes into logs
- **The browser never talks to the database.** `firestore.rules` refuses everyone

If you change what is stored, change `privacy.report` in every language too.

## Settings

The button, the part on the privacy page and the server's side are there wherever the site has a database: `FIRESTORE_PROJECT`, `GOOGLE_AUDIENCE` and `GOOGLE_ACCOUNT`, as for the [city requests](city-requests.md#settings). `site/next.config.ts` decides it when the site is built. Forks and local copies have none, so nothing shows there.

## Reading the reports

You need access to the project with the database, and Google's `gcloud` command:

```sh
FIRESTORE_PROJECT=the-project GOOGLE_TOKEN=$(gcloud auth print-access-token) npm run reports
```

It prints one line for each building, the ones with the most reports first, with a link to its page.

## Trying it without real services

```sh
gcloud emulators firestore start --host-port=127.0.0.1:8085
FIRESTORE_PROJECT=demo-test FIRESTORE_HOST=http://127.0.0.1:8085 npm run dev
```

Send a report, then read it with `FIRESTORE_PROJECT=demo-test FIRESTORE_HOST=http://127.0.0.1:8085 npm run reports`.
