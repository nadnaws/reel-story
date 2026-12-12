# Reel Story
Paste a Letterboxd link, get an Instagram story image.

Deploy on Railway: push this folder to GitHub, create a Railway project from the repo,
add the variable TMDB_KEY (free key from themoviedb.org), then Settings > Networking > Generate Domain.
Local: `TMDB_KEY=yourkey node server.js` then open http://localhost:3000
(Also works on Vercel as-is: the api/ folder uses Vercel's function format.)
