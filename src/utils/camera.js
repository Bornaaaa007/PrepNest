// Camera feedback logic: posture (good / normal / bad), eye contact, eyes closed, smile, head direction.
// Pure JavaScript with no browser APIs, so it can be tested without a camera.
// Input: MediaPipe landmarks, pose (33 points) and face (478 points, including the iris).
// Everything is measured against the person's own calibration (a few seconds sitting upright),
// so it adapts to each desk, camera height and body.

export const SETTINGS = {
  // Posture: how far from your calibrated position counts as a "full" deviation. Smaller = stricter.
  tol: { shoulders: 8, head_tilt: 10, off_center: 0.25, too_close: 0.2, too_far: 0.3, slouching: 0.1, head_forward: 0.12 },
  goodMax: 0.6,        // posture score below this = good
  normalMax: 1.1,      // below this = normal, above = bad
  smoothMs: 2000,      // posture is averaged over this window so it does not flicker
  badAlertMs: 10000,   // alert after this long in continuous BAD posture
  recoverMs: 3000,     // posture must be OK this long to reset the alert timer
  calibMs: 5000,
  // Face and eyes (relative to calibration)
  closedRatio: 0.65,   // eyes "closed" if openness < this x baseline
  yawTol: 0.07, pitchTol: 0.05, irisXTol: 0.06, irisYTol: 0.12,
  smileWidth: 1.08, smileLift: 0.006,
  longCloseMs: 1000,   // eyes closed longer than this = no eye contact
  awayMinSec: 3,       // report "looked away" periods longer than this
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const baseOf = (samples) => Object.fromEntries(Object.keys(samples[0]).map((k) => [k, median(samples.map((s) => s[k]))]));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lineAngle = (a, b) => { if (a[0] > b[0]) [a, b] = [b, a]; return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; };

/** lm: array of {x, y, visibility} (normalised 0..1); w, h: video size in pixels. Returns null if the upper body is not visible. */
export function poseFeatures(lm, w, h) {
  if (!lm || lm.length < 13) return null;
  const NOSE = 0, LEYE = 3, REYE = 6, LEAR = 7, REAR = 8, LSH = 11, RSH = 12;
  if (Math.min(...[LSH, RSH, NOSE].map((i) => lm[i].visibility ?? 1)) < 0.5) return null;
  const pt = (i) => [lm[i].x * w, lm[i].y * h];
  const ls = pt(LSH), rs = pt(RSH), nose = pt(NOSE);
  const sw = dist(ls, rs);
  if (sw < 1) return null;
  const mid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  return {
    tilt: lineAngle(ls, rs),
    head_tilt: lineAngle(pt(LEAR), pt(REAR)),
    offset: (nose[0] - mid[0]) / sw,
    close: sw / w,
    drop: (mid[1] - nose[1]) / sw,
    face: dist(pt(LEYE), pt(REYE)) / sw,
  };
}

/** lm: 478 face landmarks (needs the iris points 468 to 477). */
export function faceFeatures(lm, w, h) {
  if (!lm || lm.length < 478) return null;
  const P = (i) => [lm[i].x * w, lm[i].y * h];
  const d = (a, b) => dist(P(a), P(b));
  const faceW = d(234, 454), faceH = d(10, 152);
  if (faceW < 1 || faceH < 1) return null;
  const ear = (i) => (d(i[1], i[5]) + d(i[2], i[4])) / (2 * d(i[0], i[3]) + 1e-6);
  const earV = (ear([33, 160, 158, 133, 153, 144]) + ear([362, 385, 387, 263, 373, 380])) / 2;
  const irisX = (outer, inner, iris) => (P(iris)[0] - P(outer)[0]) / (P(inner)[0] - P(outer)[0] + 1e-6);
  const irisY = (up, low, iris) => (P(iris)[1] - P(up)[1]) / (P(low)[1] - P(up)[1] + 1e-6);
  const ix = (irisX(33, 133, 468) + irisX(263, 362, 473)) / 2;
  const iy = Math.min(1.5, Math.max(-0.5, (irisY(159, 145, 468) + irisY(386, 374, 473)) / 2));
  const nose = P(1);
  const cornersY = (P(61)[1] + P(291)[1]) / 2;
  const lipsY = (P(13)[1] + P(14)[1]) / 2;
  return {
    ear: earV, ix, iy,
    yaw: (nose[0] - P(234)[0]) / faceW - 0.5,
    pitch: (nose[1] - P(10)[1]) / faceH - 0.55,
    mouth_w: d(61, 291) / faceW,
    lift: (lipsY - cornersY) / faceH,
  };
}

export function postureDeviations(f, b, tol = SETTINGS.tol) {
  return {
    shoulders: Math.abs(f.tilt - b.tilt) / tol.shoulders,
    head_tilt: Math.abs(f.head_tilt - b.head_tilt) / tol.head_tilt,
    off_center: Math.abs(f.offset - b.offset) / tol.off_center,
    too_close: Math.max(0, f.close / b.close - 1) / tol.too_close,
    too_far: Math.max(0, 1 - f.close / b.close) / tol.too_far,
    slouching: Math.max(0, 1 - f.drop / b.drop) / tol.slouching,
    head_forward: Math.max(0, f.face / b.face - 1) / tol.head_forward,
  };
}

const labelOf = (score, S) => (score < S.goodMax ? 'good' : score < S.normalMax ? 'normal' : 'bad');
const avgOf = (a) => a.reduce((x, y) => x + y, 0) / a.length;

export class CameraAnalyzer {
  constructor(settings = {}) {
    this.S = { ...SETTINGS, ...settings, tol: { ...SETTINGS.tol, ...(settings.tol || {}) } };
    this.rows = []; this.away = []; this.t0 = null; this.lastLog = 0; this.awayStart = null;
    this.recalibrate();
  }

  /** Back to calibration (keeps everything recorded so far). */
  recalibrate() {
    this.state = 'calibrating'; this.calibStart = null; this.poseSamples = []; this.faceSamples = [];
    this.pbase = this.fbase = null; this.win = []; this.contactWin = [];
    this.closedSince = null; this.lastContact = true; this.badSince = null; this.okSince = null; this.alertOn = false;
  }

  /** frame: { pose, face, w, h, now } with now in milliseconds. Returns the live state. */
  ingest({ pose, face, w, h, now }) {
    const S = this.S;
    const pf = poseFeatures(pose, w, h);
    const ff = faceFeatures(face, w, h);

    if (this.state === 'calibrating') {
      if (this.calibStart == null) this.calibStart = now;
      if (pf) this.poseSamples.push(pf);
      if (ff) this.faceSamples.push(ff);
      if (now - this.calibStart >= S.calibMs) {
        if (this.poseSamples.length >= 8 && this.faceSamples.length >= 8) {
          this.pbase = baseOf(this.poseSamples); this.fbase = baseOf(this.faceSamples);
          this.state = 'on'; this.win = [];
          if (this.t0 == null) this.t0 = now;
          this.lastLog = now;
        } else { this.calibStart = now; this.poseSamples = []; this.faceSamples = []; } // could not see you well enough: try again
      }
      return { state: 'calibrating', progress: Math.min(1, (now - this.calibStart) / S.calibMs) };
    }

    // ---- posture ----
    let posture = null, issue = '', score = null, avgDevs = null;
    if (pf) {
      const devs = postureDeviations(pf, this.pbase, S.tol);
      const vals = Object.values(devs);
      const s = 0.8 * Math.max(...vals) + 0.2 * avgOf(vals);
      this.win.push({ now, s, devs });
      while (this.win.length && now - this.win[0].now > S.smoothMs) this.win.shift();
      score = avgOf(this.win.map((x) => x.s));
      avgDevs = Object.fromEntries(Object.keys(devs).map((k) => [k, avgOf(this.win.map((x) => x.devs[k]))]));
      posture = labelOf(score, S);
      const worst = Object.keys(avgDevs).reduce((a, b) => (avgDevs[a] >= avgDevs[b] ? a : b));
      issue = avgDevs[worst] > 0.7 ? worst : '';
    }

    // ---- face and eyes ----
    let contact = false, closed = false, smiling = false, head = 'none';
    if (ff) {
      const fb = this.fbase;
      closed = ff.ear < fb.ear * S.closedRatio;
      const dyaw = ff.yaw - fb.yaw, dpitch = ff.pitch - fb.pitch;
      head = Math.abs(dyaw) > S.yawTol ? 'turned' : dpitch > S.pitchTol ? 'down' : dpitch < -S.pitchTol ? 'up' : 'facing';
      if (closed) {
        if (this.closedSince == null) this.closedSince = now;
        contact = now - this.closedSince < S.longCloseMs ? this.lastContact : false; // a blink is not looking away
      } else {
        this.closedSince = null;
        const gazeOk = Math.abs(ff.ix - fb.ix) < S.irisXTol && Math.abs(ff.iy - fb.iy) < S.irisYTol;
        contact = head === 'facing' && gazeOk;
        this.lastContact = contact;
      }
      smiling = ff.mouth_w / fb.mouth_w > S.smileWidth && ff.lift - fb.lift > S.smileLift;
    } else this.closedSince = null;
    this.contactWin.push({ now, v: contact });
    while (this.contactWin.length && now - this.contactWin[0].now > 1000) this.contactWin.shift();
    const contactS = this.contactWin.filter((x) => x.v).length / this.contactWin.length > 0.5;

    // ---- sustained bad posture alert ----
    let newAlert = false;
    if (posture) {
      if (posture === 'bad') { this.okSince = null; if (this.badSince == null) this.badSince = now; }
      else {
        if (this.okSince == null) this.okSince = now;
        if (this.badSince != null && now - this.okSince >= S.recoverMs) { this.badSince = null; this.alertOn = false; }
      }
    }
    const active = this.badSince != null && now - this.badSince >= S.badAlertMs;
    if (active && !this.alertOn) newAlert = true; // fires once per bad stretch
    this.alertOn = active;

    // ---- looked-away periods (eye contact lost for a while) ----
    const elapsed = (now - this.t0) / 1000;
    if (!contactS && this.awayStart == null) this.awayStart = elapsed;
    else if (contactS && this.awayStart != null) {
      if (elapsed - this.awayStart >= S.awayMinSec) this.away.push({ at: Math.round(this.awayStart), len: Math.round(elapsed - this.awayStart) });
      this.awayStart = null;
    }

    // ---- one record per second ----
    if (now - this.lastLog >= 1000) {
      this.lastLog = now;
      this.rows.push({ t: Math.round(elapsed), posture, issue, contact: contactS, closed, smiling });
    }

    return { state: 'on', posture, issue, score, eyeContact: contactS, eyesClosed: closed, smiling, head, alert: active, newAlert, devs: avgDevs };
  }

  /** Start row of the next answer: pass it to summary(from) to measure only that answer. */
  mark() { return this.rows.length; }

  /** The camera summary saved on the interview report. Null if too little was recorded. */
  summary(from = 0) {
    const rows = this.rows.slice(from);
    if (rows.length < 5) return null;
    const fidgetCount = rows.filter((r, i) => i > 0 && r.posture === 'bad' && rows[i - 1].posture !== 'bad').length;
    const pr = rows.filter((r) => r.posture);
    const pct = (arr, f) => (arr.length ? Math.round((100 * arr.filter(f).length) / arr.length) : 0);
    const issues = {};
    pr.forEach((r) => { if (r.posture === 'bad' && r.issue) issues[r.issue] = (issues[r.issue] || 0) + 1; });
    return {
      version: 1,
      seconds: rows.length,
      fidgetCount,
      postureGoodPct: pct(pr, (r) => r.posture === 'good'),
      postureNormalPct: pct(pr, (r) => r.posture === 'normal'),
      postureBadPct: pct(pr, (r) => r.posture === 'bad'),
      alerts: [],
      topIssues: Object.entries(issues).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([issue, sec]) => ({ issue, sec })),
      eyeContactPct: pct(rows, (r) => r.contact),
      eyesClosedPct: pct(rows, (r) => r.closed),
      smilePct: pct(rows, (r) => r.smiling),
      lookedAway: this.away.slice(0, 10),
    };
  }
}