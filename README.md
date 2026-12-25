# Rent My Home

A phone-first web app (PWA) for renting out your home, or several. The hosts write one guide per home (keys and entrance, internet and Wi-Fi, how to use the TV, ventilation and heating, kitchen, laundry, rubbish, house rules, check-out, emergency contacts, local tips; each with text, photos and short videos) and sends each guest a personal link. The guest opens it on their phone, without an account, and can put it on the home screen; it works without a connection once opened.

Plain JavaScript, no build step for the app itself, published as a Cloudflare Worker (static files plus a few server routes). Data, sign-in and files are in its own Neon project (Postgres, Neon Auth, Data API, Object Storage), separate from Embla Golf. Setup: [docs/neon-setup.md](docs/neon-setup.md).

## How it works

**Hosts** sign in (a code by email) and add homes. Every home can have several hosts: on the **Hosts** tab a host sends each co-host an invite link (valid 7 days, works once). The creator is the owner and the only one who can delete the home or remove hosts. A new home starts with a ready guide of 12 sections, in Swedish or English. The host fills in what fits; empty sections are hidden from guests. Each section has free text (lists, numbered steps, bold, links) and **rows**: short facts with a Copy button, like *Wi-Fi password* or *Key box code*. Rows can be marked **secret**. Each section can also have up to 10 **photos or short videos** (e.g. the remote control or the ventilation panel); photos are shrunk on the phone before upload, videos up to 50 MB. They are stored in a private Neon Object Storage bucket; the app gets short-lived links from its server routes.

**Local tips:** under *Local tips* the host adds recommended places by category (restaurants, cafés, bars, groceries, shops, beaches, walks, activities, children, sights, transport, pharmacy, other), each with a description, distance, opening hours and buttons for booking, calling, map and website.

**Stays:** for every booking the host adds a stay (guest name, arrival, departure, optional personal message). Each stay gets a random guest code like `ABCDE-12345` and a link `…/#/g/ABCDE12345`; **Send** opens the phone's share sheet with a ready message.

**Guests** log in with their guest code; it is their temporary access to that stay. It works from booking until the day after departure; after that the code no longer opens anything. They see check-in and check-out, the address (opens in Maps), the welcome text, all sections and a Call/Text button for the host. **Secret rows** (door codes, passwords) are only shown from the day before arrival (adjustable: 0–7 days) until the day of departure. This is enforced in the database (`guest_guide()` in `db/schema.sql`), not only in the app. Guests can never read the tables; the server route `/api/guide` gives them only the one guide for their code.

**Demo mode:** with `NEON_DATA_API_URL` in `config.js` left empty the app runs without a backend. Homes are saved on the device and guest links open only there. Good for trying it out.

## Setup
1. GitHub: this repository.
2. Neon (database, sign-in, files) and Cloudflare Workers (publishing, server routes): [docs/neon-setup.md](docs/neon-setup.md). Every push to `main` goes live.

Install on a phone: iPhone: Safari → Share → Add to Home Screen. Android: Chrome → Install app.

## Language
Swedish and English (SV / EN in the header). Interface texts are in `src/i18n.js`; the starter guide in `src/templates.js`. A test checks both languages have every text.

## Code
```
index.html            page frame (header, offline bar, #app)
styles.css            look, light and dark mode
config.js             Neon Data API address, Google sign-in on/off, privacy contact (public values only)
sw.js                 service worker: offline support
manifest.webmanifest  name, colours, icons for installing
_headers              response headers for the static files (updates reach installed apps quickly)
wrangler.toml         Cloudflare Worker settings: static files, routes, public settings
src/
  guide.js            guest codes, unlock rules, the guide a guest sees, text formatting (pure functions, tested)
  places.js           recommended places near the home: categories, links (pure functions, tested)
  templates.js        the starter guide (sv/en) and section icons
  media.js            photos and videos: shrinking, checks, showing
  api.js              data: Neon backend and the on-device demo backend, sign-in
  ui.js               screens: host homes, guide editor, stays, co-hosts, guest guide
  i18n.js             Swedish and English texts, date formats
  main.js             start-up, header, install prompt, service worker
server/
  worker.js           the Cloudflare Worker: static files and the routes below
                      /api/auth/*  Neon Auth through the app's own address (first-party login cookie)
                      /api/guide   guest guide by code, with short-lived photo/video links
                      /api/media/* host photo/video upload, links, delete
  core.js             the route logic (tested in Node), cloudflare.js wires it to Neon
vendor/neon.js        Neon client (@neon/neon-js, bundled: npm run vendor)
db/schema.sql         tables, access rules, guest_guide(), co-host invites, delete_my_data()
scripts/              build (copies the app into dist/) and vendor bundling
tests/                unit, server, database rule and browser tests
```

### Running and testing
```
npm run serve       # http://localhost:8080 (the app without the functions)
npm install
npm test            # unit, text and server tests (Node 20+)
npm run test:db     # schema + access rules on a local PostgreSQL (psql, createdb)
npm run test:e2e    # whole app in Chromium, demo mode (needs Playwright)
npm run build && npx wrangler dev   # app + server routes locally (secrets in .dev.vars)
```

## Ideas for later
A cleaning checklist for the host between stays, a booking calendar (iCal import from Airbnb/Booking), a guest book, check-out confirmation, and a Wi-Fi QR code.
