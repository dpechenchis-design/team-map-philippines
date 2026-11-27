// ===== Client view =====
// Read-only map with a slimmed-down popup: client name and the A -> B result,
// no roles, descriptions, fun facts or ask-me-about.

let members = [];
let map;
let markersById = new Map();
let displayPosById = new Map();
let backendError = null;

document.addEventListener("DOMContentLoaded", async () => {
  applyBranding("clientSubtitle");
  initMap();
  bindUI();
  members = await fetchMembers();
  renderMemberList();
  renderAllMarkers();
  Store.subscribe({
    onInsert: row => {
      const m = rowToMember(row);
      if (members.find(x => x.id === m.id)) return;
      members.push(m);
      renderAllMarkers();
      renderMemberList();
    },
    onUpdate: row => {
      const m = rowToMember(row);
      const i = members.findIndex(x => x.id === m.id);
      if (i < 0) return;
      members[i] = m;
      renderAllMarkers();
      renderMemberList();
    },
    onDelete: id => {
      members = members.filter(m => m.id !== id);
      const marker = markersById.get(id);
      if (marker) { map.removeLayer(marker); markersById.delete(id); }
      renderMemberList();
    }
  });
});

function rowToMember(row) {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    clientName: row.client_name || "",
    pointA: row.point_a || "",
    pointB: row.point_b || "",
    region: normalizeRegion(row.region || row.oblast),
    lat: row.lat,
    lng: row.lng,
    color: row.color || COLORS[0],
    photo: row.photo_url
  };
}

// ===== Map =====
function initMap() {
  map = L.map("map", {
    center: MAP_CENTER,
    zoom: MAP_ZOOM,
    minZoom: 4,
    maxZoom: 14,
    zoomControl: false,
    attributionControl: false
  });
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.control.attribution({ position: "bottomright", prefix: false })
    .addAttribution("© OpenStreetMap").addTo(map);

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
    opacity: 0.55,
    className: "basemap-muted"
  }).addTo(map);

  fetch(REGIONS_GEOJSON)
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (!data) return;
      const layer = L.geoJSON(data, {
        style: feat => ({
          color: "#94a3b8",
          weight: 1,
          fillColor: pastelFor(featureName(feat)),
          fillOpacity: 0.85
        }),
        onEachFeature: (feat, lyr) => {
          lyr.bindTooltip(featureName(feat), { sticky: true, className: "oblast-tip", direction: "center" });
          lyr.on("mouseover", () => lyr.setStyle({ weight: 2, color: "#1f2937", fillOpacity: 0.95 }));
          lyr.on("mouseout", () => lyr.setStyle({ weight: 1, color: "#94a3b8", fillOpacity: 0.85 }));
        }
      }).addTo(map);
      try {
        map.invalidateSize();
        map.fitBounds(layer.getBounds(), { padding: [20, 20] });
      } catch (_) {}
    })
    .catch(() => {});
}

function bindUI() {
  document.getElementById("toggleSidebarBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
  });
}

// ===== Marker icon =====
function makeMarkerIcon(photoUrl, name, fallbackColor) {
  const initials = (name || "?").trim().charAt(0).toUpperCase();
  const style = photoUrl
    ? `background-image:url(${photoUrl});background-color:#fff;`
    : `background-color:${fallbackColor};`;
  return L.divIcon({
    className: "",
    html: `<div class="team-marker" style="${style}">${photoUrl ? "" : escapeHtml(initials)}</div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -22]
  });
}

// ===== Members =====
function backendErrorHtml() {
  return '<p><strong>Can’t reach the database.</strong></p>' +
    '<p>The map itself is fine — the member data just isn’t loading. ' +
    'This usually means the Supabase project in <code>config.js</code> is paused, ' +
    'offline, or missing its <code>members</code> table.</p>';
}

async function fetchMembers() {
  try {
    const rows = await Store.list();
    backendError = null;
    return rows.map(rowToMember);
  } catch (err) {
    console.error("Failed to fetch members", err);
    backendError = err;
    return [];
  }
}

function recomputeDisplayPositions() {
  displayPosById.clear();
  const colocated = new Map();
  for (const m of members) {
    const key = `${m.lat.toFixed(2)}_${m.lng.toFixed(2)}`;
    if (!colocated.has(key)) colocated.set(key, []);
    colocated.get(key).push(m);
  }
  for (const group of colocated.values()) {
    if (group.length === 1) {
      displayPosById.set(group[0].id, [group[0].lat, group[0].lng]);
      continue;
    }
    const cx = group[0].lat;
    const cy = group[0].lng;
    const radius = Math.min(0.4, 0.14 + 0.04 * group.length);
    group.forEach((m, i) => {
      const angle = (2 * Math.PI * i) / group.length - Math.PI / 2;
      displayPosById.set(m.id, [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    });
  }
}

function renderAllMarkers() {
  for (const mk of markersById.values()) map.removeLayer(mk);
  markersById.clear();
  recomputeDisplayPositions();
  for (const m of members) addMarkerForMember(m);
}

function addMarkerForMember(member) {
  const pos = displayPosById.get(member.id) || [member.lat, member.lng];
  const marker = L.marker(pos, {
    icon: makeMarkerIcon(member.photo, member.name, member.color)
  }).addTo(map);
  marker.bindPopup(buildClientPopup(member));
  markersById.set(member.id, marker);
}

function buildClientPopup(member) {
  const photo = member.photo
    ? `<div class="pop-photo" style="background-image:url(${escapeAttr(member.photo)})"></div>`
    : "";
  const transformation = (member.pointA || member.pointB)
    ? `
      <div class="pop-transform">
        ${member.pointA ? `<div class="pop-stage"><span class="pop-stage-label">A &middot; Before</span><span class="pop-stage-text">${escapeHtml(member.pointA)}</span></div>` : ""}
        ${member.pointB ? `<div class="pop-stage pop-stage-after"><span class="pop-stage-label">B &middot; After</span><span class="pop-stage-text">${escapeHtml(member.pointB)}</span></div>` : ""}
      </div>
    `
    : "";
  return `
    ${photo}
    <p class="pop-name">${escapeHtml(member.name)}</p>
    <p class="pop-loc">${escapeHtml(member.region)}</p>
    ${member.clientName ? `<div class="pop-row"><strong>Client:</strong> ${escapeHtml(member.clientName)}</div>` : ""}
    ${transformation}
  `;
}

function renderMemberList() {
  const list = document.getElementById("memberList");
  const empty = document.getElementById("emptyState");
  document.getElementById("memberCount").textContent = `(${members.length})`;
  if (members.length === 0) {
    list.innerHTML = "";
    empty.style.display = "";
    empty.classList.toggle("is-error", Boolean(backendError));
    empty.innerHTML = backendError
      ? backendErrorHtml()
      : "<p>No team members on the map yet.</p>";
    return;
  }
  empty.style.display = "none";
  list.innerHTML = members.map(m => {
    const avatarStyle = m.photo
      ? `background-image:url(${escapeAttr(m.photo)});`
      : `background-color:${escapeAttr(m.color)};`;
    const initial = m.photo ? "" : escapeHtml((m.name || "?").charAt(0).toUpperCase());
    return `
      <li class="member-item" data-id="${escapeAttr(m.id)}">
        <div class="member-avatar" style="${avatarStyle}">${initial}</div>
        <div class="member-info">
          <p class="member-name">${escapeHtml(m.name)}</p>
          <p class="member-loc">${escapeHtml(m.clientName || m.region)}</p>
        </div>
      </li>
    `;
  }).join("");

  list.querySelectorAll(".member-item").forEach(el => {
    el.addEventListener("click", () => {
      const id = el.dataset.id;
      const m = members.find(x => x.id === id);
      if (!m) return;
      map.flyTo([m.lat, m.lng], 9, { duration: 0.6 });
      const marker = markersById.get(id);
      if (marker) setTimeout(() => marker.openPopup(), 600);
    });
  });
}
