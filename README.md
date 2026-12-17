# Premiere

Make a 1080 × 1920 story from a public Letterboxd review, film, list or profile.

## Share a review from a phone

1. Copy the review link from Letterboxd and paste it into Premiere. Pasting starts the import. A film link has no personal review or rating.
2. Check the text and stars under Review. Tap the left half of a star for a half point. Tap the same rating again to clear it.
3. Pick a style. Cinema breaks a long review into numbered stories. Use the arrows to preview each page and share them one at a time. Other styles can shorten or omit a review.
4. Tap **Share story** and select Instagram Stories if offered. Otherwise use **Export** to download a PNG or JPEG, then add it from your photo library. **Copy Letterboxd link** gives you the URL for Instagram’s link sticker. The app never posts automatically.

## Run the app

Use Node 22 or later. The editor is static HTML, CSS and JavaScript. Two Vercel functions under `api/` handle public metadata and artwork. Set `TMDB_KEY` in Vercel or in a local, untracked `.env.local` file. Run `npx vercel dev` from the project root. Preview the deployment over HTTPS for native sharing. No front-end build is required.

For a static preview without the APIs, serve the project root with a static HTTP server. The initial example uses the same Past Lives still and poster that the project imports from TMDB. The standalone HTML preview has these images embedded for offline editing. Live imports, remote image lookups and profile artwork require the server functions. Public Letterboxd data may be incomplete. The importer tries the public RSS feed for missing reviews.

The most recent draft, including resized uploads, stays in IndexedDB on the current browser when storage is available. New story replaces it with a blank draft. Undo and redo keep up to 40 recent changes in memory. Import requests send the pasted URL to the app server. Looking up profile favorites sends their titles to the server. Uploaded artwork stays local.

## Tests

Run `npm test` for API tests with fixtures. After `npm install`, use `npm run test:render` to exercise the 17 templates, long reviews, history, file generation and the simulated share handler. Native sharing still needs verification in a mobile browser with Instagram installed.

Premiere is independent of Letterboxd Limited. This product uses the TMDB API but is not endorsed or certified by TMDB.
