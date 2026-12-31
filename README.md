# KeyBlitz

A touch typing game for ages 7 and up: 25 stages, five bosses, 15 arcade games, ranks and awards.

## Safe for children

- Nobody needs an account. Without one, progress is saved only in the player's browser.
- An account is a username, an email (a parent's for under 13) and a password. We never ask for a real name, age or birthday, and players can't see each other.
- No ads, tracking, chat, purchases or files from other websites. `site/_headers` makes the browser enforce this.

Keep it that way when you change the game, and update `site/privacy.html` if anything here changes.

## Run it

The game is plain HTML, CSS and JavaScript in `site/`, with nothing to install or build:

    python3 -m http.server --directory site

Netlify serves the `site` folder (see `netlify.toml`).

## Accounts

Netlify Functions in `netlify/functions/`, with a Netlify Database (`netlify/database/migrations/`). Players sign up with a username, an email and a password, and log in with either the username or the email. They can type their own username or take a suggestion; `netlify/functions/lib/names.mjs` decides what's allowed. Up to five accounts can share an email, for a family.

The site sends no email yet, so addresses are taken as typed, and a one-time recovery code, shown at sign-up, is the way back in after a forgotten password. Checking new addresses with a 6-digit code, and getting a username or password back by email, are built but off. To turn them on, set both of these in Netlify, under Project configuration > Environment variables, and deploy again:

- `RESEND_API_KEY`: a key from [Resend](https://resend.com) with sending access only
- `EMAIL_FROM`: the sender, on a domain verified in Resend, such as `KeyBlitz <codes@example.com>`

Update `site/privacy.html` first. `accounts.email_checked_at` is empty for addresses that were never checked.

Never put the key in this repository. To try accounts on your own computer (codes are printed, not emailed; add `NO_EMAIL=1` in front for the way it runs now):

    npm install
    node --experimental-strip-types test/serve.mjs

`npm test` checks the account server. Never edit a migration that has already been deployed: add a new one.

## Admin

One account can use admin commands (god mode, any level, every character and so on). Sign up on the site first, then set `ADMIN_USERNAME` to that account's username in Netlify and deploy again. The server tells the page who the admin is, and nobody else can sign up with that name. The game commands change only what the admin sees on their own screen, and runs with god mode or a changed speed don't count.

`/accounts` lists usernames and dates, makes a new recovery code for a player who lost theirs, or deletes an account. Each change asks for the admin's own password. It never shows progress or passwords. Use a long password for the admin account that isn't used anywhere else.

This code is public, so never add a command that touches other accounts without checking for the admin in `netlify/functions/`.

## Files

- `site/js/data.js`: stages, words, awards and ranks
- `site/js/art.js`: characters and pictures
- `site/js/store.js`: names, players and saved progress
- `site/js/home.js`: the front page and the About page
- `site/js/touch.js`: keys to tap on touch screens. Tapped scores are kept apart from ranks
- `site/js/thumbs.js`: iPhone and iPad keyboard lessons. They are the only course on those devices; the campaign shows on everything else
- `site/js/account.js`: sign up, log in and syncing
- `site/js/admin.js`: the admin commands
- `site/js/manage.js`: the admin's list of accounts
- `site/js/play.js`, `games.js`, `arcade.js`, `tutorial.js`: the games
- `site/js/app.js`: map, profile, locker and the other pages

Fonts are Russo One, Exo 2 and Atkinson Hyperlegible Mono. Their licences are in `site/fonts/`.
