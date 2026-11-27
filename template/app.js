// ===== Team view =====

let members = [];
let map;
let markersById = new Map();
let pendingMarker = null;        // draggable marker shown while filling the form
let pendingPhotoBlob = null;     // resized photo Blob to upload
let pendingPhotoPreviewUrl = null;
let editingMemberId = null;      // when set, submit runs UPDATE instead of INSERT
let displayPosById = new Map();  // member.id -> [lat, lng] after de-overlap
let backendError = null;

// ===== Init =====
document.addEventListener("DOMContentLoaded", async () => {
  applyBranding("subtitle");
  showModeNote();
  initMap();
  populateRegionSelect();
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
    onDelete: id => removeMemberFromState(id)
  });
});

function showModeNote() {
  if (Store.mode !== "local") return;
  const note = document.getElementById("modeNote");
  if (!note) return;
  note.hidden = false;
  // The topbar floats over the map, so sit the note right underneath it
  // whatever height it wraps to.
  const place = () => {
    const bar = document.querySelector(".topbar");
    if (bar) note.style.top = `${bar.getBoundingClientRect().bottom + 8}px`;
  };
  place();
  window.addEventListener("resize", place);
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

  // Subtle, desaturated basemap as a backdrop for the surrounding seas
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
    opacity: 0.55,
    className: "basemap-muted"
  }).addTo(map);

  // Paint the regions with pastel fills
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
          const name = featureName(feat);
          lyr.bindTooltip(name, { sticky: true, className: "oblast-tip", direction: "center" });
          lyr.on("mouseover", () => lyr.setStyle({ weight: 2, color: "#1f2937", fillOpacity: 0.95 }));
          lyr.on("mouseout", () => lyr.setStyle({ weight: 1, color: "#94a3b8", fillOpacity: 0.85 }));
          lyr.on("click", e => {
            const select = document.getElementById("regionSelect");
            const matched = Array.from(select.options).find(o => o.value === name);
            if (!matched) return;
            if (document.getElementById("formPanel").hidden) openForm();
            select.value = name;
            placePendingMarkerForRegion(name);
            if (e.latlng && pendingMarker) pendingMarker.setLatLng(e.latlng);
          });
        }
      }).addTo(map);
      // The map container can still be 0x0 when this resolves; without a size
      // Leaflet resolves fitBounds to maxZoom and the country falls off screen.
      try {
        map.invalidateSize();
        map.fitBounds(layer.getBounds(), { padding: [20, 20] });
      } catch (_) {}
    })
    .catch(() => {});

  addCityLabels();
}

function addCityLabels() {
  const seen = new Set();
  for (const r of REGIONS) {
    if (seen.has(r.short)) continue;
    seen.add(r.short);
    L.marker([r.lat, r.lng], {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="city-label"><span class="city-dot"></span><span class="city-name">${escapeHtml(r.short)}</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      }),
      zIndexOffset: -500
    }).addTo(map);
  }
}

// ===== Region select =====
function populateRegionSelect() {
  const sel = document.getElementById("regionSelect");
  sel.innerHTML = REGIONS.map(
    r => `<option value="${escapeAttr(r.name)}">${escapeHtml(r.name)}</option>`
  ).join("");
  sel.value = DEFAULT_REGION;
}

// ===== UI bindings =====
function bindUI() {
  document.getElementById("openFormBtn").addEventListener("click", openForm);
  document.getElementById("closeFormBtn").addEventListener("click", closeForm);
  document.getElementById("toggleSidebarBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
  });
  const adminBtn = document.getElementById("adminBadge");
  if (adminBtn) adminBtn.addEventListener("click", openAdminLogin);
  updateAdminBadge();

  document.getElementById("regionSelect").addEventListener("change", e => {
    placePendingMarkerForRegion(e.target.value);
  });

  // Photo upload
  const photoBtn = document.getElementById("photoBtn");
  const photoInput = document.getElementById("photoInput");
  const photoPreview = document.getElementById("photoPreview");
  const photoClearBtn = document.getElementById("photoClearBtn");

  photoBtn.addEventListener("click", () => photoInput.click());
  photoInput.addEventListener("change", async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const blob = await resizeImageToBlob(file, 320);
      pendingPhotoBlob = blob;
      if (pendingPhotoPreviewUrl && pendingPhotoPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(pendingPhotoPreviewUrl);
      }
      pendingPhotoPreviewUrl = URL.createObjectURL(blob);
      photoPreview.style.backgroundImage = `url(${pendingPhotoPreviewUrl})`;
      photoPreview.classList.add("has-image");
      photoClearBtn.hidden = false;
      if (pendingMarker) updatePendingMarkerIcon();
    } catch (err) {
      console.error("Image processing failed", err);
      alert("Could not process the photo.");
    }
  });
  photoClearBtn.addEventListener("click", () => {
    pendingPhotoBlob = null;
    if (pendingPhotoPreviewUrl && pendingPhotoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(pendingPhotoPreviewUrl);
    }
    pendingPhotoPreviewUrl = null;
    photoPreview.style.backgroundImage = "";
    photoPreview.classList.remove("has-image");
    photoClearBtn.hidden = true;
    photoInput.value = "";
    if (pendingMarker) updatePendingMarkerIcon();
  });

  document.getElementById("memberForm").addEventListener("submit", onSubmit);
}

// ===== Form open/close =====
function openForm() {
  resetForm();
  document.getElementById("formPanel").hidden = false;
  placePendingMarkerForRegion(document.getElementById("regionSelect").value);
}

function closeForm() {
  document.getElementById("formPanel").hidden = true;
  removePendingMarker();
  resetForm();
}

function resetForm() {
  document.getElementById("memberForm").reset();
  document.getElementById("regionSelect").value = DEFAULT_REGION;
  pendingPhotoBlob = null;
  if (pendingPhotoPreviewUrl && pendingPhotoPreviewUrl.startsWith("blob:")) {
    URL.revokeObjectURL(pendingPhotoPreviewUrl);
  }
  pendingPhotoPreviewUrl = null;
  document.getElementById("photoPreview").style.backgroundImage = "";
  document.getElementById("photoPreview").classList.remove("has-image");
  document.getElementById("photoClearBtn").hidden = true;
  editingMemberId = null;
  document.querySelector(".form-header h2").textContent = "Add yourself to the map";
  document.getElementById("submitBtn").textContent = "Add to map";
}

// Open the form pre-filled with a member's data (admin edit mode)
window.editMember = function (id) {
  if (!isAdmin()) return;
  const m = members.find(x => x.id === id);
  if (!m) return;
  resetForm();
  editingMemberId = id;
  document.getElementById("formPanel").hidden = false;
  document.querySelector(".form-header h2").textContent = "Edit member";
  document.getElementById("submitBtn").textContent = "Save changes";

  document.getElementById("regionSelect").value = m.region;
  document.getElementById("nameInput").value = m.name;
  document.getElementById("roleInput").value = m.role;
  document.getElementById("descInput").value = m.description || "";
  document.getElementById("funFactInput").value = m.funFact || "";
  document.getElementById("askInput").value = m.askAbout || "";
  document.getElementById("clientInput").value = m.clientName || "";
  document.getElementById("pointAInput").value = m.pointA || "";
  document.getElementById("pointBInput").value = m.pointB || "";

  if (m.photo) {
    const preview = document.getElementById("photoPreview");
    preview.style.backgroundImage = `url(${m.photo})`;
    preview.classList.add("has-image");
    document.getElementById("photoClearBtn").hidden = false;
    pendingPhotoPreviewUrl = m.photo; // stored URL, nothing to revoke
  }

  // Place the draggable pin at the saved (not display-offset) location
  if (pendingMarker) { map.removeLayer(pendingMarker); pendingMarker = null; }
  pendingMarker = L.marker([m.lat, m.lng], {
    draggable: true,
    icon: makeMarkerIcon(m.photo, m.name, m.color || "#2563eb")
  }).addTo(map);
  map.flyTo([m.lat, m.lng], 9, { duration: 0.6 });
};

// ===== Admin unlock =====
async function openAdminLogin() {
  if (isAdmin()) {
    if (confirm("Exit admin mode?")) {
      localStorage.removeItem(ADMIN_KEY);
      renderAllMarkers();
      renderMemberList();
      updateAdminBadge();
    }
    return;
  }
  const pw = prompt("Enter admin password:");
  if (pw === null) return;
  if (await checkAdminPassword(pw)) {
    localStorage.setItem(ADMIN_KEY, "1");
    renderAllMarkers();
    renderMemberList();
    updateAdminBadge();
  } else {
    alert("Wrong password.");
  }
}

function updateAdminBadge() {
  const badge = document.getElementById("adminBadge");
  if (!badge) return;
  badge.textContent = isAdmin() ? "Admin ✓" : "Admin";
  badge.classList.toggle("active", isAdmin());
}

// ===== Pending (draggable) marker =====
function placePendingMarkerForRegion(regionName) {
  const r = regionByName(regionName);
  if (!r) return;
  const latlng = [r.lat, r.lng];
  if (!pendingMarker) {
    pendingMarker = L.marker(latlng, {
      draggable: true,
      icon: makeMarkerIcon(pendingPhotoPreviewUrl, "?", "#2563eb")
    }).addTo(map);
  } else {
    pendingMarker.setLatLng(latlng);
  }
  map.flyTo(latlng, 8, { duration: 0.6 });
}

function updatePendingMarkerIcon() {
  if (!pendingMarker) return;
  const name = document.getElementById("nameInput").value.trim() || "?";
  pendingMarker.setIcon(makeMarkerIcon(pendingPhotoPreviewUrl, name, "#2563eb"));
}

function removePendingMarker() {
  if (pendingMarker) {
    map.removeLayer(pendingMarker);
    pendingMarker = null;
  }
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

// ===== Submit =====
async function onSubmit(e) {
  e.preventDefault();
  const submitBtn = document.getElementById("submitBtn");
  const name = document.getElementById("nameInput").value.trim();
  const role = document.getElementById("roleInput").value.trim();
  if (!name || !role) return;

  const region = document.getElementById("regionSelect").value;
  const latlng = pendingMarker ? pendingMarker.getLatLng() : null;
  if (!latlng) return;

  submitBtn.disabled = true;
  submitBtn.textContent = "Saving…";

  try {
    let photoUrl = null;
    if (pendingPhotoBlob) photoUrl = await Store.uploadPhoto(pendingPhotoBlob);

    const row = {
      name,
      role,
      description: document.getElementById("descInput").value.trim() || null,
      fun_fact: document.getElementById("funFactInput").value.trim() || null,
      ask_about: document.getElementById("askInput").value.trim() || null,
      client_name: document.getElementById("clientInput").value.trim() || null,
      point_a: document.getElementById("pointAInput").value.trim() || null,
      point_b: document.getElementById("pointBInput").value.trim() || null,
      region,
      lat: latlng.lat,
      lng: latlng.lng
    };

    let data;
    if (editingMemberId) {
      const payload = Object.assign({}, row);
      if (photoUrl) payload.photo_url = photoUrl;
      data = await Store.update(editingMemberId, payload);
    } else {
      row.color = COLORS[members.length % COLORS.length];
      row.photo_url = photoUrl;
      data = await Store.insert(row);
    }

    const member = rowToMember(data);
    const existingIdx = members.findIndex(m => m.id === member.id);
    if (existingIdx >= 0) members[existingIdx] = member;
    else members.push(member);

    backendError = null;
    renderAllMarkers();
    renderMemberList();
    closeForm();
    map.flyTo([member.lat, member.lng], 9, { duration: 0.7 });
    setTimeout(() => {
      const mk = markersById.get(member.id);
      if (mk) mk.openPopup();
    }, 750);
  } catch (err) {
    console.error("Submit failed", err);
    alert(err && err.message ? `Could not save: ${err.message}` : "Could not save. Check your connection and try again.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = editingMemberId ? "Save changes" : "Add to map";
  }
}

// ===== Members render =====
function renderAllMarkers() {
  for (const mk of markersById.values()) map.removeLayer(mk);
  markersById.clear();
  recomputeDisplayPositions();
  for (const m of members) addMarkerForMember(m);
}

// Spread pins that share the same saved location (region picked, pin not dragged)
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

function addMarkerForMember(member) {
  const pos = displayPosById.get(member.id) || [member.lat, member.lng];
  const marker = L.marker(pos, {
    icon: makeMarkerIcon(member.photo, member.name, member.color)
  }).addTo(map);
  marker.bindPopup(buildPopup(member));
  markersById.set(member.id, marker);
}

function buildPopup(member) {
  const photo = member.photo
    ? `<div class="pop-photo" style="background-image:url(${escapeAttr(member.photo)})"></div>`
    : "";
  const adminControls = isAdmin()
    ? `<div class="pop-actions">
         <button class="btn-link" onclick="editMember('${escapeAttr(member.id)}')">Edit</button>
         <button class="btn-link danger" onclick="deleteMember('${escapeAttr(member.id)}')">Remove</button>
       </div>`
    : "";
  return `
    ${photo}
    <p class="pop-name">${escapeHtml(member.name)}</p>
    <p class="pop-loc">${escapeHtml(member.region)}</p>
    ${row("Role", member.role)}
    ${row("About", member.description)}
    ${row("Fun fact", member.funFact)}
    ${row("Reach out for", member.askAbout)}
    ${row("Client", member.clientName)}
    ${row("Point A", member.pointA)}
    ${row("Point B", member.pointB)}
    ${adminControls}
  `;
}

function row(label, value) {
  if (!value) return "";
  return `<div class="pop-row"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</div>`;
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
      : '<p>No one here yet. Click "Add yourself" to be the first on the map.</p>';
    return;
  }
  empty.style.display = "none";
  list.innerHTML = members
    .map(m => {
      const avatarStyle = m.photo
        ? `background-image:url(${escapeAttr(m.photo)});`
        : `background-color:${escapeAttr(m.color)};`;
      const initial = m.photo ? "" : escapeHtml((m.name || "?").charAt(0).toUpperCase());
      return `
        <li class="member-item" data-id="${escapeAttr(m.id)}">
          <div class="member-avatar" style="${avatarStyle}">${initial}</div>
          <div class="member-info">
            <p class="member-name">${escapeHtml(m.name)}</p>
            <p class="member-loc">${escapeHtml(m.region)}</p>
          </div>
        </li>
      `;
    })
    .join("");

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

// Expose for the inline popup button
window.deleteMember = async function (id) {
  if (!confirm("Delete this entry?")) return;
  try {
    await Store.remove(id);
  } catch (err) {
    console.error("Delete failed", err);
    alert("Could not delete.");
    return;
  }
  removeMemberFromState(id);
};

function removeMemberFromState(id) {
  members = members.filter(m => m.id !== id);
  const marker = markersById.get(id);
  if (marker) {
    map.removeLayer(marker);
    markersById.delete(id);
  }
  renderMemberList();
}

// ===== Data =====
// Set when the backend request fails, so an unreachable database is not
// rendered as the same "nobody added themselves yet" empty state.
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

function rowToMember(row) {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    description: row.description || "",
    funFact: row.fun_fact || "",
    askAbout: row.ask_about || "",
    clientName: row.client_name || "",
    pointA: row.point_a || "",
    pointB: row.point_b || "",
    region: normalizeRegion(row.region || row.oblast),
    lat: row.lat,
    lng: row.lng,
    color: row.color || COLORS[0],
    photo: row.photo_url,
    createdAt: row.created_at
  };
}

// Resize image and return a JPEG Blob (used for both upload and preview)
function resizeImageToBlob(file, maxSide = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => { img.src = reader.result; };
    reader.onerror = reject;
    img.onload = () => {
      const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.round(img.width * ratio);
      const h = Math.round(img.height * ratio);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        blob => (blob ? resolve(blob) : reject(new Error("toBlob returned null"))),
        "image/jpeg",
        0.85
      );
    };
    img.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Live-update the marker icon as the user types their name
document.addEventListener("input", e => {
  if (e.target && e.target.id === "nameInput") updatePendingMarkerIcon();
});
