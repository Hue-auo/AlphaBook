// Nested folders, legacy `note.folder` migration, and device classification.
"use strict";
const Folders = (() => {
  const COLORS = ["#4C5E70", "#2F7F79", "#5B7F4B", "#C08A2E", "#B8573A", "#A84D63", "#6A5A94", "#5B6673"];

  const makeId = () => "fld_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);

  // Device classification per spec:
  // shortSide < 600 or height < 480 (landscape phone) => phone
  // width >= 1024 (and not phone) => desktop (large tablet / desktop)
  // otherwise (shortSide >= 600, e.g. Fold unfolded 673x841 / 841x673, tablet 820x1180) => tablet
  const classifyDevice = (w, h) => {
    const shortSide = Math.min(w, h);
    if (h < 480 || shortSide < 600) return "phone";
    if (w >= 1024) return "desktop";
    return "tablet";
  };

  const normalize = (list) => {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const f of list) {
      if (!f || typeof f !== "object" || typeof f.id !== "string" || seen.has(f.id)) continue;
      seen.add(f.id);
      out.push({
        id: f.id,
        name: String(f.name || "").trim() || "Folder",
        parentId: typeof f.parentId === "string" && f.parentId ? f.parentId : null,
        color: typeof f.color === "string" && f.color ? f.color : COLORS[0],
        created: Number(f.created) || Date.now(),
        updated: Number(f.updated) || Date.now(),
      });
    }
    const map = new Map(out.map((f) => [f.id, f]));
    for (const f of out) {
      if (f.parentId && (!map.has(f.parentId) || f.parentId === f.id)) f.parentId = null;
    }
    // Break multi-node parent cycles (e.g. A -> B -> A) so no folder is orphaned from root.
    for (const f of out) {
      if (!f.parentId) continue;
      const seen = new Set([f.id]);
      let cur = map.get(f.parentId);
      while (cur) {
        if (seen.has(cur.id)) { f.parentId = null; break; }
        seen.add(cur.id);
        cur = cur.parentId ? map.get(cur.parentId) : null;
      }
    }
    return out;
  };

  const byId = (folders, id) => folders.find((f) => f.id === id) || null;

  const childrenOf = (folders, parentId = null) =>
    folders
      .filter((f) => (f.parentId || null) === (parentId || null))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const isDescendant = (folders, ancestorId, candidateId) => {
    if (!ancestorId || !candidateId) return false;
    let cur = byId(folders, candidateId);
    const seen = new Set();
    while (cur) {
      if (cur.id === ancestorId) return true;
      if (seen.has(cur.id)) return false;
      seen.add(cur.id);
      cur = cur.parentId ? byId(folders, cur.parentId) : null;
    }
    return false;
  };

  const pathOf = (folders, folderId) => {
    const chain = [];
    let cur = byId(folders, folderId);
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentId ? byId(folders, cur.parentId) : null;
    }
    return chain;
  };

  const pathName = (folders, folderId) => pathOf(folders, folderId).map((f) => f.name).join("/");

  const create = (folders, name, parentId = null, color = COLORS[0]) => {
    const clean = String(name || "").trim().slice(0, 60);
    if (!clean) return null;
    const pid = parentId && byId(folders, parentId) ? parentId : null;
    const existing = childrenOf(folders, pid).find((f) => f.name.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    const now = Date.now();
    const f = { id: makeId(), name: clean, parentId: pid, color: color || COLORS[0], created: now, updated: now };
    folders.push(f);
    return f;
  };

  const ensurePath = (folders, rawPath, color = COLORS[0]) => {
    const parts = String(rawPath || "").split("/").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return null;
    let pid = null;
    let last = null;
    for (const part of parts) {
      last = create(folders, part, pid, color);
      pid = last.id;
    }
    return last;
  };

  const bump = (n) => { n.updated = Math.max(Date.now(), (n.updated || 0) + 1); };

  const rename = (folders, notes, folderId, newName) => {
    const f = byId(folders, folderId);
    const clean = String(newName || "").trim().slice(0, 60);
    if (!f || !clean) return false;
    f.name = clean;
    f.updated = Date.now();
    const touched = [];
    for (const n of notes) {
      if (n.folderId && (n.folderId === folderId || isDescendant(folders, folderId, n.folderId))) {
        n.folder = pathName(folders, n.folderId);
        bump(n);
        touched.push(n);
      }
    }
    return touched;
  };

  const recolor = (folders, folderId, color) => {
    const f = byId(folders, folderId);
    if (!f || !color) return false;
    f.color = color;
    f.updated = Date.now();
    return true;
  };

  const moveFolder = (folders, notes, folderId, targetParentId) => {
    const f = byId(folders, folderId);
    if (!f) return { ok: false, reason: "missing" };
    const pid = targetParentId || null;
    if (pid === f.id || (pid && isDescendant(folders, f.id, pid))) {
      return { ok: false, reason: "cycle" };
    }
    if (pid && !byId(folders, pid)) return { ok: false, reason: "missing-target" };
    f.parentId = pid;
    f.updated = Date.now();
    const touched = [];
    for (const n of notes) {
      if (n.folderId && (n.folderId === folderId || isDescendant(folders, folderId, n.folderId))) {
        n.folder = pathName(folders, n.folderId);
        bump(n);
        touched.push(n);
      }
    }
    return { ok: true, touched };
  };

  const moveNote = (folders, note, targetFolderId) => {
    if (!targetFolderId) {
      note.folderId = null;
      note.folder = "";
      bump(note);
      return true;
    }
    const f = byId(folders, targetFolderId);
    if (!f) return false;
    note.folderId = f.id;
    note.folder = pathName(folders, f.id);
    bump(note);
    return true;
  };

  const descendantIds = (folders, folderId) => {
    const ids = new Set([folderId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const f of folders) {
        if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
          ids.add(f.id);
          grew = true;
        }
      }
    }
    return ids;
  };

  // Delete folder with explicit content handling:
  // mode === "moveUp": move direct subfolders & notes to deleted folder's parent (or root)
  // mode === "deleteAll": remove all descendant folders and move all notes inside them to trash
  const remove = (folders, notes, folderId, mode = "moveUp") => {
    const f = byId(folders, folderId);
    if (!f) return { folders, touchedNotes: [] };
    const touchedNotes = [];
    if (mode === "deleteAll") {
      const dead = descendantIds(folders, folderId);
      const nextFolders = folders.filter((x) => !dead.has(x.id));
      const now = Date.now();
      for (const n of notes) {
        if (n.folderId && dead.has(n.folderId)) {
          n.folderId = null;
          n.folder = "";
          if (!n.trash) n.trash = now;
          bump(n);
          touchedNotes.push(n);
        }
      }
      return { folders: nextFolders, touchedNotes };
    }
    const subIds = descendantIds(folders, folderId);
    const parentId = f.parentId || null;
    const nextFolders = folders.filter((x) => x.id !== folderId);
    for (const child of nextFolders) {
      if (child.parentId === folderId) {
        child.parentId = parentId;
        child.updated = Date.now();
      }
    }
    for (const n of notes) {
      if (n.folderId === folderId) {
        n.folderId = parentId;
        n.folder = parentId ? pathName(nextFolders, parentId) : "";
        bump(n);
        touchedNotes.push(n);
      } else if (n.folderId && subIds.has(n.folderId)) {
        const expected = pathName(nextFolders, n.folderId);
        if (n.folder !== expected) {
          n.folder = expected;
          bump(n);
          touchedNotes.push(n);
        }
      }
    }
    return { folders: nextFolders, touchedNotes };
  };

  // Auto-upgrade legacy notes that only have string `note.folder` (preserving all existing data).
  const migrateLegacy = (folders, notes) => {
    const orig = Array.isArray(folders) ? folders : [];
    const list = normalize(orig);
    let foldersChanged = list.length !== orig.length || list.some((f, i) => orig[i]?.id !== f.id || (orig[i]?.parentId || null) !== f.parentId);
    const touchedNotes = [];
    for (const n of notes) {
      if (!n || typeof n !== "object") continue;
      if (n.folderId && byId(list, n.folderId)) {
        const expected = pathName(list, n.folderId);
        if (n.folder !== expected) {
          n.folder = expected;
          touchedNotes.push(n);
        }
        continue;
      }
      if (typeof n.folder === "string" && n.folder.trim()) {
        const before = list.length;
        const target = ensurePath(list, n.folder.trim());
        if (list.length !== before) foldersChanged = true;
        if (target && n.folderId !== target.id) {
          n.folderId = target.id;
          n.folder = pathName(list, target.id);
          touchedNotes.push(n);
        }
      } else if (n.folderId && !byId(list, n.folderId)) {
        n.folderId = null;
        touchedNotes.push(n);
      }
    }
    return { folders: list, foldersChanged, touchedNotes };
  };

  const countIn = (folders, notes, folderId) => {
    const ids = descendantIds(folders, folderId);
    let count = 0;
    for (const n of notes) {
      if (!n.trash && n.folderId && ids.has(n.folderId)) count++;
    }
    return count;
  };

  return {
    COLORS,
    classifyDevice,
    normalize,
    byId,
    childrenOf,
    isDescendant,
    pathOf,
    pathName,
    create,
    ensurePath,
    rename,
    recolor,
    moveFolder,
    moveNote,
    descendantIds,
    remove,
    migrateLegacy,
    countIn,
  };
})();

if (typeof window !== "undefined") window.Folders = Folders;
if (typeof module !== "undefined") module.exports = Folders;
