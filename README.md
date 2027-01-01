# Premiere

Make a 1080 × 1920 story from a public Letterboxd review, film, list or profile.

## Guide and feature announcements

New visitors can swipe through three short slides or skip straight to setup. Premiere remembers the visit in browser storage. A saved username or an existing story draft identifies returning visitors from before the guide was added.

For a feature release, replace `highlights` in `diary.js` with the main user-facing changes and increment `edition`. Returning visitors see the latest announcement once, after the welcome animation if enabled. New visitors see only the guide. Leave the edition unchanged for fixes, optimizations and routine deployments.

## Add to Home Screen

Open the HTTPS site and choose **Add to Home Screen** on the welcome screen, under your recent watches or in the editor footer. On Android, confirm the browser’s install prompt or follow the Chrome instructions. On iPhone and iPad, use Safari’s Share menu, choose **Add to Home Screen**, enable **Open as Web App** if offered, and tap **Add**.

Launch Premiere from its icon for the standalone editor. You may need to enter your username again if the installed app has separate browser storage. The service worker saves only the public editor files for offline use. Letterboxd lookups, remote artwork and recent watches need a connection. The downloadable HTML preview links to the online version for installation.

## Recently watched

Enter a public Letterboxd username once. A short Premiere intro plays after the first successful lookup. On later launches, a shorter logo-only intro plays while the diary loads. Both openings draw the sweeping lights locally, including offline and with video autoplay disabled. Tap anywhere to skip, or enable reduced motion to bypass both intros. Opening recent films from the editor skips the intro. Premiere remembers the handle in this browser and loads the latest four public diary entries each time you return. Tap a film to open its review and rating. **Other movie** opens the editor with the link field ready to paste. You can also skip setup.

The history button beside the link field reopens the picker. Tap the username to switch or forget it. The saved username is independent of your story draft. No password or Letterboxd sign-in is needed. If browser storage is blocked, the username lasts only for the current page. The picker requests the public RSS feed through the app server and keeps individual rewatches separate.

## Diary stories

From Recently watched, choose **Last four** for four diary entries in watch order, **Monthly recap** for the latest available month or **Profile** to share your public profile. Last four appears when four dated watches are available. Letterboxd’s circular arrows mark rewatches. Use **Details → Rewatch** to turn it on or off on individual film stories.

For a recap, open **Films** to select a month. The public feed can omit older entries. For full history, import the extracted **diary.csv** from a Letterboxd export. Premiere reads it locally and saves the selected diary data with the draft in this browser. It reuses matching public artwork and substitutes titles where artwork is unavailable. The recap displays up to ten covers with individual ratings and counts watches and rewatches for the selected month.

## Share a review from a phone

1. Copy the review link from Letterboxd and paste it into Premiere. Pasting starts the import. A film link has no personal review or rating.
2. Check the text and stars under Review. Tap the left half of a star for a half point. Tap the same rating again to clear it.
3. Swipe through **Styles** and tap a template. **Spotlight** opens first with your poster, rating and review. **Diary** adds a calendar, a taped poster and a handwritten review with its own font setting. **Ticket** resembles a cinema ticket, and **Spine** turns the poster into a collector’s case with the title, director and year on the binding. Choose a light or dark background under **Styles**. Spotlight, Diary, Prism, Palette, Replay, Fold, Lucent, Jewel, Silver and Ripple split long reviews into numbered stories. Use the arrows to preview each page and share them one at a time. Other styles can shorten or omit a review.
4. Tap **Share story** and select Instagram Stories if offered. Otherwise use **Export** to download a PNG or JPEG, then add it from your photo library. **Copy Letterboxd link** gives you the URL for Instagram’s link sticker. The app never posts automatically.

Tap a section or slide across the floating bar and release to switch sections. With the bar focused, use the arrow keys, Home or End. The editor follows your device’s reduced motion preference. Visual effects stay out of the exported story.

Jewel starts with a sans serif review font. You can change it in **Review** without affecting other styles. In **Styles**, Jewel has its own background tint beneath the reflective disc. Fold turns the selected still into a folded photograph on paper tinted by the scene. Saved Acid stories open in Fold. Lucent refracts the image along the edge of a curved glass panel. Both start with DM Sans and remember your review font separately. See [font licenses](assets/font-licenses.txt). Palette samples the visible colors of your chosen frame, and Ripple mirrors it below the waterline.

## Adjust the poster

Drag the poster directly on the live preview in Spotlight, Diary, Spine, Score or Inset. Pinch to resize it, or hover and drag its bottom-right handle with a mouse. In Cover, drag and pinch to frame the full-screen artwork. Swipe beside a poster to change backdrops. Tap to enlarge the Story.

As you drag, a thin orange line lights up and the poster snaps to the center of each axis. On phones that support browser vibration, you’ll also feel a short tap as the poster snaps into place. Both lines appear when the poster is centered in the Story. Drag past the line to keep moving. The guides fade on release and stay out of exports.

Each gesture is one undo step. Each style remembers its own placement. **Artwork → Adjust** still has the size slider, keyboard controls and reset.

Premiere matches the exact Letterboxd diary entry or film page to its TMDB movie ID. If the ID is missing, Premiere checks the title and available release year. It keeps the Letterboxd poster or leaves artwork blank when it cannot distinguish between matches. For manually entered favorites or lists, add a year in parentheses to distinguish remakes.

## Frame the backdrop

Premiere prioritizes portrait artwork that fills a 1080 × 1920 Story, including posters tagged as language-neutral. Tags can be inaccurate. Smaller portraits stay available without displacing a full-resolution landscape crop. The foreground poster is selected independently.

When TMDB supplies fewer than five backdrops, Premiere adds any curated stills listed for that exact movie ID in `lib/backdrops.js`. These can include a starting crop that you can change with **Frame**. With `FANART_API_KEY` configured, Premiere also checks Fanart.tv in the background for movie stills and language-neutral portrait posters. It checks the movie ID in the response and image paths. The editor compares small previews to skip visually similar additions unless data saver or 2G is active. New results keep the current selection and crop.

The amber dot means a selection is loading. Share and Export wait for the original backdrop and never use strip thumbnails. TMDB loads directly first, then through the same-origin image proxy. Supplemental images use the proxy. If a new backdrop fails to load, the previous selection stays in place. Poster loading can fall back to a smaller TMDB size. Exports stay at 1080 × 1920.

Swipe left or right across a backdrop-based Story, including its enlarged preview, to cycle through stills. With the Story focused you can also use arrow keys. Switching styles crossfades the preview unless reduced motion is enabled.

In **Artwork**, select a backdrop and tap **Frame**. Drag to reposition, pinch or use the slider to zoom, and toggle **Show story** to check the composition. The zoom guide uses the loaded image and the template’s backdrop area to flag crops that need enlarging. Arrow keys move the image when the preview is focused. **Done** saves the crop in the draft. **Reset** centers it. A new backdrop starts centered. The full-size renderer gently sharpens the backdrop before adding text and ratings. Ticket keeps its intentional blur.

## Profile and list stories

Profiles offer Editorial (poster grid) and Marquee (cinematic stills with poster fallbacks). Each displays one username and a circular profile picture. Premiere looks for the profile picture on the public profile and in the diary feed. You can also upload or remove a picture under Artwork. When no picture is available, both templates show the member’s initial. Saved drafts from retired profile templates open in Editorial with the same data.

List links open in Collection, which pairs up to four covers with a numbered selection of up to ten films. Use Films to reorder titles or add years in parentheses, such as Past Lives (2023). If no posters load, the design gives the titles more space. Ranked and Paper remain available under Styles.

## Run the app

Use Node 22 or later. The editor is static HTML, CSS and JavaScript. The Vercel functions under `api/` handle public metadata and artwork. Set `TMDB_KEY` and optionally `FANART_API_KEY` (a [Fanart.tv project key](https://fanart.tv/get-an-api-key/)) in Vercel or in a local, untracked `.env.local` file. Keep both keys server-side. Run `npx vercel dev` from the project root. Preview the deployment over HTTPS for native sharing. No front-end build is required.

For a static preview without the APIs, serve the project root with a static HTTP server. The initial example uses the same Past Lives still and poster that the project imports from TMDB. The standalone HTML preview accepts @cinephile for a four-watch sample diary and includes the Past Lives rating example and a four-poster Collection demo at `#list`. Live imports, remote image lookups and profile artwork require the server functions. Public Letterboxd data may be incomplete. The importer tries the public RSS feed for missing reviews.

The most recent draft, including resized uploads, stays in IndexedDB on the current browser when storage is available. New story replaces it with a blank draft. Undo and redo keep up to 40 recent changes in memory. Import requests send the pasted URL to the app server. Poster lookup sends the first four profile or list titles to the server. Uploaded artwork stays local.

## Tests

Run `npm test` for API, app installation and offline fallback tests. After `npm install`, use `npm run test:render` to exercise all 26 templates, long reviews, history, file generation and the simulated share handler. Native sharing still needs verification in a mobile browser with Instagram installed.

Premiere is independent of Letterboxd Limited. This product uses the TMDB API but is not endorsed or certified by TMDB.
