# KeyBlitz

A touch typing game for ages 7 and up: 25 stages, five bosses, 15 arcade games, ranks and awards.

## Safe for children

- Nobody needs an account. Without one, progress is saved only in the player's browser.
- An account is a made-up username, picked from a fixed list, and a password. We never ask for a name, age, birthday or email.
- No ads, tracking, chat, purchases or files from other websites. `site/_headers` makes the browser enforce this.

Keep it that way when you change the game, and update `site/privacy.html` if anything here changes.

## Run it

The game is plain HTML, CSS and JavaScript in `site/`, with nothing to install or build:

    python3 -m http.server --directory site

Netlify serves the `site` folder (see `netlify.toml`).

## Accounts

Netlify Functions in `netlify/functions/`, with a Netlify Database (`netlify/database/migrations/`). Players sign up with a made-up username and a password. The site sends no email, so a one-time recovery code, shown at sign-up, is the way back in after a forgotten password.

Accounts for parents, with an email and a 6-digit code at each log in, are built but closed to new sign-ups. To open them, set both of these in Netlify, under Project configuration > Environment variables, and deploy again:

- `RESEND_API_KEY`: a key from [Resend](https://resend.com) with sending access only
- `EMAIL_FROM`: the sender, on a domain verified in Resend, such as `KeyBlitz <codes@example.com>`

Update `site/privacy.html` first.

Never put the key in this repository. To try accounts on your own computer (codes are printed, not emailed; add `NO_EMAIL=1` in front for the way it runs now):

    npm install
    node --experimental-strip-types test/serve.mjs

`npm test` checks the account server. Never edit a migration that has already been deployed: add a new one.

## Files

- `site/js/data.js`: stages, words, awards and ranks
- `site/js/art.js`: characters and pictures
- `site/js/store.js`: names, players and saved progress
- `site/js/home.js`: the front page and the About page
- `site/js/touch.js`: keys to tap on touch screens. Tapped scores are kept apart from ranks
- `site/js/thumbs.js`: iPhone and iPad keyboard lessons. They are the only course on those devices; the campaign shows on everything else
- `site/js/account.js`: sign up, log in and syncing
- `site/js/play.js`, `games.js`, `arcade.js`, `tutorial.js`: the games
- `site/js/app.js`: map, profile, locker and the other pages

Fonts are Russo One, Exo 2 and Atkinson Hyperlegible Mono. Their licences are in `site/fonts/`.
