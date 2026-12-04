// Posture rules (FR-6.11) on MediaPipe pose landmarks. Pure functions, so thresholds can be tuned and tested without a camera.
// Landmark ids: 0 nose, 7/8 ears, 11/12 shoulders. Coordinates are 0..1 of the video frame.
export const THRESHOLDS = {
  visibility: 0.5, // shoulders and nose must be at least this visible
  slouch: 0.82,    // head height above shoulders falls below 82% of the user's own starting posture
  tilt: 9,         // shoulder line rotates this many degrees from the start
  shift: 0.18,     // body moves sideways by this share of the frame
  turn: 0.28,      // nose moves off the middle of the ears by this share of ear distance
};

export function measure(lm, aspect = 4 / 3) {
  if (!lm?.length) return null;
  const [nose, earL, earR, sl, sr] = [lm[0], lm[7], lm[8], lm[11], lm[12]];
  const seen = (p) => p && (p.visibility ?? 1) >= THRESHOLDS.visibility && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  if (![nose, sl, sr].every(seen)) return null;
  const dx = (sl.x - sr.x) * aspect; const dy = sl.y - sr.y;
  const width = Math.hypot(dx, dy);
  if (width < 0.05) return null;
  const midX = (sl.x + sr.x) / 2; const midY = (sl.y + sr.y) / 2;
  const earSpan = earL && earR ? Math.abs(earL.x - earR.x) : 0;
  return {
    headHeight: (midY - nose.y) / width,
    tilt: (Math.atan(dy / (Math.abs(dx) || 1e-6)) * 180) / Math.PI,
    midX,
    turn: earSpan > 0.02 ? (nose.x - (earL.x + earR.x) / 2) / earSpan : 1, // ears collapse together when the head is turned far
  };
}

export const average = (list) => Object.fromEntries(Object.keys(list[0]).map((k) => [k, list.reduce((a, m) => a + m[k], 0) / list.length]));

/** Returns 'frame' | 'slouch' | 'lean' | 'away' | null for one video frame. */
export function classify(m, base) {
  if (!m) return 'frame';
  if (Math.abs(m.turn - base.turn) > THRESHOLDS.turn) return 'away';
  if (m.headHeight < base.headHeight * THRESHOLDS.slouch) return 'slouch';
  if (Math.abs(m.tilt - base.tilt) > THRESHOLDS.tilt || Math.abs(m.midX - base.midX) > THRESHOLDS.shift) return 'lean';
  return null;
}

/** Reports a problem once, after it lasts `hold` samples in a row; it can fire again only after it clears. */
export function createDebouncer(hold = 8) {
  let current = null; let count = 0; let fired = false;
  return (type) => {
    if (type !== current) { current = type; count = 0; fired = false; }
    count += 1;
    if (type && !fired && count >= hold) { fired = true; return type; }
    return null;
  };
}
