import {
  checkForUpdate,
  currentVersion,
  downloadFiles,
} from "./update-core.js";

const $ = (id) => document.getElementById(id);
const updateBtn = $("update");
const changeBtn = $("change-folder");
const statusEl = $("status");

let latest = null;

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.className = isError ? "error" : "";
}

// ---- Save the folder handle between visits (IndexedDB) ----

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("gad-updater", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction("kv", mode);
    const req = fn(tx.objectStore("kv"));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
}

const loadHandle = () => idb("readonly", (s) => s.get("folder"));
const saveHandle = (h) => idb("readwrite", (s) => s.put(h, "folder"));
const clearHandle = () => idb("readwrite", (s) => s.delete("folder"));

// ---- Folder checks ----

async function readText(dir, name) {
  try {
    const file = await (await dir.getFileHandle(name)).getFile();
    return await file.text();
  } catch {
    return null;
  }
}

// Accepts the extension folder, or the repository folder that contains it.
// Returns the extension folder only if its manifest.json is the same file
// that Chrome loaded. This makes sure that the updater writes only into the
// installed extension, and into no other folder.
async function resolveExtensionFolder(picked) {
  const own = await (await fetch(chrome.runtime.getURL("manifest.json"))).text();
  if ((await readText(picked, "manifest.json")) === own) return picked;
  try {
    const sub = await picked.getDirectoryHandle("extension");
    if ((await readText(sub, "manifest.json")) === own) return sub;
  } catch {
    // No "extension" subfolder.
  }
  return null;
}

async function ensurePermission(handle) {
  const opts = { mode: "readwrite" };
  if ((await handle.queryPermission(opts)) === "granted") return true;
  return (await handle.requestPermission(opts)) === "granted";
}

async function pickFolder() {
  const picked = await window.showDirectoryPicker({
    id: "gad-extension-folder",
    mode: "readwrite",
  });
  const folder = await resolveExtensionFolder(picked);
  if (!folder) {
    throw new Error(
      `The folder "${picked.name}" is not the folder of the installed extension.\n` +
        "Select the folder that you selected with Load unpacked in chrome://extensions " +
        "(the folder that contains manifest.json)."
    );
  }
  await saveHandle(folder);
  return folder;
}

// ---- Writing ----

async function writeFile(root, path, data) {
  const parts = path.split("/");
  let dir = root;
  for (const part of parts.slice(0, -1)) {
    dir = await dir.getDirectoryHandle(part, { create: true });
  }
  const file = await dir.getFileHandle(parts.at(-1), { create: true });
  const writable = await file.createWritable();
  await writable.write(data);
  await writable.close();
}

async function runUpdate() {
  updateBtn.disabled = true;
  changeBtn.hidden = true;
  try {
    let folder = await loadHandle();
    if (folder) {
      // Chrome must allow access again before the saved folder can be read.
      if (!(await ensurePermission(folder))) {
        throw new Error("Chrome did not allow this page to edit the folder.");
      }
      if (!(await resolveExtensionFolder(folder))) {
        folder = null; // The saved folder changed or was moved.
      }
    }
    if (!folder) {
      setStatus("Select the extension folder…");
      folder = await pickFolder();
    }
    $("folder").textContent = folder.name;

    setStatus(`Downloading version ${latest.version}…`);
    const files = await downloadFiles(latest.sha);

    setStatus("Installing…");
    // Write manifest.json last, so that an interrupted update leaves the
    // old manifest in place.
    files.sort((a, b) =>
      a.path === "manifest.json" ? 1 : b.path === "manifest.json" ? -1 : 0
    );
    for (const f of files) await writeFile(folder, f.path, f.data);

    setStatus(
      `Version ${latest.version} is installed. The extension and your Gmail tabs reload now.`
    );
    await chrome.storage.local.set({ reloadGmailAfterUpdate: true });
    setTimeout(() => chrome.runtime.reload(), 1200);
  } catch (err) {
    if (err && err.name === "AbortError") {
      setStatus("Update cancelled. Nothing was changed.");
    } else {
      setStatus(String(err && err.message ? err.message : err), true);
    }
    updateBtn.disabled = !(latest && latest.available);
    changeBtn.hidden = false;
  }
}

updateBtn.addEventListener("click", runUpdate);

changeBtn.addEventListener("click", async () => {
  await clearHandle();
  $("folder").textContent = "not selected yet";
  setStatus("Click Update now and select the extension folder.");
});

// ---- Start ----

(async () => {
  $("current").textContent = currentVersion();
  const saved = await loadHandle().catch(() => null);
  if (saved) {
    $("folder").textContent = saved.name;
    changeBtn.hidden = false;
  }
  try {
    latest = await checkForUpdate();
    $("latest").textContent = latest.version;
    if (latest.available) {
      updateBtn.disabled = false;
      setStatus(`Version ${latest.version} is available.`);
    } else {
      setStatus("You have the newest version.");
    }
  } catch (err) {
    $("latest").textContent = "unknown";
    setStatus(`Could not check GitHub: ${err.message}`, true);
  }
})();
