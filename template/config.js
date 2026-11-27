// =============================================================
//  Team Map — configuration
//  This is the ONLY file you need to edit.
// =============================================================
window.TEAM_MAP_CONFIG = {
  // --- Branding -----------------------------------------------
  title: "Our Team Map",
  subtitle: "Our team across the Philippines",
  clientSubtitle: "Client view — results across the Philippines",

  // --- Admin ---------------------------------------------------
  // Admin mode reveals Edit / Remove on every pin.
  // Either set `adminPassword` in plain text, or (better, so the
  // password is not readable in this file) put a SHA-256 hex digest
  // in `adminPasswordSha256` and leave `adminPassword` empty.
  //
  //   echo -n "your password" | shasum -a 256
  //
  // NOTE: this gate only hides the admin buttons in the browser.
  // It is not a security boundary — see reference/setup-supabase.md
  // for how to lock writes down on the server instead.
  adminPassword: "change-me",
  adminPasswordSha256: "",

  // --- Backend -------------------------------------------------
  // Leave BOTH empty to run in LOCAL mode: the map works straight
  // away, but entries live only in the browser that added them.
  // Fill them in to share one live map across the whole team.
  supabaseUrl: "",
  supabaseKey: ""
};
