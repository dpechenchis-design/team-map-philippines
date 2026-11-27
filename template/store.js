// ===== Data layer =====
// Two interchangeable backends behind one small API:
//   "supabase" — one shared live map for the whole team (config.js filled in)
//   "local"    — localStorage only, so the map works with zero setup
//
// Rows use the database column names (snake_case) in both modes.

const Store = (() => {
  const useSupabase = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseKey);
  const LOCAL_KEY = "team-map-local-members";
  let sb = null;

  // If config.js points at Supabase but the library never loaded (offline, CDN
  // blocked), keep the page alive: the map still draws and the member list
  // shows the backend error instead of a blank script failure.
  let loadError = null;
  if (useSupabase) {
    if (window.supabase && window.supabase.createClient) {
      sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
    } else {
      loadError = new Error("supabase-js did not load, but config.js points at a Supabase project");
      console.error(loadError.message);
    }
  }

  // ---------- local backend ----------
  function localRead() {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }
  function localWrite(rows) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(rows));
    } catch (err) {
      throw new Error(
        "This browser's local storage is full. Remove a photo-heavy entry, " +
        "or connect a Supabase project in config.js."
      );
    }
  }
  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  const local = {
    async list() {
      return localRead().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    },
    async insert(row) {
      const rows = localRead();
      const full = Object.assign({}, row, {
        id: cryptoRandomId(),
        created_at: new Date().toISOString()
      });
      rows.push(full);
      localWrite(rows);
      return full;
    },
    async update(id, patch) {
      const rows = localRead();
      const i = rows.findIndex(r => r.id === id);
      if (i < 0) throw new Error("Entry not found");
      rows[i] = Object.assign({}, rows[i], patch);
      localWrite(rows);
      return rows[i];
    },
    async remove(id) {
      localWrite(localRead().filter(r => r.id !== id));
    },
    async uploadPhoto(blob) {
      return blobToDataUrl(blob);
    },
    subscribe() { /* single browser, nothing to sync */ }
  };

  // ---------- supabase backend ----------
  const remote = {
    async list() {
      const { data, error } = await sb
        .from("members")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    async insert(row) {
      const { data, error } = await sb.from("members").insert(row).select().single();
      if (error) throw error;
      return data;
    },
    async update(id, patch) {
      const { data, error } = await sb
        .from("members").update(patch).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    async remove(id) {
      const { error } = await sb.from("members").delete().eq("id", id);
      if (error) throw error;
    },
    async uploadPhoto(blob) {
      const filename = `${Date.now()}-${cryptoRandomId().slice(0, 8)}.jpg`;
      const { error } = await sb.storage.from("photos").upload(filename, blob, {
        contentType: "image/jpeg",
        cacheControl: "3600"
      });
      if (error) throw error;
      return sb.storage.from("photos").getPublicUrl(filename).data.publicUrl;
    },
    subscribe(handlers) {
      sb.channel("members-changes")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "members" },
          p => handlers.onInsert && handlers.onInsert(p.new))
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "members" },
          p => handlers.onUpdate && handlers.onUpdate(p.new))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "members" },
          p => handlers.onDelete && handlers.onDelete(p.old && p.old.id))
        .subscribe();
    }
  };

  const broken = {
    async list() { throw loadError; },
    async insert() { throw loadError; },
    async update() { throw loadError; },
    async remove() { throw loadError; },
    async uploadPhoto() { throw loadError; },
    subscribe() {}
  };

  const impl = loadError ? broken : (useSupabase ? remote : local);

  return {
    mode: useSupabase ? "supabase" : "local",
    list: (...a) => impl.list(...a),
    insert: (...a) => impl.insert(...a),
    update: (...a) => impl.update(...a),
    remove: (...a) => impl.remove(...a),
    uploadPhoto: (...a) => impl.uploadPhoto(...a),
    subscribe: (...a) => impl.subscribe(...a)
  };
})();

// ===== Admin gate =====
// Hides the Edit / Remove controls from casual visitors. Everything here runs
// in the browser, so treat it as a lock on the UI, not on the data.
const ADMIN_KEY = "team-map-admin";

function isAdmin() {
  return localStorage.getItem(ADMIN_KEY) === "1";
}

async function sha256Hex(text) {
  if (!(window.crypto && crypto.subtle)) return null;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function checkAdminPassword(entered) {
  const wantHash = (CONFIG.adminPasswordSha256 || "").trim().toLowerCase();
  if (wantHash) {
    const got = await sha256Hex(entered);
    if (!got) {
      alert("This browser cannot hash the password (crypto.subtle needs https or localhost).");
      return false;
    }
    return got === wantHash;
  }
  return entered === CONFIG.adminPassword;
}
