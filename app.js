const storeKey = "wall-of-memories-v1";
const cloudConfig = window.WOM_SUPABASE || {};
const cloudEnabled = Boolean(cloudConfig.url && cloudConfig.anonKey && window.supabase);
const supabaseClient = cloudEnabled ? window.supabase.createClient(cloudConfig.url, cloudConfig.anonKey) : null;
let cloudSaveTimer = null;
let loadingCloudData = false;

const backdrops = [
  { id: "brick", name: "Brick", vibe: "Warm, textured, city-memory mood", css: "repeating-linear-gradient(0deg, rgba(72,26,19,.28) 0 2px, transparent 2px 56px), repeating-linear-gradient(90deg, rgba(255,255,255,.14) 0 2px, transparent 2px 96px), linear-gradient(#a54d3b 0 49%, #7f342b 50%, #c06a52 51% 100%)" },
  { id: "plaster", name: "Plaster", vibe: "Soft gallery wall for calm stories", css: "radial-gradient(circle at 18% 22%, rgba(255,255,255,.8), transparent 20%), radial-gradient(circle at 70% 64%, rgba(112,91,78,.14), transparent 26%), linear-gradient(135deg, #f0e7dc, #d8cabd)" },
  { id: "cork", name: "Cork Board", vibe: "Classic pinned-photo scrapbook", css: "radial-gradient(circle at 20% 20%, #c89252 0 2px, transparent 3px), radial-gradient(circle at 72% 42%, #8f582e 0 1px, transparent 3px), radial-gradient(circle at 40% 75%, #e2b476 0 2px, transparent 4px), linear-gradient(135deg, #b9793e, #dfb073)" },
  { id: "wood", name: "Wooden Planks", vibe: "Rustic, cozy, cabin-like", css: "repeating-linear-gradient(90deg, rgba(255,255,255,.16) 0 2px, transparent 2px 88px), repeating-linear-gradient(0deg, rgba(58,30,15,.18) 0 1px, transparent 1px 18px), linear-gradient(135deg, #704222, #b77945)" },
  { id: "marble", name: "Marble", vibe: "Elegant, clean, keepsake album", css: "radial-gradient(circle at 20% 30%, rgba(102, 132, 160, .24), transparent 22%), linear-gradient(120deg, transparent 0 35%, rgba(99,119,130,.20) 36%, transparent 42%), linear-gradient(135deg, #edf1ef, #c8d1d2 42%, #f8f8f4)" },
  { id: "linen", name: "Fabric / Linen", vibe: "Gentle, handmade, intimate", css: "repeating-linear-gradient(45deg, rgba(80,60,80,.08) 0 1px, transparent 1px 7px), repeating-linear-gradient(135deg, rgba(255,255,255,.12) 0 1px, transparent 1px 9px), linear-gradient(135deg, #d8c2dc, #efe2ef)" },
  { id: "orbital", name: "Orbital", vibe: "Dramatic cinematic memory wall", css: "radial-gradient(circle at 82% 45%, rgba(255, 195, 103, .98) 0 1px, transparent 2px), radial-gradient(circle at 78% 43%, #1b1a19 0 23%, #30281f 24%, #0d0b0a 35%, transparent 36%), radial-gradient(circle at 70% 40%, rgba(226, 155, 75, .95) 0 1px, transparent 2px), linear-gradient(135deg, #080706, #201915 58%, #050505)" },
  { id: "garden", name: "Garden Photo", vibe: "Personal photo-wall feeling", css: "linear-gradient(rgba(25,25,25,.18), rgba(25,25,25,.18)), radial-gradient(circle at 30% 30%, #f6f6f0 0 3px, transparent 5px), radial-gradient(circle at 70% 40%, #8f9d70 0 2px, transparent 4px), linear-gradient(135deg, #2c3b28, #aab18a)" }
];

const frameStyles = [
  { id: "polaroid", name: "Polaroid", hint: "Casual instant photo" },
  { id: "classic", name: "Classic", hint: "Double border keepsake" },
  { id: "rustic", name: "Rustic Wood", hint: "Warm handmade frame" },
  { id: "modern", name: "Minimal Modern", hint: "Clean gallery edge" }
];
const frameColors = [
  { name: "Porcelain", value: "#fffaf2" },
  { name: "Ink", value: "#222222" },
  { name: "Walnut", value: "#a56b45" },
  { name: "Rose", value: "#c45f7c" },
  { name: "Terracotta", value: "#d65f45" },
  { name: "Sage", value: "#6f8f72" },
  { name: "Gold", value: "#d19a28" },
  { name: "Sky", value: "#8eb6c9" }
];

const wallNameSeeds = [
  "Family",
  "Road Trip",
  "Friends Forever",
  "Wedding Day",
  "Childhood",
  "Graduation",
  "Little Joys",
  "Golden Days"
];

const state = {
  db: loadDb(),
  userId: null,
  wallId: null,
  selectedBackdrop: backdrops[0],
  selectedFrame: "polaroid",
  selectedColor: frameColors[0].value,
  currentMemory: null,
  openedSharedId: null
};

const $ = (id) => document.getElementById(id);

function loadDb() {
  const saved = localStorage.getItem(storeKey);
  return saved ? JSON.parse(saved) : { users: {}, sessions: { currentUserId: null } };
}

function saveDb() {
  localStorage.setItem(storeKey, JSON.stringify(state.db));
  scheduleCloudSave();
}

function scheduleCloudSave() {
  if (!cloudEnabled || loadingCloudData || !state.userId || !currentUser()) return;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(() => {
    saveCurrentUserToCloud().catch((error) => {
      console.error("Cloud save failed", error);
    });
  }, 450);
}

async function saveCurrentUserToCloud() {
  if (!cloudEnabled || !state.userId || !currentUser()) return;
  const user = currentUser();
  const { error } = await supabaseClient.from("profiles").upsert({
    user_id: state.userId,
    email: user.email,
    display_name: user.displayName || user.email.split("@")[0],
    app_data: {
      walls: user.walls || [],
      lastWallId: user.lastWallId || state.wallId || null
    },
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
}

async function loadCurrentUserFromCloud(authUser) {
  loadingCloudData = true;
  try {
    const fallbackName = authUser.user_metadata?.display_name || authUser.email.split("@")[0];
    let { data, error } = await supabaseClient
      .from("profiles")
      .select("display_name, app_data")
      .eq("user_id", authUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      const localUser = state.db.users[authUser.id] || state.db.users[await sha256(authUser.email)] || {};
      const displayName = localUser.displayName || fallbackName;
      const appData = {
        walls: localUser.walls || [],
        lastWallId: localUser.lastWallId || null
      };
      const insert = await supabaseClient.from("profiles").insert({
        user_id: authUser.id,
        email: authUser.email,
        display_name: displayName,
        app_data: appData
      }).select("display_name, app_data").single();
      if (insert.error) throw insert.error;
      data = insert.data;
    }

    state.userId = authUser.id;
    state.db.sessions.currentUserId = authUser.id;
    state.db.users[authUser.id] = {
      id: authUser.id,
      email: authUser.email,
      displayName: data.display_name || fallbackName,
      walls: data.app_data?.walls || [],
      lastWallId: data.app_data?.lastWallId || null
    };
    localStorage.setItem(storeKey, JSON.stringify(state.db));
    ensureFirstWall();
  } finally {
    loadingCloudData = false;
  }
}

async function sha256(text) {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function currentUser() {
  return state.userId ? state.db.users[state.userId] : null;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function mediaFileToStoredUrl(file, folder) {
  if (!cloudEnabled || !state.userId) return fileToDataUrl(file);
  const extension = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${state.userId}/${folder}/${Date.now()}-${Math.random().toString(16).slice(2)}.${extension}`;
  const { error } = await supabaseClient.storage.from("memory-media").upload(path, file, {
    cacheControl: "3600",
    upsert: false
  });
  if (error) throw error;
  const { data } = supabaseClient.storage.from("memory-media").getPublicUrl(path);
  return data.publicUrl;
}

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function renderAuth() {
  $("authPanel").innerHTML = `
    <div class="section-head"><h2>Account</h2></div>
    <label>Email<input id="emailInput" type="email" placeholder="you@example.com"></label>
    <label>Password<input id="passwordInput" type="password" placeholder="At least 6 characters"></label>
    <button id="loginBtn" class="primary-btn">Log in</button>
    <button id="signupBtn" class="ghost-btn">Create account</button>
    <p class="eyebrow" style="margin-top:12px;text-transform:none;letter-spacing:0">${cloudEnabled ? "Cloud account storage is connected with Supabase." : "Prototype storage is private to this browser until Supabase is configured."}</p>
  `;
  $("loginBtn").addEventListener("click", () => auth("login"));
  $("signupBtn").addEventListener("click", () => auth("signup"));
}

async function auth(mode) {
  const email = $("emailInput").value.trim().toLowerCase();
  const password = $("passwordInput").value;
  if (!email || password.length < 6) return alert("Enter an email and a password with at least 6 characters.");

  if (cloudEnabled) {
    const result = mode === "signup"
      ? await supabaseClient.auth.signUp({
          email,
          password,
          options: { data: { display_name: email.split("@")[0] } }
        })
      : await supabaseClient.auth.signInWithPassword({ email, password });

    if (result.error) return alert(result.error.message);
    if (!result.data.user) return alert("Check your email to confirm your account, then log in.");

    await loadCurrentUserFromCloud(result.data.user);
    await saveCurrentUserToCloud();
    render();
    return;
  }

  const id = await sha256(email);
  const passwordHash = await sha256(password);

  if (mode === "signup") {
    if (state.db.users[id]) return alert("Account already exists. Try logging in.");
    state.db.users[id] = {
      id,
      email,
      passwordHash,
      displayName: email.split("@")[0],
      walls: []
    };
  } else if (!state.db.users[id] || state.db.users[id].passwordHash !== passwordHash) {
    return alert("Email or password is incorrect.");
  }

  state.userId = id;
  state.db.sessions.currentUserId = id;
  saveDb();
  ensureFirstWall();
  render();
}

function ensureFirstWall() {
  const user = currentUser();
  if (!user.walls.length) {
    user.walls.push({
      id: uid("wall"),
      name: suggestDefaultWallName(user),
      backdrop: backdrops[0],
      memories: []
    });
    saveDb();
  }
  state.wallId = user.lastWallId && user.walls.some((wall) => wall.id === user.lastWallId) ? user.lastWallId : user.walls[0].id;
}

function suggestDefaultWallName(user) {
  const used = new Set(user.walls.map((wall) => wall.name));
  const year = new Date().getFullYear();
  for (const seed of wallNameSeeds) {
    const candidate = `${seed} ${year}`;
    if (!used.has(candidate)) return candidate;
  }
  return `Memory Wall ${user.walls.length + 1}`;
}

function render() {
  const user = currentUser();
  const signedIn = Boolean(user);
  $("authPanel").classList.toggle("hidden", signedIn);
  $("signedOutActions").classList.toggle("hidden", signedIn);
  $("signedInActions").classList.toggle("hidden", !signedIn);
  $("dashboardPanel").classList.toggle("hidden", !signedIn);
  $("profileCard").classList.toggle("hidden", !signedIn);
  $("profilePanel").classList.toggle("hidden", !signedIn);
  $("creatorPanel").classList.toggle("hidden", !signedIn);
  $("emptyState").classList.toggle("hidden", signedIn);
  $("wallCanvas").classList.toggle("hidden", !signedIn);
  $("renameWallBtn").classList.toggle("hidden", !signedIn);
  $("deleteWallBtn").classList.toggle("hidden", !signedIn);

  if (!signedIn) {
    $("currentWallTitle").textContent = "Sign in to begin";
    renderAuth();
    return;
  }

  $("welcomeText").textContent = `Welcome, ${user.displayName}`;
  $("displayNameInput").value = user.displayName;
  renderProfileCard();
  renderWalls();
  renderWallEditor();
  renderCanvas();
  renderStats();
  renderMemoryLibrary();
  updateWallShareLinks();
  openSharedWallFromHash();
  openSharedMemoryFromHash();
}

function allMemories() {
  const user = currentUser();
  return user ? user.walls.flatMap((wall) => wall.memories.map((memory) => ({ ...memory, wallId: wall.id, wallName: wall.name }))) : [];
}

function renderProfileCard() {
  const user = currentUser();
  const memories = allMemories();
  const initials = (user.displayName || user.email || "WM").slice(0, 2).toUpperCase();
  $("profileCard").innerHTML = `
    <div class="avatar">${escapeHtml(initials)}</div>
    <div>
      <strong>${escapeHtml(user.displayName)}</strong>
      <span>${memories.length} memories pinned</span>
    </div>
  `;
}

function renderStats() {
  const memories = activeWall().memories;
  const photos = memories.filter((memory) => memory.mediaType.startsWith("image")).length;
  const videos = memories.filter((memory) => memory.mediaType.startsWith("video")).length;
  $("memoryStats").innerHTML = `
    <div><strong>${memories.length}</strong><span>Total Memories</span></div>
    <div><strong>${photos}</strong><span>Photos</span></div>
    <div><strong>${videos}</strong><span>Videos</span></div>
    <div><strong>${currentUser().walls.length}</strong><span>Saved Walls</span></div>
  `;
}

function renderMemoryLibrary() {
  const library = $("memoryLibrary");
  const memories = sortMemories(allMemories(), state.memorySort || "date-desc");
  library.innerHTML = `
    <div class="library-head">
      <div>
        <p class="eyebrow">My Memories</p>
        <h3>All saved moments</h3>
      </div>
      <label>
        Sort
        <select id="memorySortSelect">
          <option value="date-desc" ${state.memorySort === "date-desc" ? "selected" : ""}>Newest date</option>
          <option value="date-asc" ${state.memorySort === "date-asc" ? "selected" : ""}>Oldest date</option>
          <option value="wall" ${state.memorySort === "wall" ? "selected" : ""}>By wall</option>
        </select>
      </label>
    </div>
    <div class="memory-grid">
      ${memories.length ? memories.map(renderMemoryTile).join("") : `<p class="empty-copy">No memories yet. Add a photo or video to start this wall.</p>`}
    </div>
  `;
  $("memorySortSelect").addEventListener("change", (event) => {
    state.memorySort = event.target.value;
    renderMemoryLibrary();
  });
  library.querySelectorAll("[data-open-memory]").forEach((button) => {
    button.addEventListener("click", () => {
      const memory = findMemoryById(button.dataset.openMemory);
      if (!memory) return;
      state.wallId = memory.wall.id;
      render();
      openViewer(memory.memory);
    });
  });
  library.querySelectorAll("[data-delete-memory]").forEach((button) => {
    button.addEventListener("click", () => deleteMemoryById(button.dataset.deleteMemory));
  });
}

function sortMemories(memories, sortMode) {
  return [...memories].sort((a, b) => {
    if (sortMode === "date-asc") return new Date(a.date) - new Date(b.date);
    if (sortMode === "wall") return a.wallName.localeCompare(b.wallName) || new Date(b.date) - new Date(a.date);
    return new Date(b.date) - new Date(a.date);
  });
}

function renderMemoryTile(memory) {
  const dateLabel = new Date(memory.date).toLocaleDateString();
  return `
    <article class="memory-tile" data-memory-id="${escapeHtml(memory.id)}">
      <button type="button" class="memory-tile-open" data-open-memory="${escapeHtml(memory.id)}">
        <span class="tile-media">
          ${memory.mediaType.startsWith("video") ? `<video src="${memory.mediaUrl}" muted></video>` : `<img src="${memory.mediaUrl}" alt="${escapeHtml(memory.caption)}">`}
        </span>
        <strong>${escapeHtml(memory.caption || "Untitled memory")}</strong>
        <small>${escapeHtml(memory.wallName)} - ${dateLabel}</small>
      </button>
      <button type="button" class="delete-memory" data-delete-memory="${escapeHtml(memory.id)}">Delete</button>
    </article>
  `;
}

function findMemoryById(memoryId) {
  const user = currentUser();
  for (const wall of user.walls) {
    const memory = wall.memories.find((item) => item.id === memoryId);
    if (memory) return { wall, memory };
  }
  return null;
}

function activeWall() {
  const user = currentUser();
  return user?.walls.find((wall) => wall.id === state.wallId) || user?.walls[0];
}

function renderWalls() {
  const wallList = $("wallList");
  wallList.innerHTML = "";
  currentUser().walls.forEach((wall) => {
    const item = document.createElement("div");
    item.className = `wall-item ${wall.id === state.wallId ? "active" : ""}`;
    item.innerHTML = `
      <button type="button" class="wall-select">
        <strong>${escapeHtml(wall.name)}</strong>
        <span>${wall.memories.length} ${wall.memories.length === 1 ? "memory" : "memories"}</span>
      </button>
      <button type="button" class="wall-add">Add</button>
    `;
    item.querySelector(".wall-select").addEventListener("click", () => {
      state.wallId = wall.id;
      currentUser().lastWallId = wall.id;
      saveDb();
      render();
    });
    item.querySelector(".wall-add").addEventListener("click", () => {
      state.wallId = wall.id;
      currentUser().lastWallId = wall.id;
      saveDb();
      render();
      $("memoryForm").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    wallList.appendChild(item);
  });
}

function renderWallEditor() {
  const wall = activeWall();
  state.wallId = wall.id;
  currentUser().lastWallId = wall.id;
  state.selectedBackdrop = wall.backdrop;
  $("currentWallTitle").textContent = wall.name;
  $("wallNameInput").value = wall.name;
  renderBackdropChoices();
  renderFrameChoices();
  renderColorChoices();
}

function renderBackdropChoices() {
  $("backdropChoices").innerHTML = "";
  backdrops.forEach((backdrop) => {
    const button = document.createElement("button");
    button.type = "button";
    button.title = backdrop.name;
    button.className = `backdrop-card ${state.selectedBackdrop.id === backdrop.id ? "active" : ""}`;
    button.innerHTML = `
      <span class="backdrop-preview" style="background:${backdrop.css}"></span>
      <strong>${escapeHtml(backdrop.name)}</strong>
      <small>${escapeHtml(backdrop.vibe || "Custom backdrop")}</small>
      <em>${state.selectedBackdrop.id === backdrop.id ? "Active" : "Select"}</em>
    `;
    button.addEventListener("click", () => {
      activeWall().backdrop = backdrop;
      saveDb();
      render();
    });
    $("backdropChoices").appendChild(button);
  });
}

function renderFrameChoices() {
  $("frameChoices").innerHTML = "";
  frameStyles.forEach((style) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `segment frame-option ${state.selectedFrame === style.id ? "active" : ""}`;
    button.innerHTML = `
      <span class="frame-mini ${style.id}" style="--frame:${state.selectedColor}"></span>
      <strong>${style.name}</strong>
      <small>${style.hint}</small>
    `;
    button.addEventListener("click", () => {
      state.selectedFrame = style.id;
      renderFrameChoices();
    });
    $("frameChoices").appendChild(button);
  });
}

function renderColorChoices() {
  $("colorChoices").innerHTML = "";
  frameColors.forEach((color) => {
    const button = document.createElement("button");
    button.type = "button";
    button.title = color.name;
    button.className = `color-chip ${state.selectedColor === color.value ? "active" : ""}`;
    button.innerHTML = `<span style="background:${color.value}"></span><small>${color.name}</small>`;
    button.addEventListener("click", () => {
      state.selectedColor = color.value;
      renderColorChoices();
      renderFrameChoices();
    });
    $("colorChoices").appendChild(button);
  });
}

function renderCanvas() {
  const wall = activeWall();
  const canvas = $("wallCanvas");
  canvas.innerHTML = "";
  canvas.style.background = wall.backdrop.dataUrl ? `url(${wall.backdrop.dataUrl}) center / cover` : wall.backdrop.css;
  wall.memories.forEach((memory) => {
    const card = document.createElement("div");
    card.className = "memory-card";
    card.dataset.memoryId = memory.id;
    card.classList.toggle("locked", Boolean(memory.locked));
    card.style.width = `clamp(120px, ${memory.size || 18}vw, 280px)`;
    card.style.left = `${memory.x}%`;
    card.style.top = `${memory.y}%`;
    card.style.setProperty("--tilt", `${memory.tilt}deg`);
    card.innerHTML = `
      <button type="button" class="frame ${memory.frameStyle}" style="--frame:${memory.frameColor}">
        ${memory.mediaType.startsWith("video") ? `<video src="${memory.mediaUrl}" muted></video>` : `<img src="${memory.mediaUrl}" alt="${escapeHtml(memory.caption)}">`}
        <div class="memory-caption">${escapeHtml(memory.caption || "Untitled memory")}</div>
      </button>
      <div class="memory-controls">
        <button type="button" class="lock-memory">${memory.locked ? "Unlock" : "Lock"}</button>
        <button type="button" class="delete-memory" data-delete-memory="${escapeHtml(memory.id)}">Delete</button>
      </div>
      <span class="resize-handle" title="Drag to resize"></span>
      <span class="rotate-handle" title="Drag to rotate"></span>
    `;
    card.querySelector(".frame").addEventListener("click", () => openViewer(memory));
    card.querySelector(".lock-memory").addEventListener("click", (event) => {
      event.stopPropagation();
      memory.locked = !memory.locked;
      saveDb();
      renderCanvas();
      renderMemoryLibrary();
    });
    card.querySelector("[data-delete-memory]").addEventListener("click", (event) => {
      event.stopPropagation();
      deleteMemoryById(memory.id);
    });
    enableMemoryDrag(card, memory);
    enableMemoryResize(card, memory);
    enableMemoryRotate(card, memory);
    canvas.appendChild(card);
  });
}

function deleteMemoryById(memoryId) {
  const found = findMemoryById(memoryId);
  if (!found) return;
  const caption = found.memory.caption || "this memory";
  if (!confirm(`Delete ${caption}? This removes it from the wall and My Memories.`)) return;
  found.wall.memories = found.wall.memories.filter((memory) => memory.id !== memoryId);
  if (state.currentMemory?.id === memoryId && $("viewerDialog").open) {
    $("viewerDialog").close();
    state.currentMemory = null;
  }
  saveDb();
  renderProfileCard();
  renderWalls();
  renderCanvas();
  renderStats();
  renderMemoryLibrary();
}

function enableMemoryDrag(card, memory) {
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  card.addEventListener("pointerdown", (event) => {
    if (memory.locked || event.target.closest(".lock-memory")) return;
    dragging = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    startLeft = memory.x;
    startTop = memory.y;
    card.setPointerCapture(event.pointerId);
    card.classList.add("dragging");
  });

  card.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const canvas = $("wallCanvas");
    const rect = canvas.getBoundingClientRect();
    const dx = ((event.clientX - startX) / rect.width) * 100;
    const dy = ((event.clientY - startY) / rect.height) * 100;
    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) moved = true;
    memory.x = clamp(startLeft + dx, 0, 82);
    memory.y = clamp(startTop + dy, 0, 86);
    card.style.left = `${memory.x}%`;
    card.style.top = `${memory.y}%`;
  });

  card.addEventListener("pointerup", (event) => {
    if (!dragging) return;
    dragging = false;
    card.releasePointerCapture(event.pointerId);
    card.classList.remove("dragging");
    if (moved) {
      saveDb();
      renderMemoryLibrary();
    }
  });
}

function enableMemoryResize(card, memory) {
  const handle = card.querySelector(".resize-handle");
  let resizing = false;
  let startX = 0;
  let startSize = 0;

  handle.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    if (memory.locked) return alert("Unlock this memory before resizing it.");
    resizing = true;
    startX = event.clientX;
    startSize = memory.size || 18;
    handle.setPointerCapture(event.pointerId);
    card.classList.add("adjusting");
  });

  handle.addEventListener("pointermove", (event) => {
    if (!resizing) return;
    const canvasWidth = $("wallCanvas").getBoundingClientRect().width;
    const delta = ((event.clientX - startX) / canvasWidth) * 100;
    memory.size = clamp(startSize + delta, 10, 30);
    card.style.width = `clamp(120px, ${memory.size}vw, 280px)`;
  });

  handle.addEventListener("pointerup", (event) => {
    if (!resizing) return;
    resizing = false;
    handle.releasePointerCapture(event.pointerId);
    card.classList.remove("adjusting");
    saveDb();
    renderMemoryLibrary();
  });
}

function enableMemoryRotate(card, memory) {
  const handle = card.querySelector(".rotate-handle");
  let rotating = false;

  handle.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    if (memory.locked) return alert("Unlock this memory before rotating it.");
    rotating = true;
    handle.setPointerCapture(event.pointerId);
    card.classList.add("adjusting");
  });

  handle.addEventListener("pointermove", (event) => {
    if (!rotating) return;
    const rect = card.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const radians = Math.atan2(event.clientY - centerY, event.clientX - centerX);
    memory.tilt = clamp((radians * 180) / Math.PI + 90, -35, 35);
    card.style.setProperty("--tilt", `${memory.tilt}deg`);
  });

  handle.addEventListener("pointerup", (event) => {
    if (!rotating) return;
    rotating = false;
    handle.releasePointerCapture(event.pointerId);
    card.classList.remove("adjusting");
    saveDb();
    renderMemoryLibrary();
  });
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getWallShareUrl() {
  return `${location.origin}${location.pathname}#wall=${encodeURIComponent(activeWall().id)}`;
}

function getMemoryShareUrl(memory) {
  return `${location.origin}${location.pathname}#memory=${encodeURIComponent(memory.id)}`;
}

function updateWallShareLinks() {
  const wall = activeWall();
  const shareUrl = getWallShareUrl();
  const text = `${wall.name} on Wall of Memories ${shareUrl}`;
  $("whatsAppWallShare").href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $("instagramWallShare").href = "https://www.instagram.com/";
}

function openSharedWallFromHash() {
  const match = location.hash.match(/wall=([^&]+)/);
  if (!match) return;
  const wallId = decodeURIComponent(match[1]);
  const wall = currentUser()?.walls.find((item) => item.id === wallId);
  if (!wall || state.wallId === wallId) return;
  state.wallId = wallId;
  renderWalls();
  renderWallEditor();
  renderCanvas();
  renderStats();
  renderMemoryLibrary();
  updateWallShareLinks();
}

function openSharedMemoryFromHash() {
  const match = location.hash.match(/memory=([^&]+)/);
  if (!match || state.openedSharedId === match[1]) return;
  const user = currentUser();
  const memoryId = decodeURIComponent(match[1]);
  for (const wall of user.walls) {
    const memory = wall.memories.find((item) => item.id === memoryId);
    if (memory) {
      state.wallId = wall.id;
      state.openedSharedId = memoryId;
      openViewer(memory);
      return;
    }
  }
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

async function addMemory(event) {
  event.preventDefault();
  const file = $("mediaUpload").files[0];
  if (!file) return alert("Choose a photo or video first.");
  const wall = activeWall();
  const mediaUrl = await mediaFileToStoredUrl(file, "memories");
  const memory = {
    id: uid("memory"),
    mediaUrl,
    mediaType: file.type,
    caption: $("captionInput").value.trim(),
    date: $("dateInput").value ? new Date($("dateInput").value).toISOString() : new Date().toISOString(),
    note: $("noteInput").value.trim(),
    frameStyle: state.selectedFrame,
    frameColor: state.selectedColor,
    x: 7 + Math.floor(Math.random() * 68),
    y: 6 + Math.floor(Math.random() * 62),
    size: 18,
    tilt: Math.floor(Math.random() * 14) - 7,
    locked: false
  };
  wall.memories.push(memory);
  currentUser().lastWallId = wall.id;
  saveDb();
  event.target.reset();
  renderCanvas();
  renderStats();
  renderMemoryLibrary();
  renderWalls();
  $("wallCanvas").scrollIntoView({ behavior: "smooth", block: "center" });
}

function openViewer(memory) {
  state.currentMemory = memory;
  $("viewerMedia").innerHTML = memory.mediaType.startsWith("video")
    ? `<video src="${memory.mediaUrl}" controls autoplay></video>`
    : `<img src="${memory.mediaUrl}" alt="${escapeHtml(memory.caption)}">`;
  $("viewerDate").textContent = new Date(memory.date).toLocaleString();
  $("viewerCaption").textContent = memory.caption || "Untitled memory";
  $("viewerNote").textContent = memory.note || "No note added yet.";
  const shareUrl = getMemoryShareUrl(memory);
  $("whatsAppShare").href = `https://wa.me/?text=${encodeURIComponent(`${memory.caption || "A memory"} ${shareUrl}`)}`;
  $("instagramMemoryShare").href = "https://www.instagram.com/";
  $("viewerDialog").showModal();
}

function suggestCaption() {
  const prompt = $("captionPromptInput").value.trim();
  if (!prompt) return alert("Describe the memory first.");
  const templates = [
    `A little piece of forever: ${prompt}`,
    `The kind of moment that stays warm in the heart.`,
    `Remembering this day, this feeling, and everyone who made it special.`
  ];
  $("captionInput").value = templates[Math.floor(Math.random() * templates.length)];
  if (!$("noteInput").value.trim()) {
    $("noteInput").value = `This memory matters because ${prompt.toLowerCase()}. I want to come back to it whenever I need a reminder of what felt real and beautiful.`;
  }
}

function generateBackdropIdea() {
  const prompt = $("wallPromptInput").value.trim();
  if (!prompt) return alert("Describe the wall you want.");
  const colors = ["#f7b267", "#70c1b3", "#b8a1ff", "#f48498", "#f4d35e"];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const wall = activeWall();
  wall.backdrop = {
    id: uid("ai-backdrop"),
    name: "AI concept",
    css: `radial-gradient(circle at 20% 18%, rgba(255,255,255,.55), transparent 18%), radial-gradient(circle at 75% 28%, rgba(255,255,255,.38), transparent 14%), linear-gradient(135deg, ${color}, #fff1d0)`,
    prompt
  };
  saveDb();
  render();
}

async function uploadBackdrop() {
  const file = $("backdropUpload").files[0];
  if (!file) return;
  activeWall().backdrop = {
    id: uid("custom-backdrop"),
    name: file.name,
    dataUrl: await mediaFileToStoredUrl(file, "backdrops")
  };
  saveDb();
  render();
}

function bindEvents() {
  $("memoryForm").addEventListener("submit", addMemory);
  $("newWallBtn").addEventListener("click", () => {
    const name = prompt("Name this wall", suggestDefaultWallName(currentUser()));
    if (!name) return;
    const wall = { id: uid("wall"), name, backdrop: backdrops[0], memories: [] };
    currentUser().walls.unshift(wall);
    state.wallId = wall.id;
    currentUser().lastWallId = wall.id;
    saveDb();
    render();
    $("wallForm").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("renameWallBtn").addEventListener("click", () => {
    const wall = activeWall();
    const name = prompt("Rename wall", wall.name);
    if (!name) return;
    wall.name = name;
    currentUser().lastWallId = wall.id;
    saveDb();
    render();
  });
  $("deleteWallBtn").addEventListener("click", () => {
    const user = currentUser();
    if (user.walls.length === 1) return alert("Keep at least one wall.");
    if (!confirm("Delete this wall and its memories?")) return;
    user.walls = user.walls.filter((wall) => wall.id !== state.wallId);
    state.wallId = user.walls[0].id;
    user.lastWallId = state.wallId;
    saveDb();
    render();
  });
  $("saveProfileBtn").addEventListener("click", () => {
    currentUser().displayName = $("displayNameInput").value.trim() || "Memory keeper";
    saveDb();
    render();
  });
  $("changePasswordBtn").addEventListener("click", async () => {
    const password = prompt("Enter a new password with at least 6 characters");
    if (!password || password.length < 6) return;
    if (cloudEnabled) {
      const { error } = await supabaseClient.auth.updateUser({ password });
      if (error) return alert(error.message);
      alert("Password updated.");
      return;
    }
    currentUser().passwordHash = await sha256(password);
    saveDb();
    alert("Password updated.");
  });
  $("deleteAccountBtn").addEventListener("click", async () => {
    if (!confirm("Permanently delete this account and all memories in this browser?")) return;
    if (cloudEnabled) {
      await supabaseClient.from("profiles").delete().eq("user_id", state.userId);
      await supabaseClient.auth.signOut();
    }
    delete state.db.users[state.userId];
    state.userId = null;
    state.db.sessions.currentUserId = null;
    saveDb();
    render();
  });
  $("logoutBtn").addEventListener("click", async () => {
    if (cloudEnabled) await supabaseClient.auth.signOut();
    state.userId = null;
    state.db.sessions.currentUserId = null;
    saveDb();
    render();
  });
  $("closeViewerBtn").addEventListener("click", () => $("viewerDialog").close());
  $("copyShareBtn").addEventListener("click", async () => {
    const url = getMemoryShareUrl(state.currentMemory);
    await navigator.clipboard.writeText(url);
    alert("Share link copied.");
  });
  $("nativeMemoryShareBtn").addEventListener("click", () => {
    if (!state.currentMemory) return;
    shareOrCopy({
      title: state.currentMemory.caption || "Wall of Memories",
      text: state.currentMemory.caption || "A memory from Wall of Memories",
      url: getMemoryShareUrl(state.currentMemory)
    });
  });
  $("copyWallShareBtn").addEventListener("click", async () => {
    await navigator.clipboard.writeText(getWallShareUrl());
    alert("Wall link copied.");
  });
  $("nativeWallShareBtn").addEventListener("click", () => {
    const wall = activeWall();
    shareOrCopy({
      title: wall.name,
      text: `View ${wall.name} on Wall of Memories`,
      url: getWallShareUrl()
    });
  });
  $("instagramWallShare").addEventListener("click", async () => {
    await navigator.clipboard.writeText(getWallShareUrl());
    alert("Wall link copied. Paste it into Instagram.");
  });
  $("instagramMemoryShare").addEventListener("click", async () => {
    if (!state.currentMemory) return;
    await navigator.clipboard.writeText(getMemoryShareUrl(state.currentMemory));
    alert("Memory link copied. Paste it into Instagram.");
  });
  $("suggestCaptionBtn").addEventListener("click", suggestCaption);
  $("generateWallBtn").addEventListener("click", generateBackdropIdea);
  $("backdropUpload").addEventListener("change", uploadBackdrop);
  $("focusBackdropBtn").addEventListener("click", () => {
    $("wallForm").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("focusMemoryBtn").addEventListener("click", () => {
    $("memoryForm").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("suggestWallNamesBtn").addEventListener("click", renderWallNameSuggestions);
  $("wallNameInput").addEventListener("input", () => {
    const wall = activeWall();
    const name = $("wallNameInput").value.trim();
    if (!wall || !name) return;
    wall.name = name;
    currentUser().lastWallId = wall.id;
    saveDb();
    $("currentWallTitle").textContent = name;
    renderWalls();
    updateWallShareLinks();
  });
  window.addEventListener("hashchange", () => {
    openSharedWallFromHash();
    openSharedMemoryFromHash();
  });
}

function renderWallNameSuggestions() {
  const prompt = $("wallNamingPrompt").value.trim();
  const suggestions = buildWallNameSuggestions(prompt);
  const list = $("wallNameSuggestions");
  list.innerHTML = "";
  suggestions.forEach((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => applyWallName(name));
    list.appendChild(button);
  });
}

function buildWallNameSuggestions(prompt) {
  const year = new Date().getFullYear();
  const cleaned = prompt
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  const title = cleaned
    ? cleaned.split(" ").map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(" ")
    : activeWall().name.replace(/\d{4}/, "").trim() || "Memories";
  return [
    `${title} ${year}`,
    `${title} Keepsakes`,
    `Our ${title} Wall`,
    `${title} Moments`,
    `${title} Forever`,
    `Little Pieces of ${title}`
  ];
}

function applyWallName(name) {
  const wall = activeWall();
  wall.name = name;
  $("wallNameInput").value = name;
  $("currentWallTitle").textContent = name;
  currentUser().lastWallId = wall.id;
  saveDb();
  renderWalls();
  updateWallShareLinks();
}

async function shareOrCopy(payload) {
  try {
    if (navigator.share) {
      await navigator.share(payload);
      return;
    }
  } catch (error) {
    if (error.name === "AbortError") return;
  }
  await navigator.clipboard.writeText(payload.url);
  alert("Link copied. Paste it into any messaging app.");
}

bindEvents();
initializeApp();

async function initializeApp() {
  if (cloudEnabled) {
    const { data, error } = await supabaseClient.auth.getSession();
    if (!error && data.session?.user) {
      await loadCurrentUserFromCloud(data.session.user);
      await saveCurrentUserToCloud();
      render();
      return;
    }
    state.userId = null;
    state.db.sessions.currentUserId = null;
    localStorage.setItem(storeKey, JSON.stringify(state.db));
    render();
    return;
  }

  state.userId = state.db.sessions.currentUserId;
  if (state.userId && currentUser()) ensureFirstWall();
  render();
}
