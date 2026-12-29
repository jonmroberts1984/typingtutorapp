# KeyBlitz

A touch typing game for ages 9 to 12: 25 stages, five bosses, 15 arcade games, ranks and awards.

## Safe for children

- No accounts. Player names are picked from a fixed list and can't be typed.
- Progress is saved only in the player's browser. The game sends nothing anywhere.
- No ads, tracking, chat, purchases or files from other websites. `site/_headers` makes the browser enforce this.

Keep it that way when you change the game, and update `site/privacy.html` if anything here changes.

## Run it

The game is plain HTML, CSS and JavaScript in `site/`, with nothing to install or build:

    python3 -m http.server --directory site

Netlify serves the `site` folder (see `netlify.toml`).

## Files

- `site/js/data.js`: stages, words, awards and ranks
- `site/js/art.js`: characters and pictures
- `site/js/store.js`: names, players and saved progress
- `site/js/play.js`, `games.js`, `arcade.js`, `tutorial.js`: the games
- `site/js/app.js`: map, profile, locker and the other pages

Fonts are Russo One, Exo 2 and Atkinson Hyperlegible Mono. Their licences are in `site/fonts/`.
