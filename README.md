# KeyBlitz

A touch typing game for ages 9 to 12: 25 stages, five bosses, 15 arcade games, ranks and awards.

## Safe for children

- Nobody needs an account. Player names are picked from a fixed list and can't be typed.
- Without an account, progress is saved only in the player's browser.
- Optional accounts are for parents and guardians only, with the parent's own email. Children's players are saved in them under made-up names, and we never ask a child's age.
- No ads, tracking, chat, purchases or files from other websites. `site/_headers` makes the browser enforce this.

Keep it that way when you change the game, and update `site/privacy.html` if anything here changes.

## Run it

The game is plain HTML, CSS and JavaScript in `site/`, with nothing to install or build:

    python3 -m http.server --directory site

Netlify serves the `site` folder (see `netlify.toml`).

## Parent accounts

Netlify Functions in `netlify/functions/`, with a Netlify Database (`netlify/database/migrations/`). Parents log in with an email and password. The site sends no email, so a one-time recovery code, shown at sign-up, is the way back in after a forgotten password.

Codes by email are built but off. To make every login also need a 6-digit code sent through [Resend](https://resend.com), set both of these in Netlify, under Project configuration > Environment variables, and deploy again:

- `RESEND_API_KEY`: a Resend key with sending access only
- `EMAIL_FROM`: the sender, on a domain verified in Resend, such as `KeyBlitz <codes@example.com>`

Before switching them on, update `site/privacy.html` (it says no email is sent), and give parents a way to correct a mistyped address, or they'll be locked out.

Never put the key in this repository. To try accounts on your own computer (codes are printed, not emailed; add `NO_EMAIL=1` in front for the way it runs now):

    npm install
    node --experimental-strip-types test/serve.mjs

`npm test` checks the account server. Never edit a migration that has already been deployed: add a new one.

## Files

- `site/js/data.js`: stages, words, awards and ranks
- `site/js/art.js`: characters and pictures
- `site/js/store.js`: names, players and saved progress
- `site/js/account.js`: parent log in and syncing
- `site/js/play.js`, `games.js`, `arcade.js`, `tutorial.js`: the games
- `site/js/app.js`: map, profile, locker and the other pages

Fonts are Russo One, Exo 2 and Atkinson Hyperlegible Mono. Their licences are in `site/fonts/`.
