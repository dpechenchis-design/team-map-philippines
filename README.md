# Philippines Team Map — Claude Code skill

An interactive map of the Philippines where every team member drops a pin on
their region with a photo, their role, and the Point A → Point B result they
got for a client. Comes with a separate read-only client view.

Static HTML/CSS/JS — no build step. Works standalone; connect Supabase when
you want one shared live map.

## Install

```bash
git clone https://github.com/dpechenchis-design/team-map-philippines.git \
  ~/.claude/skills/philippines-team-map
```

No git? Use **Code → Download ZIP** on GitHub, unzip it, and rename the
folder to `philippines-team-map` inside `~/.claude/skills/`.

Then in Claude Code, just ask for it:

```text
/philippines-team-map
```

…or say "set up the Philippines team map". Claude will ask where to put it,
what to call it, and what admin password you want, then build and open it.

## Sharing it with someone else

Send the repo link. Everyone who installs it gets their own copy, their own
admin password and their own database — nothing is shared with you, and
nothing points back at your Supabase project.

## What's inside

```
SKILL.md                      instructions Claude follows
README.md                     this file
reference/schema.sql          Supabase table, policies, photo bucket
reference/setup-supabase.md   how to connect your own database
template/                     the map itself, copied into your project
```

## Doing it by hand

If you'd rather not go through Claude:

1. Copy `template/` wherever you want the map.
2. Edit `config.js` — title, admin password, and (optionally) your Supabase
   URL and publishable key.
3. Serve the folder over HTTP: `python3 -m http.server 8765`, then open
   <http://localhost:8765>. It will not work from a `file://` URL.

For a shared map, follow `reference/setup-supabase.md` first.

## Admin password, honestly

The password hides the Edit / Remove buttons from visitors. It is checked in
the browser, so it is not a security boundary — anyone who opens the page can
read the config and talk to the database with the same publishable key. For
an internal team map that is usually fine. If it isn't, the "Locking it down"
section of `reference/setup-supabase.md` explains the alternatives.
