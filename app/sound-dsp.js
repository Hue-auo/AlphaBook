(() => {
  const PENS = {
    pencil:   { tex: 0.78, hopMs: 29, rate: 1.00, fiberMm: 0.21, bite: 0.44, biteHz: 6400, deskHz: 105, tapClick: 0.30, tapThump: 0.28, lift: 0.13, lpHz: 13800 },
    fountain: { tex: 0.62, hopMs: 27, rate: 1.03, fiberMm: 0.25, bite: 0.40, biteHz: 7800, deskHz: 118, tapClick: 0.36, tapThump: 0.16, lift: 0.14, lpHz: 13800 },
    ball:     { tex: 0.40, hopMs: 31, rate: 0.98, fiberMm: 0.36, bite: 0.18, biteHz: 4000, deskHz: 94,  tapClick: 0.30, tapThump: 0.36, lift: 0.08, lpHz: 8800 },
    brush:    { tex: 0.20, hopMs: 38, rate: 0.94, fiberMm: 0.60, bite: 0.04, biteHz: 2400, deskHz: 85,  tapClick: 0.03, tapThump: 0.09, lift: 0.04, lpHz: 3200 },
    marker:   { tex: 0.26, hopMs: 35, rate: 0.96, fiberMm: 0.45, bite: 0.09, biteHz: 2600, deskHz: 90,  tapClick: 0.12, tapThump: 0.24, lift: 0.07, lpHz: 4200 },
    eraser:   { tex: 0.72, hopMs: 32, rate: 0.95, fiberMm: 0.30, bite: 0.24, biteHz: 3200, deskHz: 88,  tapClick: 0.12, tapThump: 0.34, lift: 0.10, lpHz: 8400 },
    chalk:    { tex: 0.80, hopMs: 26, rate: 1.02, fiberMm: 0.15, bite: 0.56, biteHz: 5400, deskHz: 132, tapClick: 0.44, tapThump: 0.22, lift: 0.15, lpHz: 11000 },
  };
  const PAPER = {
    smooth: { gain: 0.78, hop: 1.18, shelf: -0.24, fiber: 1.35, desk: 0.86 },
    plain:  { gain: 1.00, hop: 1.00, shelf: 0.0,   fiber: 1.00, desk: 1.00 },
    rough:  { gain: 1.20, hop: 0.82, shelf: 0.26,  fiber: 0.70, desk: 1.12 },
  };

  const ULAW_LUT = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const y = i / 127.5 - 1.0;
    ULAW_LUT[i] = (y < 0 ? -1 : 1) * (Math.pow(256, Math.abs(y)) - 1) / 255;
  }

  function parseBank(buf) {
    const ab = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const dv = new DataView(ab);
    if (dv.byteLength < 12) return null;
    if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== "ABSG") return null;
    const sr = dv.getUint16(6, true), penCount = dv.getUint16(8, true), flags = dv.getUint16(10, true);
    let pos = 12, totalGrains = 0;
    const meta = [];
    for (let i = 0; i < penCount; i++) {
      let id = "";
      for (let c = 0; c < 8; c++) { const ch = dv.getUint8(pos + c); if (ch) id += String.fromCharCode(ch); }
      const nb = dv.getUint16(pos + 8, true), nd = dv.getUint16(pos + 10, true), nu = dv.getUint16(pos + 12, true);
      meta.push({ id, nb, nd, nu });
      totalGrains += nb + nd + nu;
      pos += 16;
    }
    const descStart = pos, dataStart = descStart + totalGrains * 12;
    const raw = flags === 1 ? new Uint8Array(ab, dataStart) : new Int16Array(ab, dataStart);
    const samples = new Float32Array(raw.length);
    if (flags === 1) { for (let i = 0; i < raw.length; i++) samples[i] = ULAW_LUT[raw[i]]; }
    else { for (let i = 0; i < raw.length; i++) samples[i] = raw[i] / 32768; }
    const pens = {};
    let gIdx = 0;
    for (const m of meta) {
      const readGroup = (cnt) => {
        const arr = [];
        for (let k = 0; k < cnt; k++) {
          const o = descStart + gIdx * 12;
          arr.push({ off: dv.getUint32(o, true), len: dv.getUint16(o + 4, true), sb: dv.getUint8(o + 6), pb: dv.getUint8(o + 7), rms: dv.getUint16(o + 8, true) / 32768, cent: dv.getUint16(o + 10, true) });
          gIdx++;
        }
        return arr;
      };
      pens[m.id] = { body: readGroup(m.nb), down: readGroup(m.nd), up: readGroup(m.nu) };
    }
    return { sr, samples, pens };
  }

  function makeBq() { return { b0: 0, b1: 0, b2: 0, a1: 0, a2: 0, z1: 0, z2: 0 }; }
  function setBP(bq, freq, q, fs) {
    const f = Math.max(40, Math.min(fs * 0.42, freq)), w = 6.2831853 * f / fs, a = Math.sin(w) / (2 * q), a0 = 1 + a;
    bq.b0 = a / a0; bq.b1 = 0; bq.b2 = -a / a0; bq.a1 = -2 * Math.cos(w) / a0; bq.a2 = (1 - a) / a0;
  }
  function setLP(bq, freq, q, fs) {
    const f = Math.max(40, Math.min(fs * 0.42, freq)), w = 6.2831853 * f / fs, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
    bq.b0 = (1 - c) * 0.5 / a0; bq.b1 = (1 - c) / a0; bq.b2 = bq.b0; bq.a1 = -2 * c / a0; bq.a2 = (1 - a) / a0;
  }
  function setHP(bq, freq, q, fs) {
    const f = Math.max(40, Math.min(fs * 0.42, freq)), w = 6.2831853 * f / fs, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
    bq.b0 = (1 + c) * 0.5 / a0; bq.b1 = -(1 + c) / a0; bq.b2 = bq.b0; bq.a1 = -2 * c / a0; bq.a2 = (1 - a) / a0;
  }
  function runBq(bq, x) {
    const y = bq.b0 * x + bq.z1;
    bq.z1 = bq.b1 * x - bq.a1 * y + bq.z2;
    bq.z2 = bq.b2 * x - bq.a2 * y;
    return y;
  }

  class Scratch {
    constructor(rate, seed = 1, bankBuf = null) {
      this.rate = rate;
      this.s = seed >>> 0 || 1;
      this.v = this.p = this.toV = this.toP = this.env = 0;
      this.down = false;
      this.left = 0;
      this.dist = 0;
      this.nextFiber = 0.2;
      this.biteEnv = 0;
      this.biteSign = 1;
      this.tapClickEnv = this.tapClickAtt = this.tapThumpEnv = this.liftEnv = 0;
      this.pink1 = this.pink2 = this.lp = this.dcX = this.dcY = this.prev = 0;
      this.bank = bankBuf ? parseBank(bankBuf) : null;
      this.voices = [];
      for (let i = 0; i < 6; i++) this.voices.push({ on: false, off: 0, len: 0, pos: 0, step: 1, gain: 0 });
      this.recent = new Int16Array(8).fill(-1);
      this.recentPtr = 0;
      this.hopRemain = 0;
      this.biteBP = makeBq(); this.deskLP = makeBq(); this.liftHP = makeBq(); this.outLP = makeBq();
      this.dlyLen = Math.ceil(rate * 0.025);
      this.dly = new Float32Array(this.dlyLen);
      this.dlyPtr = 0;
      this.t1 = Math.max(1, Math.round(rate * 0.0055));
      this.t2 = Math.max(1, Math.round(rate * 0.0119));
      this.t3 = Math.max(1, Math.round(rate * 0.0193));
      this.cnt = 0;
      this.kind = "pencil";
      this.paper = "plain";
      this.set();
    }
    loadBank(buf) { this.bank = parseBank(buf); }
    set(kind = this.kind, paper = this.paper) {
      this.kind = PENS[kind] ? kind : "pencil";
      this.paper = PAPER[paper] ? paper : "plain";
      this.k = PENS[this.kind];
      this.f = PAPER[this.paper];
      this._updFilters();
    }
    _updFilters() {
      const k = this.k, R = this.rate, sp = Math.min(1.5, this.v / 180);
      setBP(this.biteBP, k.biteHz * (0.86 + 0.28 * sp), 1.55, R);
      setLP(this.deskLP, k.deskHz * (0.9 + 0.2 * this.p), 0.82, R);
      setHP(this.liftHP, 4200, 0.707, R);
      setLP(this.outLP, k.lpHz, 0.707, R);
    }
    rand() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s / 4294967296; }
    _pickBody(v, p) {
      if (!this.bank) return null;
      const penBank = this.bank.pens[this.kind] || this.bank.pens.pencil;
      if (!penBank || !penBank.body.length) return null;
      const arr = penBank.body;
      const sBin = v < 110 ? 0 : v < 200 ? 1 : 2;
      const pBin = p < 0.42 ? 0 : p < 0.65 ? 1 : 2;
      let best = -1, bestScore = 1e9;
      for (let tries = 0; tries < 14; tries++) {
        const idx = (this.rand() * arr.length) | 0;
        let used = false;
        for (let r = 0; r < 8; r++) { if (this.recent[r] === idx) { used = true; break; } }
        if (used) continue;
        const g = arr[idx];
        const sc = Math.abs(g.sb - sBin) * 1.1 + Math.abs(g.pb - pBin) * 0.9 + this.rand() * 0.7;
        if (sc < bestScore) { bestScore = sc; best = idx; }
      }
      if (best < 0) best = (this.rand() * arr.length) | 0;
      this.recent[this.recentPtr] = best;
      this.recentPtr = (this.recentPtr + 1) & 7;
      return arr[best];
    }
    _spawnBody(g, gain, rateMul) {
      let slot = null;
      for (let i = 0; i < this.voices.length; i++) { if (!this.voices[i].on) { slot = this.voices[i]; break; } }
      if (!slot) slot = this.voices[0];
      slot.on = true; slot.off = g.off; slot.len = g.len; slot.pos = 0;
      slot.step = (this.bank.sr / this.rate) * rateMul; slot.gain = gain;
    }
    press(p) {
      this.down = true;
      this.toP = this.p = Math.min(1, Math.max(0.05, p || 0.5));
      this.left = 1;
      this.hopRemain = 0;
      const sc = (0.35 + 0.65 * this.p) * this.f.gain;
      this.tapClickEnv = this.k.tapClick * sc;
      this.tapClickAtt = 0;
      this.tapThumpEnv = this.k.tapThump * sc * this.f.desk;
    }
    move(speed, p) {
      this.toV = Math.min(1500, Math.max(0, speed || 0));
      if (p != null) this.toP = Math.min(1, Math.max(0.05, p));
      this.left = 1;
    }
    lift() {
      if (this.down) this.liftEnv = this.k.lift * (0.35 + 0.65 * this.p) * this.f.gain;
      this.down = false;
      this.toV = 0;
    }
    get quiet() {
      if (this.down || this.env > 1e-4 || this.biteEnv > 1e-4 || this.tapClickEnv > 1e-4 || this.tapThumpEnv > 1e-4 || this.liftEnv > 1e-4) return false;
      for (let i = 0; i < this.voices.length; i++) if (this.voices[i].on) return false;
      return Math.abs(this.prev) < 1e-5;
    }
    render(out, gain = 1) {
      const R = this.rate, dt = 1 / R, k = this.k, f = this.f;
      const nNorm = Math.sqrt(R / 48000);
      const up = 1 - Math.exp(-dt / 0.0045), dn = 1 - Math.exp(-dt / 0.018);
      const pSm = 1 - Math.exp(-dt / 0.010), stop = dt / 0.085;
      const envUp = 1 - Math.exp(-dt / 0.0035), envDn = 1 - Math.exp(-dt / 0.0065);
      const cBite = Math.exp(-dt / 0.00022);
      const cClickAtt = 1 - Math.exp(-dt / 0.0007), cClick = Math.exp(-dt / 0.0022), cThump = Math.exp(-dt / 0.009), cLift = Math.exp(-dt / 0.0095);
      const cPink1 = Math.exp(-dt / 0.00045), cPink2 = Math.exp(-dt / 0.0020);
      const cShelf = 1 - Math.exp(-6.2831853 * 3600 * dt);
      const cDc = Math.exp(-6.2831853 * 26 * dt);
      const samps = this.bank ? this.bank.samples : null;
      const dly = this.dly, dLen = this.dlyLen;

      for (let i = 0; i < out.length; i++) {
        if ((this.cnt & 31) === 0) this._updFilters();
        this.cnt++;

        this.left -= stop; if (this.left <= 0) this.toV = 0;
        this.v += (this.toV - this.v) * (this.toV > this.v ? up : dn);
        this.p += (this.toP - this.p) * pSm;

        const moving = this.down && this.v > 3.5;
        const targetEnv = moving ? Math.min(1.25, Math.pow(this.v / 155, 0.60) * (0.35 + 0.65 * this.p) * f.gain) : 0;
        this.env += (targetEnv - this.env) * (targetEnv > this.env ? envUp : envDn);

        if (samps && moving) {
          this.hopRemain--;
          if (this.hopRemain <= 0) {
            const g = this._pickBody(this.v, this.p);
            if (g) {
              const rateMul = k.rate * (0.93 + 0.14 * Math.min(1.5, this.v / 220)) * (0.96 + 0.08 * this.rand());
              const gGain = k.tex * (0.62 + 0.76 * g.rms) * (0.80 + 0.40 * this.rand());
              this._spawnBody(g, gGain, rateMul);
            }
            const speedScale = Math.max(0.42, Math.min(1.45, 165 / (this.v + 55)));
            const hopSec = (k.hopMs * 0.001) * f.hop * speedScale * (0.76 + 0.48 * this.rand());
            this.hopRemain = Math.max(Math.round(R * 0.009), Math.round(R * hopSec));
          }
        }
        let texSig = 0;
        if (samps) {
          for (let j = 0; j < this.voices.length; j++) {
            const vc = this.voices[j];
            if (!vc.on) continue;
            const idx = vc.pos | 0;
            if (idx >= vc.len - 1) { vc.on = false; continue; }
            const frac = vc.pos - idx;
            const u = vc.pos / vc.len;
            texSig += (samps[vc.off + idx] + (samps[vc.off + idx + 1] - samps[vc.off + idx]) * frac) * (0.5 - 0.5 * Math.cos(6.2831853 * u)) * vc.gain * this.env;
            vc.pos += vc.step;
          }
        }
        this.lp += (texSig - this.lp) * cShelf;
        texSig = texSig + (texSig - this.lp) * f.shelf;

        const wn = (this.rand() * 2 - 1) * nNorm;
        this.pink1 = cPink1 * this.pink1 + (1 - cPink1) * wn;
        this.pink2 = cPink2 * this.pink2 + (1 - cPink2) * this.pink1;
        const pn = (this.pink1 * 0.55 + this.pink2 * 0.45) * 2.2;

        if (moving) {
          this.dist += this.v * dt;
          if (this.dist >= this.nextFiber) {
            this.dist = 0;
            this.nextFiber = k.fiberMm * f.fiber * (0.45 + 1.25 * this.rand());
            const u = this.rand();
            this.biteEnv = Math.min(2.0, this.biteEnv + (u * u * 1.2 + 0.16) * k.bite * this.env);
            this.biteSign = this.rand() < 0.5 ? -1 : 1;
          }
        }
        let biteExc = 0;
        if (this.biteEnv > 1e-4) {
          biteExc = (this.biteSign * 0.35 + wn * 0.65) * this.biteEnv;
          this.biteEnv *= cBite;
        } else this.biteEnv = 0;

        const biteSig = runBq(this.biteBP, biteExc * 0.90);
        const thumpSig = this.tapThumpEnv > 1e-4 ? runBq(this.deskLP, pn * this.tapThumpEnv * 4.8) : runBq(this.deskLP, 0);
        let trans = thumpSig;
        if (this.tapClickEnv > 1e-4) {
          this.tapClickAtt += (1 - this.tapClickAtt) * cClickAtt;
          trans += wn * this.tapClickEnv * this.tapClickAtt * 0.48;
          this.tapClickEnv *= cClick;
        } else this.tapClickEnv = 0;
        if (this.tapThumpEnv > 1e-4) this.tapThumpEnv *= cThump; else this.tapThumpEnv = 0;
        if (this.liftEnv > 1e-4) {
          trans += runBq(this.liftHP, wn * this.liftEnv * 0.42);
          this.liftEnv *= cLift;
        } else this.liftEnv = 0;

        let y = texSig * 0.90 + biteSig * 0.38 + trans;

        const dp = this.dlyPtr;
        const r1 = dly[(dp - this.t1 + dLen) % dLen];
        const r2 = dly[(dp - this.t2 + dLen) % dLen];
        const r3 = dly[(dp - this.t3 + dLen) % dLen];
        dly[dp] = y;
        this.dlyPtr = (dp + 1) % dLen;
        y = y + (r1 * 0.048 - r2 * 0.032 + r3 * 0.020);

        const lpOut = runBq(this.outLP, y);
        const dc = lpOut - this.dcX + cDc * this.dcY;
        this.dcX = lpOut; this.dcY = dc;
        let sOut = dc * gain * 1.0;
        if (sOut > 0.85 || sOut < -0.85) sOut = Math.tanh(sOut);
        this.prev = sOut;
        out[i] = sOut;
      }
      if (this.quiet) {
        this.pink1 = this.pink2 = this.lp = this.dcX = this.dcY = this.prev = this.biteEnv = 0;
        this.biteBP.z1 = this.biteBP.z2 = this.deskLP.z1 = this.deskLP.z2 = 0;
        this.liftHP.z1 = this.liftHP.z2 = this.outLP.z1 = this.outLP.z2 = 0;
        dly.fill(0);
      }
      return out;
    }
  }

  if (typeof registerProcessor === "function") {
    registerProcessor("pen-scratch", class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.a = new Scratch(sampleRate, (Math.random() * 4294967295) >>> 0);
        this.g = 0.5;
        this.port.onmessage = ({ data: d }) => {
          if (!d) return;
          if (d.bank) this.a.loadBank(d.bank);
          if (d.vol != null) this.g = d.vol;
          if (d.kind) this.a.set(d.kind, d.paper);
          if (d.press != null) this.a.press(d.press);
          if (d.v != null) this.a.move(d.v, d.p);
          if (d.lift) this.a.lift();
        };
      }
      process(_, [o]) {
        if (this.a.quiet) return true;
        this.a.render(o[0], this.g);
        for (let c = 1; c < o.length; c++) o[c].set(o[0]);
        return true;
      }
    });
  } else if (typeof module === "object") {
    module.exports = { Scratch, PENS, PAPER, parseBank };
  }
})();
