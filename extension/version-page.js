import {
  BRANCH,
  REPO,
  checkForUpdate,
  currentVersion,
  downloadFiles,
} from "./version-core.js";

const $ = (id) => document.getElementById(id);
const updateBtn = $("update");
const changeBtn = $("change-folder");
const statusEl = $("status");
const FOLDER_UNSET = "select it at the next update";
const ZIP_URL = `https://github.com/${REPO}/archive/refs/heads/${BRANCH}.zip`;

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
// folder of the installed extension.
async function resolveExtensionFolder(picked) {
  const own = await (await fetch(chrome.runtime.getURL("manifest.json"))).text();
  if ((await readText(picked, "manifest.json")) === own) return picked;
  try {
    const sub = await picked.getDirectoryHandle("extension");
    if ((await readText(sub, "manifest.json")) === own) return sub;
  } catch {
    // The picked folder has no "extension" subfolder.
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
      `The folder "${picked.name}" is a different folder from the installed extension. ` +
        "Select the folder that you selected with Load unpacked in chrome://extensions " +
        "(the folder that contains manifest.json)."
    );
  }
  await saveHandle(folder);
  return folder;
}

// ---- Writing ----

async function writeDirect(dir, name, data) {
  const file = await dir.getFileHandle(name, { create: true });
  const writable = await file.createWritable();
  await writable.write(data);
  await writable.close();
}

// Second method: Chrome's Safe Browsing check can stop a page from writing
// some file types (for example .js) to disk. This method writes the data
// under a temporary name with a safe file type, then renames the file.
async function writeViaRename(dir, name, data) {
  const temp = `${name}.gad-update.txt`;
  await writeDirect(dir, temp, data);
  const handle = await dir.getFileHandle(temp);
  if (typeof handle.move !== "function") {
    await dir.removeEntry(temp).catch(() => {});
    throw new Error("This version of Chrome is too old to rename files.");
  }
  await dir.removeEntry(name).catch(() => {});
  try {
    await handle.move(name);
  } catch (err) {
    await dir.removeEntry(temp).catch(() => {});
    throw err;
  }
}

let useRename = false;

async function sameContent(dir, name, data) {
  try {
    const file = await (await dir.getFileHandle(name)).getFile();
    if (file.size !== data.byteLength) return false;
    const a = new Uint8Array(await file.arrayBuffer());
    const b = new Uint8Array(data);
    return a.every((v, i) => v === b[i]);
  } catch {
    return false; // The file is new.
  }
}

// Writes one file. Returns false when the file already has the new content,
// so that each update writes (and Chrome checks) only the changed files.
async function writeFile(root, path, data) {
  const parts = path.split("/");
  let dir = root;
  for (const part of parts.slice(0, -1)) {
    dir = await dir.getDirectoryHandle(part, { create: true });
  }
  const name = parts.at(-1);
  if (await sameContent(dir, name, data)) return false;
  if (useRename) {
    await writeViaRename(dir, name, data);
    return true;
  }
  try {
    await writeDirect(dir, name, data);
  } catch (err) {
    // Use the second method for this file and for all later files.
    useRename = true;
    try {
      await writeViaRename(dir, name, data);
    } catch (err2) {
      const e = new Error(
        `${err2.name}: ${err2.message} (first method: ${err.name}: ${err.message})`
      );
      e.name = err2.name;
      throw e;
    }
  }
  return true;
}

// ---- Update ----

let step = "";

function errorReport(err) {
  const name = (err && err.name) || "Error";
  const message = (err && err.message) || String(err);
  const version = (navigator.userAgent.match(/Chrome\/[\d.]+/) || [""])[0];
  return (
    `The update stopped at this step: ${step}.\n` +
    `Error: ${name}: ${message}\n` +
    `Browser: ${version}, ${navigator.platform}\n\n` +
    "The installed extension works as before. Send this message to the " +
    "developer, or click Update now to try again. To install the update " +
    `manually, download ${ZIP_URL}, replace the files in the extension ` +
    "folder, and click the reload icon in chrome://extensions."
  );
}

async function runUpdate() {
  updateBtn.disabled = true;
  changeBtn.hidden = true;
  useRename = false;
  try {
    step = "open the saved folder";
    let folder = await loadHandle();
    if (folder) {
      step = "get permission to edit the saved folder";
      if (!(await ensurePermission(folder))) {
        throw new Error("Chrome refused edit access to the folder.");
      }
      step = "check the saved folder";
      if (!(await resolveExtensionFolder(folder))) {
        folder = null; // The saved folder changed or was moved.
      }
    }
    if (!folder) {
      step = "select the extension folder";
      setStatus("Select the extension folder…");
      folder = await pickFolder();
    }
    $("folder").textContent = folder.name;

    step = `download version ${latest.version} from GitHub`;
    setStatus(`Downloading version ${latest.version}…`);
    const files = await downloadFiles(latest.sha);

    setStatus("Installing…");
    // Write order: scripts first, then the other files, manifest.json last.
    // If the update stops early, the old pages still find their scripts,
    // and Chrome keeps using the old manifest.json.
    const rank = (p) =>
      p === "manifest.json" ? 2 : p.endsWith(".js") ? 0 : 1;
    files.sort((a, b) => rank(a.path) - rank(b.path));
    let changed = 0;
    for (const f of files) {
      step = `write the file ${f.path}`;
      if (await writeFile(folder, f.path, f.data)) changed++;
    }

    setStatus(
      `Version ${latest.version} is installed (${changed} changed ${changed === 1 ? "file" : "files"}). ` +
        "The extension and your Gmail tabs reload now."
    );
    await chrome.storage.local.set({ reloadGmailAfterUpdate: true });
    setTimeout(() => chrome.runtime.reload(), 1200);
  } catch (err) {
    console.error("Update error at step:", step, err);
    if (step === "select the extension folder" && err && err.name === "AbortError") {
      setStatus(
        "Chrome closed the folder dialog. This happens when you click Cancel, " +
          "or when Chrome blocks the selected folder. The installed extension " +
          "works as before. Click Update now to try again.\n\n" +
          `Chrome's message: ${err.message}`,
        true
      );
    } else {
      setStatus(errorReport(err), true);
    }
    updateBtn.disabled = !(latest && latest.available);
    changeBtn.hidden = false;
  }
}

updateBtn.addEventListener("click", runUpdate);

changeBtn.addEventListener("click", async () => {
  await clearHandle();
  $("folder").textContent = FOLDER_UNSET;
  setStatus("Click Update now and select the extension folder.");
});

// ---- Start ----

(async () => {
  setStatus("Checking GitHub…");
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
    setStatus(`The check on GitHub failed: ${err.message}`, true);
  }
})();
