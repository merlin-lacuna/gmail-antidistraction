// Shared update code: finds the newest version on GitHub and downloads it.
// The repository is public, so the download works without a login.

export const REPO = "merlin-lacuna/gmail-antidistraction";
export const BRANCH = "main";
export const FOLDER = "extension"; // folder in the repository with the extension

const API = `https://api.github.com/repos/${REPO}`;
const RAW = `https://raw.githubusercontent.com/${REPO}`;

export function currentVersion() {
  return chrome.runtime.getManifest().version;
}

// Returns a positive number if a is newer than b, 0 if equal, else negative.
export function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

async function getJson(url) {
  const res = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${url}`);
  return res.json();
}

// Returns { sha, version } for the newest commit on the main branch.
export async function fetchLatest() {
  const commit = await getJson(`${API}/commits/${BRANCH}`);
  const sha = commit.sha;
  const manifest = await getJson(`${RAW}/${sha}/${FOLDER}/manifest.json`);
  return { sha, version: manifest.version };
}

// Checks GitHub, saves the result, and shows "NEW" on the toolbar icon
// when a newer version exists.
export async function checkForUpdate() {
  const latest = await fetchLatest();
  const available = compareVersions(latest.version, currentVersion()) > 0;
  await chrome.storage.local.set({
    update: { ...latest, available, checkedAt: Date.now() },
  });
  await chrome.action.setBadgeText({ text: available ? "NEW" : "" });
  if (available) {
    await chrome.action.setBadgeBackgroundColor({ color: "#1a73e8" });
  }
  return { ...latest, available };
}

// Downloads every file of the extension folder at the given commit.
// Returns [{ path, data }] where path is relative to the extension folder.
export async function downloadFiles(sha) {
  const tree = await getJson(`${API}/git/trees/${sha}?recursive=1`);
  const prefix = `${FOLDER}/`;
  const entries = tree.tree.filter(
    (e) => e.type === "blob" && e.path.startsWith(prefix)
  );
  if (!entries.some((e) => e.path === `${prefix}manifest.json`)) {
    throw new Error("The download is incomplete: manifest.json is missing.");
  }
  return Promise.all(
    entries.map(async (e) => {
      const res = await fetch(`${RAW}/${sha}/${e.path}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`The download of ${e.path} failed (${res.status}).`);
      return { path: e.path.slice(prefix.length), data: await res.arrayBuffer() };
    })
  );
}
