# Would You Let AI ____?

What you can hand to AI, counted out on a table. By [James Liu](https://jamesliuzx.com).

**[See the tables: jamesliuzx.com/would-you-let-ai](https://jamesliuzx.com/would-you-let-ai)**

[![Would you let AI ____? One of everything in the cupboard, on one table: a sock, a cup of coffee, a mousetrap, an egg.](https://jamesliuzx.com/would-you-let-ai/media/card.jpg)](https://jamesliuzx.com/would-you-let-ai)

One job people hand to AI. One hundred things on a table, one for every try. You
guess, the table answers, and every number leads back to the page of the people
who counted.

## How it works

| Part | What it does | AI? |
|---|---|---|
| `desk/` | Every day it reads 52 feeds, opens the pages people point at, and lists every count it finds. It also checks if a number we published has moved | no |
| `RUNBOOK.md` | Three times a week Claude picks one count and writes one small file about it, in `jobs/` | yes |
| `press/gate.mjs` | Stops anything it cannot prove. Every figure must be in a line that is on the source's page today, word for word | no |
| `press/media.mjs` | Lays the table and makes the page picture, the cards for LinkedIn and X, the clip and the email. Then it counts the things in the finished picture | no |
| `press/run.mjs` | Decides whose day it is, builds the site, publishes it and checks that it is really there | no |
| `studio/` | Where the eggs come from. Props are modelled once in Blender and kept in `props/` as cut-outs | no |

AI chooses and writes. Plain code finds the numbers, checks them, draws them and
publishes them. No image generator is used anywhere.

## Try it

```bash
npm install
npm run check                                   # the tests, then every job
node press/media.mjs run-your-errands           # needs Chrome and ffmpeg
LOCAL=1 node press/build.mjs                    # the site, in dist/, to open anywhere
```

## Make your own

Fork it. Change the question, the name, the address and the days in `config.mjs`. Delete
`jobs/*.json` and `press/ledger.json`, write your first job, and turn on GitHub
Pages with "GitHub Actions" as the source. Please use your own question.

## If something is wrong

[Open an issue](https://github.com/JamesLiuZX/linkedin-operator-notes/issues).
Corrections stay on the page, with the date.

Licences: see `LICENSE.md`.
