# Setting up the database and sign-in (Supabase)

Without this the app runs in demo mode (everything on one device). These steps turn on real accounts and guest links.

## 1. Create the project
1. Sign in at [supabase.com](https://supabase.com) (free plan; the free plan allows two active projects).
2. **New project** → name `rent-my-home`, a strong database password (save it), region **North EU (Stockholm)** or **Central EU (Frankfurt)**.

## 2. Create the tables and the file storage
SQL Editor → **New query** → paste all of `supabase/schema.sql` → **Run**. It can be run again safely after changes. It also creates the private Storage bucket `media` (photos and videos, max 50 MB a file) and its access rules.

## 3. Sign-in settings
Authentication → **URL Configuration**
- Site URL: the app's address, e.g. `https://rentmyhome.pages.dev/`
- Redirect URLs: add `https://rentmyhome.pages.dev/**`, `https://*.rentmyhome.pages.dev/**` (preview versions), your own domain if you add one, and `http://localhost:8080/**` for local testing.

Authentication → **Email Templates** → **Magic Link** (and **Confirm signup**): show the code as well as the link, because an app on the iPhone home screen cannot receive the link:

Subject: `Din kod till Rent My Home / Your Rent My Home code`
```html
<h2>Rent My Home</h2>
<p>Din kod / Your code:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Eller öppna länken på samma enhet / Or open the link on the same device:<br>
<a href="{{ .ConfirmationURL }}">Logga in / Sign in</a></p>
```

Authentication → **Sign In / Providers** → turn on **Allow anonymous sign-ins**. Guests get a temporary login this way when they open their guide; it is what lets them see the photos and videos, and it stops working the day after departure. Supabase recommends turning on a CAPTCHA (Authentication → Attack Protection) when anonymous sign-ins are on. Anonymous logins pile up over time; they can be cleaned out now and then with `delete from auth.users where is_anonymous and created_at < now() - interval '60 days';` in the SQL Editor.

Google sign-in (optional): Authentication → **Providers** → Google, with a Google Cloud OAuth client (same steps as for Embla Golf). Then set `GOOGLE_SIGNIN = true` in `config.js`.

## 4. Connect the app
Project Settings → **API Keys** → copy the **Project URL** and the **publishable** (anon) key into `config.js`. That key is meant to be public; the rules in `schema.sql` decide what each user can see. Never put the secret / `service_role` key in the app.

Set `PRIVACY_CONTACT` in `config.js` to the address people can write to about their data.

## 5. Before many hosts sign up
Supabase's built-in email sender only allows a few emails per hour. Connect your own sender under Authentication → **SMTP Settings**, e.g. [Resend](https://resend.com).

## What the rules do (tested in `tests/db/`)
- A home has one or more hosts. The one who created it is the owner; others join through an invite link (valid 7 days, used once). All hosts can edit the guide and stays; only the owner can delete the home or remove other hosts; a host can leave.
- A host only sees and changes the homes they host.
- Photos and videos: hosts of the home can add and delete them; a guest login can view them only after opening a guide for that home, and only until the day after departure.
- Guests (not signed in) cannot read any table. `guest_guide(code)` returns the guide for that one stay; secret rows have no value outside the unlock window, empty sections and rows are left out.
- Guest codes are made by the database (10 characters, about 8·10¹⁴ possibilities) and cannot be set or changed by the app.
- Guest codes stop working the day after the day of departure.
- Delete account removes the login. Owned homes pass to another host if there is one, otherwise they are deleted with their sections, stays and files.
