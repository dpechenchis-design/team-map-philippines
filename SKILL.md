---
name: philippines-team-map
description: Sets up an interactive team map of the Philippines — a static web page where everyone drops a pin on their region with a photo, role, and the Point A → Point B result they got for a client, plus a separate read-only client view. Use when the user wants a team map, a "where is everybody" map, a staff or contributor map of the Philippines, a Philippines map with pins or photos, or asks to install / set up / deploy this map, set its admin password, connect it to Supabase, or rebrand it. Also triggers on: карта Філіппін, карта команди, team map, Philippines map, pin map, map of our team.
---

# Philippines Team Map

Scaffolds a working copy of the map into a folder the user picks, sets their
own admin password, and optionally connects it to their own Supabase project.

Everything is a static page — HTML, CSS and two script files. No build step,
no npm install, no server-side code.

## What the user gets

- `index.html` — the team map: 18 Philippine administrative regions as
  pastel polygons, a hub-city label on each, a pin per person with their
  photo, and an "Add yourself" form.
- `clients.html` — a read-only view of the same data showing only the client
  name and the Point A → Point B result. Safe to send to a client.
- Admin mode behind a password, which reveals Edit / Remove on every pin.
- Two backends: **local** (works instantly, data lives in one browser) and
  **Supabase** (one shared live map, realtime updates, photo uploads).

## Steps

Work through these in order. Ask the questions as one batch where you can —
don't make the user answer five prompts in a row.

### 1. Pick the folder

Ask where the map should go; default to `./philippines-team-map` in the
current directory. Create it and copy **everything** from this skill's
`template/` directory into it, flat:

```
index.html  clients.html  styles.css
config.js   shared.js     store.js   app.js   clients.js
philippines-regions.json
```

Also copy `template/launch.json` to `.claude/launch.json` inside the new
folder, so the map can be previewed with the dev-server tooling.

### 2. Branding

Ask for the map title and subtitle. Defaults: "Our Team Map" / "Our team
across the Philippines". Write them into `config.js` (`title`, `subtitle`,
`clientSubtitle`). The pages read these at load, so there is no need to edit
any HTML.

### 3. Admin password

Ask the user for the admin password they want. **Do not store it in plain
text.** Compute its SHA-256 digest and write that into
`adminPasswordSha256`, leaving `adminPassword` empty:

```bash
printf %s 'their password' | shasum -a 256
```

Take the first field of the output (the 64 hex characters, no filename).

Then tell them plainly, once: this hides the Edit / Remove buttons from
visitors, it does not protect the data. Anyone who can open the page can
also talk to the database with the publishable key. `reference/setup-supabase.md`
has the section on locking it down for real.

Note that `crypto.subtle` — and so the hashed password — only works over
`https://` or on `localhost`. Opening `index.html` as a `file://` URL will
not unlock admin mode.

### 4. Backend

Ask whether they want to start in local mode or connect Supabase now.

- **Local mode** — leave `supabaseUrl` and `supabaseKey` empty. The map
  works immediately; a yellow banner tells the user entries stay in their
  browser. Good for a first look.
- **Supabase** — walk them through `reference/setup-supabase.md`: create the
  project, run `reference/schema.sql` in the SQL editor, then paste the
  Project URL and the **publishable / anon** key into `config.js`. Never the
  `service_role` key.

Supabase is the only way to get a shared map, so if they said "the whole
team should see it", they need it.

### 5. Run it and check

Start a static server on the folder and open `index.html` — use the
dev-server/preview tooling rather than a raw `python3 -m http.server` in a
foreground shell. Then confirm, yourself, before reporting back:

- the 18 regions render in pastel with city labels;
- "Add yourself" places a pin and the person appears in the sidebar;
- `clients.html` shows the same pin with the Client / Point A / Point B
  fields and none of the personal ones;
- in Supabase mode, a reload still shows the entry.

Open the page over `http://localhost`, never `file://` — `fetch()` of the
GeoJSON and `crypto.subtle` both need a real origin.

### 6. Deploying (only if asked)

It is a folder of static files, so anything works: Vercel, Netlify, GitHub
Pages, Cloudflare Pages. `vercel deploy` from the folder needs no config.
Remind them `config.js` ships to the browser — it must only ever contain the
publishable key.

## Notes for changing it later

- **Regions** live in `shared.js` (`REGIONS`: display name, hub city,
  coordinates) and in `philippines-regions.json` (the polygons, keyed by the
  same display name in `properties.name`). Change both together.
- **Form fields** need three edits: the input in `index.html`, the row
  built in `onSubmit()` in `app.js`, and a column in `schema.sql`.
- **A different country** — swap `philippines-regions.json` for that
  country's admin-1 GeoJSON, rewrite `REGIONS`, and update `MAP_CENTER`,
  `MAP_ZOOM` and `DEFAULT_REGION` in `shared.js`. Nothing else is
  Philippines-specific.
- `normalizeRegion()` in `shared.js` already maps bare names ("Central
  Visayas", "Region VII", "Cebu City") onto the canonical region name, so
  rows typed by hand in the Supabase table editor still land correctly.

## Data source

Region boundaries come from the
[philippines-json-maps](https://github.com/faeldon/philippines-json-maps)
project (PSA administrative boundaries, low-res), reduced to `name` + `psgc`
properties. 18 regions, including the Negros Island Region. Basemap tiles
are OpenStreetMap.
