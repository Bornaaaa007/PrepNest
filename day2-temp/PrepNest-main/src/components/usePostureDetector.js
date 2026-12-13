import { useEffect, useRef, useState } from 'react';
import { average, classify, createDebouncer, measure } from '../utils/posture';

// The model runs in the browser; no video leaves the device. To self-host the files, set these two variables.
const VERSION = '1.2.3'; // keep equal to @mediapipe/tasks-vision in package.json
const WASM = import.meta.env.VITE_POSE_WASM || `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = import.meta.env.VITE_POSE_MODEL || 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const EVERY_MS = 350; // about 3 checks a second keeps mid-range phones cool
const CALIBRATE = 10;

let loading; // the model is downloaded once per visit
function loadModel() {
  loading ||= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks(WASM);
    return PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numPoses: 1 });
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

/** status: off | loading | calibrating | on | failed. onEvent(type) is called for each new posture problem. */
export default function usePostureDetector(videoRef, { enabled, active }, onEvent) {
  const [status, setStatus] = useState('off');
  const handler = useRef(onEvent); handler.current = onEvent;
  const live = useRef(active); live.current = active;
  const base = useRef(null);

  useEffect(() => {
    if (!enabled) { setStatus('off'); return undefined; }
    let stopped = false; let timer;
    const samples = []; const debounce = createDebouncer();
    setStatus('loading');
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 20000); });
    Promise.race([loadModel(), timeout]).then((model) => {
      clearTimeout(timer);
      if (stopped) return;
      setStatus(base.current ? 'on' : 'calibrating');
      const loop = () => {
        if (stopped) return;
        const v = videoRef.current;
        if (live.current && v && v.readyState >= 2 && v.videoWidth) {
          try {
            const m = measure(model.detectForVideo(v, performance.now()).landmarks[0], v.videoWidth / v.videoHeight);
            if (!base.current) { // learn the user's own upright position first
              if (m) samples.push(m);
              if (samples.length >= CALIBRATE) { base.current = average(samples); samples.length = 0; setStatus('on'); }
            } else {
              const event = debounce(classify(m, base.current));
              if (event) handler.current(event);
            }
          } catch { setStatus('failed'); return; }
        }
        timer = setTimeout(loop, EVERY_MS);
      };
      loop();
    }).catch(() => { clearTimeout(timer); if (!stopped) setStatus('failed'); });
    return () => { stopped = true; clearTimeout(timer); };
  }, [enabled, videoRef]);

  // the loop reads base.current, so clearing it restarts calibration
  const recalibrate = () => { base.current = null; setStatus((s) => (s === 'on' ? 'calibrating' : s)); };
  return { status, recalibrate };
}
