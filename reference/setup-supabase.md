# Connecting the map to Supabase

Without this the map still works, but every person only sees the pins they
added themselves (local mode). Supabase is what turns it into one shared,
live map. The free tier is enough.

## 1. Create the project

1. Go to <https://supabase.com> and sign in.
2. **New project** → give it a name, pick a region near your team, set a
   database password (Supabase stores it; you won't need it for the map).
3. Wait for provisioning — about a minute.

## 2. Create the table and the photo bucket

1. Open **SQL Editor** in the left sidebar → **New query**.
2. Paste the whole of `reference/schema.sql` and press **Run**.
3. You should see "Success. No rows returned".

That creates the `members` table, its access policies, realtime updates, and
a public `photos` storage bucket.

## 3. Copy the two values into `config.js`

In the Supabase dashboard: **Project Settings → API** (or **API Keys**).

| Supabase field                      | `config.js` field |
| ----------------------------------- | ----------------- |
| Project URL                         | `supabaseUrl`     |
| Publishable key / `anon` public key | `supabaseKey`     |

```js
supabaseUrl: "https://abcdefghijklm.supabase.co",
supabaseKey: "sb_publishable_xxxxxxxxxxxxxxxxxxxx"
```

Use the **publishable / anon** key. Never put the `service_role` or secret
key in `config.js` — that file is served to every visitor.

Reload the page. The yellow "Local mode" banner disappears once the map is
talking to Supabase.

## 4. Check it

- Add yourself on the map, then open the same URL in another browser — the
  pin should be there.
- Leave two tabs open and add a pin in one; the other updates without a
  reload (that's the realtime publication).

## Troubleshooting

**"Can't reach the database."**
The map drew fine but the data didn't load. Usually one of:
- the URL or key in `config.js` has a typo;
- the project is paused (free projects pause after a week of inactivity —
  open the dashboard and resume it);
- `schema.sql` was never run, so there is no `members` table.
Open the browser console; the actual error from Supabase is logged there.

**Photos don't appear.** The `photos` bucket must be public. Check
**Storage → photos → Configuration**, or just re-run `schema.sql`.

## Locking it down

The admin password in `config.js` only hides the Edit / Remove buttons in the
browser. Anyone who reads the page source can see the password and call the
database directly with the publishable key. That is fine for an internal team
map; it is not a security boundary.

If you need the data actually protected, change the policies in
`schema.sql` before running it:

**Read-only public map** — you add everyone yourself from the Supabase table
editor. Keep the `select` policy, drop the `insert`, `update` and `delete`
policies. The "Add yourself" form will then fail with an error, so remove the
button from `index.html` too.

**Real admin accounts** — turn on Supabase Auth, change `to anon,
authenticated` to `to authenticated` on the write policies, and add a login
screen. That is a bigger change than this template covers, but the schema is
already shaped for it.
