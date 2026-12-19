# Setting up the database and sign-in (Supabase)

Rent My Home shares the **Embla Labs Supabase project with Embla Golf** (the free plan allows only two projects per account).
Everything of this app lives apart from Embla Golf:

| | Embla Golf | Rent My Home |
|---|---|---|
| Tables and functions | schema `public` | schema `rentmyhome` |
| Files | — | Storage bucket `rentmyhome-media` (private) |
| Storage rules | — | policies named `rentmyhome media: …` |
| Logins (`auth.users`) | shared | shared |

Without the settings in `config.js` the app runs in demo mode (everything on one device).

## 1. Create the tables
SQL Editor → **New query** → paste all of `supabase/schema.sql` → **Run**. It can be run again safely. It creates the `rentmyhome` schema, its tables and rules, and the private bucket `rentmyhome-media` (photos and videos, max 50 MB a file). It does not touch Embla Golf's tables.

## 2. Make the schema reachable from the app
Project Settings → **Data API** (or API) → **Exposed schemas** → add `rentmyhome` next to `public` → Save.

## 3. Sign-in settings (shared with Embla Golf)
Authentication → **URL Configuration** → **Redirect URLs**: add `https://rentmyhome.pages.dev/**`, `https://*.rentmyhome.pages.dev/**` and, if you add one, your own domain. Leave the Site URL as it is (Embla Golf).

Authentication → **Sign In / Providers** → turn on **Allow anonymous sign-ins**. Guests get a temporary login this way when they open their guide; it lets them see the photos and videos, and stops working the day after departure. Embla Golf never makes anonymous logins, so it is not affected, except as below. Supabase recommends turning on a CAPTCHA (Authentication → Attack Protection) with anonymous sign-ins.

**Recommended, in Embla Golf's database:** Embla Golf creates a player profile for every new login. To keep guest logins out of it, run this once (it changes only that trigger function):
```sql
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous then return new; end if;
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
```

Guest logins pile up over time; clean them out now and then (SQL Editor):
`delete from auth.users where is_anonymous and created_at < now() - interval '60 days';`

Email templates are shared too, so the sign-in email should not name only Embla Golf. Authentication → **Email Templates** → **Magic Link** and **Confirm signup**, for example:

Subject: `Din inloggningskod från Embla Labs / Your Embla Labs sign-in code`
```html
<h2>Embla Labs</h2>
<p>Din kod / Your code:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Eller öppna länken på samma enhet / Or open the link on the same device:<br>
<a href="{{ .ConfirmationURL }}">Logga in / Sign in</a></p>
```

Google sign-in works with the same Google setup as Embla Golf, but Google's consent screen then shows that app's name. Rename it to Embla Labs in Google Cloud (OAuth consent screen) and set `GOOGLE_SIGNIN = true` in `config.js`.

## 4. Connect the app
`config.js` already has the project's URL and publishable key, `DB_SCHEMA = "rentmyhome"` and `MEDIA_BUCKET = "rentmyhome-media"`. The publishable key is meant to be public; the rules in `schema.sql` decide what each user can see. Never put the secret / `service_role` key in the app.

## What the rules do (tested in `tests/db/`)
- A home has one or more hosts. The one who created it is the owner; others join through an invite link (valid 7 days, used once). All hosts can edit the guide and stays; only the owner can delete the home or remove other hosts; a host can leave.
- A host only sees and changes the homes they host. Guest logins can never be hosts.
- Guests cannot read any table. `guest_guide(code)` returns the guide for that one stay; secret rows have no value outside the unlock window, empty sections and rows are left out. Codes stop working the day after the day of departure.
- Photos and videos: hosts of the home can add and delete them; a guest login can view them only after opening a guide for that home, and only until the day after departure.
- Guest codes are made by the database (10 characters, about 8·10¹⁴ possibilities) and cannot be set or changed by the app.
- "Delete my data" removes the user's homes, sections and stays (homes with another host pass to that host). The login is shared with Embla Golf and is kept; deleting the login (e.g. Delete account in Embla Golf) removes everything here too.

## Moving to an own project later
1. New Supabase project → run `supabase/schema.sql`, repeat steps 2–3.
2. Copy the data: `pg_dump --data-only --schema=rentmyhome "<old connection string>" | psql "<new connection string>"`. Logins must exist first: copy the hosts' rows of `auth.users` (or ask hosts to sign in once and re-map ids).
3. Copy the files of the `rentmyhome-media` bucket (e.g. with the Supabase CLI `supabase storage cp -r`).
4. Change `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `config.js`.
