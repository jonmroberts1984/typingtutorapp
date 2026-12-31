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

There are four roles: player, helper, admin and owner. The owner is the account named in `ADMIN_USERNAME`: sign up on the site first, then set that in Netlify and deploy again. Nobody else can sign up with that name, and nobody else can change that account. Everyone else's role is kept in the database and changed on the Admin page.

- Helpers see usernames and dates, and can make recovery codes, rename, log out and pause players.
- Admins also see emails and a summary of progress, and can change emails, delete accounts, change roles, close sign-up, set the home page notice and read the activity log.
- Only the owner can change another admin.

The rules live in `netlify/functions/lib/admin.mts`, which checks the role in the database on every call. The page only hides buttons. Changes, and looking at an email, need the password again every 15 minutes, and are written to `admin_log`, which holds no names or emails. If what staff can see changes, update `site/privacy.html`.

## Files

- `site/js/data.js`: stages, words, awards and ranks
- `site/js/art.js`: characters and pictures
- `site/js/store.js`: names, players and saved progress
- `site/js/home.js`: the front page and the About page
- `site/js/daily.js`: the daily challenge, and the charts of speed and accuracy
- `site/js/touch.js`: keys to tap on touch screens. Tapped scores are kept apart from ranks
- `site/js/thumbs.js`: iPhone and iPad keyboard lessons. They are the only course on those devices; the campaign shows on everything else
- `site/js/account.js`: sign up, log in and syncing
- `site/js/manage.js`: the Admin page
- `site/js/play.js`, `games.js`, `arcade.js`, `tutorial.js`: the games
- `site/js/app.js`: map, profile, locker and the other pages

Fonts are Russo One, Exo 2 and Atkinson Hyperlegible Mono. Their licences are in `site/fonts/`.
