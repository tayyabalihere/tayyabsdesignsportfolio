# Running the portfolio

Use Node.js 24 or later. Run `npm run server` and `npm run dev` for local development. The website stays at http://127.0.0.1:5173; the API listens on loopback port 5000.

The first API start creates an administrator password in [.local/admin-password.txt](.local/admin-password.txt). Open that local file and use the password at `/admin`. The website never ships that password or its hash to visitors. A configured `ADMIN_PASSWORD` environment variable overrides the generated local password; use at least 14 characters. Do not use the old demo passwords.

## Portfolio changes and inquiries

- **Admin → Project Briefs:** submitted briefs, reference numbers, real attachments and email reply links. Attachments require an authenticated administrator session to download. No automatic email delivery is claimed.
- **Admin → Projects / Brands / Settings:** changes are saved on the server before the editor announces success. New visitors and other devices read the same data. Conflicting changes from another session require a refresh.
- **Admin → Settings → Import earlier browser edits:** explicitly migrate older localStorage edits if needed. Browser data is retained until you choose to import it; visiting the public website cannot overwrite server content.
- **Consultation:** enter your real booking link in Settings. Without one, the consultation button opens an inquiry instead of a generic Calendly homepage.
- **Website URL:** enter the final HTTPS domain in Settings or set `SITE_URL` in the server environment. This controls sitemap URLs, canonical links and social previews.

Briefs accept up to six PNG, JPEG, WebP or PDF files, up to 10 MB each. Submission succeeds only after both the brief and attachments are saved. A request reference prevents duplicates when retrying the same submission.

## Production

Run `npm run build`, then `npm start`. Host the **Node application**, rather than uploading only `dist/`: authentication, contact forms, shared CMS content, sitemap and rendered sharing metadata need the API server.

Copy `.env.example` to `.env` for server settings. On the HTTPS host set `NODE_ENV=production`, `COOKIE_SECURE=true` and the final `SITE_URL`. Set `HOST=0.0.0.0` only when the hosting platform needs it. If your own reverse proxy terminates HTTPS, configure `TRUST_PROXY=1`; keep its public origin the same as the website. Admin sessions expire after eight hours and are invalidated when the server restarts.

Keep these directories on persistent storage and include them in backups:

- `.local/portfolio.json`: shared portfolio content and revision.
- `.local/inquiries/`: submitted briefs and private attachments.
- `.local/admin.json`: generated password hash, when not using `ADMIN_PASSWORD`.
- `db/database.json`: existing collections, products and categories.
- `public/uploads/`: portfolio images.

Do not publish `.local/`, `.env` or `db/`. Both the production server and development server prevent access to these through website URLs.

The production server serves gzip/Brotli versions of hashed JS/CSS assets, compresses larger JSON/HTML responses and caches hashed assets. Lighthouse field scores depend on the final host and network; build compression sizes are not a Lighthouse score.

## Checks and defaults

`npm test` covers authentication, permissions, origin checks, durable CMS saves, conflicts, uploads, private downloads, rate limiting, duplicate requests, compression and SEO. Tests use isolated temporary data; they do not edit the live portfolio or inbox.

`npm run seed:export` regenerates `server/portfolio-defaults.json` from source defaults. It does not replace existing live server content. Use the admin UI for live edits.
