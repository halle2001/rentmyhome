# Rent My Home

A phone-first web app (PWA) for renting out your home, or several. The hosts write one guide per home (keys and entrance, internet and Wi-Fi, how to use the TV, ventilation and heating, kitchen, laundry, rubbish, house rules, check-out, emergency contacts, local tips; each with text, photos and short videos) and sends each guest a personal link. The guest opens it on their phone, without an account, and can put it on the home screen; it works without a connection once opened.

Same set-up as Embla Golf Games: plain JavaScript, no build step, published on Cloudflare Pages, data in Supabase. It shares Embla Golf's Supabase project, in its own schema `rentmyhome` and bucket `rentmyhome-media`, so it can be moved to an own project later ([how](docs/supabase-setup.md)).

## How it works

**Hosts** sign in (a code by email, or Google) and add homes. Every home can have several hosts: on the **Details** tab a host sends a co-host an invite link (valid 7 days). The creator is the owner and the only one who can delete the home or remove hosts. A new home starts with a ready guide of 12 sections, in Swedish or English. The host fills in what fits; empty sections are hidden from guests. Each section has free text (lists, numbered steps, bold, links) and **rows**: short facts with a Copy button, like *Wi-Fi password* or *Key box code*. Rows can be marked **secret**. Each section can also have up to 10 **photos or short videos** (e.g. the remote control or the ventilation panel); photos are shrunk on the phone before upload, videos up to 50 MB. They are stored in a private Supabase Storage bucket.

**Stays:** for every booking the host adds a stay (guest name, arrival, departure, optional personal message). Each stay gets a random guest code like `ABCDE-12345` and a link `…/#/g/ABCDE12345`; **Send** opens the phone's share sheet with a ready message.

**Guests** log in with their guest code, which gives them a temporary login (Supabase anonymous sign-in) for that stay. It works from booking until the day after departure; after that the code no longer opens anything. They see check-in and check-out, the address (opens in Maps), the welcome text, all sections and a Call/Text button for the host. **Secret rows** (door codes, passwords) are only shown from the day before arrival (adjustable: 0–7 days) until the day of departure. This is enforced in the database (`guest_guide()` in `supabase/schema.sql`), not only in the app. Guests can never read the tables; they only get the one guide for their code.

**Demo mode:** with `SUPABASE_URL` in `config.js` left empty the app runs without Supabase. Homes are saved on the device and guest links open only there. Good for trying it out.

## Setup
1. GitHub: this repository.
2. Database and sign-in: [docs/supabase-setup.md](docs/supabase-setup.md).
3. Publishing: [docs/cloudflare-setup.md](docs/cloudflare-setup.md). Every push to `main` goes live.

Install on a phone: iPhone: Safari → Share → Add to Home Screen. Android: Chrome → Install app.

## Language
Swedish and English (SV / EN in the header). Interface texts are in `src/i18n.js`; the starter guide in `src/templates.js`. A test checks both languages have every text.

## Code
```
index.html            page frame (header, offline bar, #app)
styles.css            look, light and dark mode
config.js             Supabase address and public key, Google sign-in on/off, privacy contact
sw.js                 service worker: offline support
manifest.webmanifest  name, colours, icons for installing
_headers              Cloudflare Pages headers (updates reach installed apps quickly)
src/
  guide.js            guest codes, unlock rules, the guide a guest sees, text formatting (pure functions, tested)
  media.js            photos and videos: shrinking, checks, showing
  templates.js        the starter guide (sv/en) and section icons
  api.js              data: Supabase backend and the on-device demo backend, sign-in
  ui.js               screens: host homes, guide editor, stays, co-hosts, guest guide
  i18n.js             Swedish and English texts, date formats
  main.js             start-up, header, install prompt, service worker
vendor/supabase.js    Supabase client (kept in the repo so the app works offline)
supabase/schema.sql   tables, access rules, storage bucket, guest_guide(), co-host invites, delete_my_account()
tests/                unit tests, database rule tests, browser test of the whole app
```

### Running and testing
```
npm run serve       # http://localhost:8080 (demo mode while config.js is empty)
npm test            # unit and text tests (Node 20+)
npm run test:db     # schema + access rules on a local PostgreSQL (psql, createdb)
npm run test:e2e    # whole app in Chromium, demo mode (needs Playwright)
```

## Ideas for later
A cleaning checklist for the host between stays, a booking calendar (iCal import from Airbnb/Booking), a guest book, check-out confirmation, and a Wi-Fi QR code.
