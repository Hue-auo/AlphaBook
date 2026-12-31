"use strict";
const Align = (() => {
  const MARGIN = 40;
  const EPS = 1e-6;

  function overlapV(a, b) {
    return a[1] < b[3] && a[3] > b[1];
  }

  // Snap a dragged box [l, t, r, b] to other boxes, page center/margins, and equal row gaps
  function snap(box, others, page, tol) {
    const bl = box[0], bt = box[1], br = box[2], bb = box[3];
    const bmx = (bl + br) * 0.5, bmy = (bt + bb) * 0.5;
    const pw = page[0], ph = page[1];
    const pmx = pw * 0.5, pmy = ph * 0.5;
    const blMin = bl - tol, brMax = br + tol;
    const btMin = bt - tol, bbMax = bb + tol;

    let bestDx = 0, bestAbsX = Infinity;
    let bestDy = 0, bestAbsY = Infinity;

    const checkX = (t) => {
      let d = t - bl, a = d < 0 ? -d : d;
      if (a <= tol && a < bestAbsX) { bestAbsX = a; bestDx = d; }
      d = t - bmx; a = d < 0 ? -d : d;
      if (a <= tol && a < bestAbsX) { bestAbsX = a; bestDx = d; }
      d = t - br; a = d < 0 ? -d : d;
      if (a <= tol && a < bestAbsX) { bestAbsX = a; bestDx = d; }
    };

    const checkY = (t) => {
      let d = t - bt, a = d < 0 ? -d : d;
      if (a <= tol && a < bestAbsY) { bestAbsY = a; bestDy = d; }
      d = t - bmy; a = d < 0 ? -d : d;
      if (a <= tol && a < bestAbsY) { bestAbsY = a; bestDy = d; }
      d = t - bb; a = d < 0 ? -d : d;
      if (a <= tol && a < bestAbsY) { bestAbsY = a; bestDy = d; }
    };

    // Page margins and center
    checkX(MARGIN); checkX(pmx); checkX(pw - MARGIN);
    checkY(MARGIN); checkY(pmy); checkY(ph - MARGIN);

    // Single pass over others: check alignments and collect same-row neighbours
    const n = others.length;
    const lefts = [];
    const rights = [];
    for (let i = 0; i < n; i++) {
      const o = others[i];
      const ol = o[0], ot = o[1], or = o[2], ob = o[3];
      if (or >= blMin && ol <= brMax) {
        checkX(ol); checkX((ol + or) * 0.5); checkX(or);
      }
      if (ob >= btMin && ot <= bbMax) {
        checkY(ot); checkY((ot + ob) * 0.5); checkY(ob);
      }
      if (ot < bb && ob > bt) {
        if (or < bl + tol) lefts.push(o);
        if (ol > br - tol) rights.push(o);
      }
    }

    // Equal horizontal gaps within the same row
    let bestGapDx = 0, bestGapAbs = Infinity;
    const frontL = [], frontLIdx = [];
    const frontR = [], frontRIdx = [];
    if (lefts.length + rights.length >= 2) {
      if (lefts.length > 1) lefts.sort((a, b) => (b[2] - a[2]) || (b[0] - a[0]));
      if (rights.length > 1) rights.sort((a, b) => (a[0] - b[0]) || (a[2] - b[2]));

      for (let i = 0; i < lefts.length; i++) {
        const o = lefts[i];
        let blocked = false;
        for (let j = 0; j < frontL.length; j++) {
          if (overlapV(frontL[j], o)) { blocked = true; break; }
        }
        if (!blocked) { frontL.push(o); frontLIdx.push(i); }
      }
      for (let i = 0; i < rights.length; i++) {
        const o = rights[i];
        let blocked = false;
        for (let j = 0; j < frontR.length; j++) {
          if (overlapV(frontR[j], o)) { blocked = true; break; }
        }
        if (!blocked) { frontR.push(o); frontRIdx.push(i); }
      }

      // A - B - box
      for (let i = 0; i < frontL.length; i++) {
        const b = frontL[i];
        for (let j = frontLIdx[i] + 1; j < lefts.length; j++) {
          const a = lefts[j];
          if (!overlapV(a, b)) continue;
          if (a[2] < b[0]) {
            const d = (b[2] + (b[0] - a[2])) - bl;
            const ad = d < 0 ? -d : d;
            if (ad <= tol && ad < bestGapAbs) { bestGapAbs = ad; bestGapDx = d; }
            break;
          }
          if (a[0] < b[0]) break;
        }
      }

      // box - A - B
      for (let i = 0; i < frontR.length; i++) {
        const a = frontR[i];
        for (let j = frontRIdx[i] + 1; j < rights.length; j++) {
          const b = rights[j];
          if (!overlapV(a, b)) continue;
          if (b[0] > a[2]) {
            const d = (a[0] - (b[0] - a[2])) - br;
            const ad = d < 0 ? -d : d;
            if (ad <= tol && ad < bestGapAbs) { bestGapAbs = ad; bestGapDx = d; }
            break;
          }
          if (b[2] > a[2]) break;
        }
      }

      // A - box - B
      const bw = br - bl;
      for (let i = 0; i < frontL.length; i++) {
        const a = frontL[i];
        for (let j = 0; j < frontR.length; j++) {
          const b = frontR[j];
          if (!overlapV(a, b)) continue;
          const g = ((b[0] - a[2]) - bw) * 0.5;
          if (g > EPS) {
            const d = (a[2] + g) - bl;
            const ad = d < 0 ? -d : d;
            if (ad <= tol && ad < bestGapAbs) { bestGapAbs = ad; bestGapDx = d; }
          }
        }
      }
    }

    const hasAlignX = bestAbsX <= tol;
    const hasGapX = bestGapAbs <= tol;
    const hasX = hasAlignX || hasGapX;
    const hasY = bestAbsY <= tol;
    if (!hasX && !hasY) return { dx: 0, dy: 0, lines: [] };

    // Alignment wins over equal gaps when closer or tied
    let dx = 0;
    if (hasAlignX && hasGapX) {
      dx = bestGapAbs < bestAbsX - 1e-9 ? bestGapDx : bestDx;
    } else if (hasAlignX) {
      dx = bestDx;
    } else if (hasGapX) {
      dx = bestGapDx;
    }
    let dy = hasY ? bestDy : 0;
    if (dx === 0) dx = 0;
    if (dy === 0) dy = 0;

    // Collect only guides that hold after applying (dx, dy)
    const nl = bl + dx, nt = bt + dy, nr = br + dx, nb = bb + dy;
    const nmx = (nl + nr) * 0.5, nmy = (nt + nb) * 0.5;
    const lines = [];

    if (hasX) {
      let act0 = false, at0 = nl, from0 = nt, to0 = nb;
      let act1 = false, at1 = nmx, from1 = nt, to1 = nb;
      let act2 = false, at2 = nr, from2 = nt, to2 = nb;

      const hitX = (t, f, to) => {
        if (Math.abs(t - nl) <= EPS) {
          if (!act0) { act0 = true; at0 = t; }
          if (f < from0) from0 = f;
          if (to > to0) to0 = to;
        }
        if (Math.abs(t - nmx) <= EPS) {
          if (!act1) { act1 = true; at1 = t; }
          if (f < from1) from1 = f;
          if (to > to1) to1 = to;
        }
        if (Math.abs(t - nr) <= EPS) {
          if (!act2) { act2 = true; at2 = t; }
          if (f < from2) from2 = f;
          if (to > to2) to2 = to;
        }
      };

      hitX(MARGIN, 0, ph);
      hitX(pmx, 0, ph);
      hitX(pw - MARGIN, 0, ph);

      const nlMin = nl - EPS, nrMax = nr + EPS;
      for (let i = 0; i < n; i++) {
        const o = others[i];
        const ol = o[0], or = o[2];
        if (or < nlMin || ol > nrMax) continue;
        const ot = o[1], ob = o[3];
        hitX(ol, ot, ob);
        hitX((ol + or) * 0.5, ot, ob);
        hitX(or, ot, ob);
      }

      if (act0) lines.push({ kind: "v", at: at0, from: from0, to: to0 });
      if (act1 && (!act0 || Math.abs(at1 - at0) > EPS)) {
        lines.push({ kind: "v", at: at1, from: from1, to: to1 });
      }
      if (act2 && (!act0 || Math.abs(at2 - at0) > EPS) && (!act1 || Math.abs(at2 - at1) > EPS)) {
        lines.push({ kind: "v", at: at2, from: from2, to: to2 });
      }
    }

    if (hasY) {
      let act0 = false, at0 = nt, from0 = nl, to0 = nr;
      let act1 = false, at1 = nmy, from1 = nl, to1 = nr;
      let act2 = false, at2 = nb, from2 = nl, to2 = nr;

      const hitY = (t, f, to) => {
        if (Math.abs(t - nt) <= EPS) {
          if (!act0) { act0 = true; at0 = t; }
          if (f < from0) from0 = f;
          if (to > to0) to0 = to;
        }
        if (Math.abs(t - nmy) <= EPS) {
          if (!act1) { act1 = true; at1 = t; }
          if (f < from1) from1 = f;
          if (to > to1) to1 = to;
        }
        if (Math.abs(t - nb) <= EPS) {
          if (!act2) { act2 = true; at2 = t; }
          if (f < from2) from2 = f;
          if (to > to2) to2 = to;
        }
      };

      hitY(MARGIN, 0, pw);
      hitY(pmy, 0, pw);
      hitY(ph - MARGIN, 0, pw);

      const ntMin = nt - EPS, nbMax = nb + EPS;
      for (let i = 0; i < n; i++) {
        const o = others[i];
        const ot = o[1], ob = o[3];
        if (ob < ntMin || ot > nbMax) continue;
        const ol = o[0], or = o[2];
        hitY(ot, ol, or);
        hitY((ot + ob) * 0.5, ol, or);
        hitY(ob, ol, or);
      }

      if (act0) lines.push({ kind: "h", at: at0, from: from0, to: to0 });
      if (act1 && (!act0 || Math.abs(at1 - at0) > EPS)) {
        lines.push({ kind: "h", at: at1, from: from1, to: to1 });
      }
      if (act2 && (!act0 || Math.abs(at2 - at0) > EPS) && (!act1 || Math.abs(at2 - at1) > EPS)) {
        lines.push({ kind: "h", at: at2, from: from2, to: to2 });
      }
    }

    if (hasX && lefts.length + rights.length >= 2) {
      const gapStart = lines.length;
      const addGap = (x1, x2, y) => {
        for (let i = gapStart; i < lines.length; i++) {
          const g = lines[i];
          if (Math.abs(g.from[0] - x1) <= EPS && Math.abs(g.to[0] - x2) <= EPS &&
              Math.abs(g.from[1] - y) <= EPS) return;
        }
        lines.push({ kind: "gap", from: [x1, y], to: [x2, y] });
      };
      const midY = (t1, b1, t2, b2) =>
        ((t1 > t2 ? t1 : t2) + (b1 < b2 ? b1 : b2)) * 0.5;

      for (let i = 0; i < frontL.length; i++) {
        const b = frontL[i];
        if (!(b[1] < nb && b[3] > nt)) continue;
        for (let j = frontLIdx[i] + 1; j < lefts.length; j++) {
          const a = lefts[j];
          if (!overlapV(a, b)) continue;
          if (a[2] < b[0]) {
            if (a[1] < nb && a[3] > nt) {
              const g = b[0] - a[2];
              if (g > EPS && Math.abs((nl - b[2]) - g) <= EPS) {
                addGap(a[2], b[0], midY(a[1], a[3], b[1], b[3]));
                addGap(b[2], nl, midY(b[1], b[3], nt, nb));
              }
            }
            break;
          }
          if (a[0] < b[0]) break;
        }
      }

      for (let i = 0; i < frontR.length; i++) {
        const a = frontR[i];
        if (!(a[1] < nb && a[3] > nt)) continue;
        for (let j = frontRIdx[i] + 1; j < rights.length; j++) {
          const b = rights[j];
          if (!overlapV(a, b)) continue;
          if (b[0] > a[2]) {
            if (b[1] < nb && b[3] > nt) {
              const g = b[0] - a[2];
              if (g > EPS && Math.abs((a[0] - nr) - g) <= EPS) {
                addGap(nr, a[0], midY(nt, nb, a[1], a[3]));
                addGap(a[2], b[0], midY(a[1], a[3], b[1], b[3]));
              }
            }
            break;
          }
          if (b[2] > a[2]) break;
        }
      }

      for (let i = 0; i < frontL.length; i++) {
        const a = frontL[i];
        if (!(a[1] < nb && a[3] > nt)) continue;
        for (let j = 0; j < frontR.length; j++) {
          const b = frontR[j];
          if (!(b[1] < nb && b[3] > nt) || !overlapV(a, b)) continue;
          const gL = nl - a[2], gR = b[0] - nr;
          if (gL > EPS && gR > EPS && Math.abs(gL - gR) <= EPS) {
            addGap(a[2], nl, midY(a[1], a[3], nt, nb));
            addGap(nr, b[0], midY(nt, nb, b[1], b[3]));
          }
        }
      }
    }

    return { dx, dy, lines };
  }

  // Draw alignment and gap guides at 1 screen px width
  function guides(ctx, lines, scale, color) {
    if (!lines || lines.length === 0) return;
    const px = 1 / (scale || 1);
    const tick = 4 * px;
    ctx.save();
    ctx.strokeStyle = color || "#ff3b30";
    ctx.lineWidth = px;
    ctx.beginPath();
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.kind === "v") {
        ctx.moveTo(l.at, l.from);
        ctx.lineTo(l.at, l.to);
      } else if (l.kind === "h") {
        ctx.moveTo(l.from, l.at);
        ctx.lineTo(l.to, l.at);
      } else if (l.kind === "gap") {
        const x1 = l.from[0], y1 = l.from[1];
        const x2 = l.to[0], y2 = l.to[1];
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len > 0) {
          const tx = dy === 0 ? 0 : (-dy / len) * tick;
          const ty = dx === 0 ? 0 : (dx / len) * tick;
          ctx.moveTo(x1 - tx, y1 - ty);
          ctx.lineTo(x1 + tx, y1 + ty);
          ctx.moveTo(x2 - tx, y2 - ty);
          ctx.lineTo(x2 + tx, y2 + ty);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // Rotate a point [x, y, ...rest] clockwise by quarter * 90 degrees on page [w, h]
  function turn(point, page, quarter) {
    const x = point[0], y = point[1];
    const w = page[0], h = page[1];
    const q = ((quarter % 4) + 4) % 4;
    const out = point.slice();
    if (q === 1) {
      out[0] = h - y;
      out[1] = x;
    } else if (q === 2) {
      out[0] = w - x;
      out[1] = h - y;
    } else if (q === 3) {
      out[0] = y;
      out[1] = w - x;
    }
    return out;
  }

  // Return items matching the categories in the Set `what`
  function wipe(items, what) {
    const out = [];
    if (!items || !what || what.size === 0) return out;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let cat = null;
      if (it.t === "s") {
        cat = it.k === "marker" ? "marker" : it.k === "tape" ? "tape" : "pen";
      } else if (it.t === "x") {
        cat = it.bg ? "note" : "text";
      } else if (it.t === "i") {
        cat = "picture";
      } else if (it.t === "b") {
        cat = "table";
      } else if (it.t === "f") {
        cat = "file";
      }
      if (cat !== null && what.has(cat)) out.push(it);
    }
    return out;
  }

  return { snap, guides, turn, wipe };
})();
if (typeof module !== "undefined") module.exports = Align;
