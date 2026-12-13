import { useEffect, useRef, useState } from 'react';
import { CameraAnalyzer } from '../utils/camera';

// Posture + face/eye feedback from the webcam, all on the user's device (video never leaves the browser).
// Uses the MediaPipe Tasks Vision package already in this project: a pose model and a face model.
// To serve the model files yourself, set VITE_POSE_WASM, VITE_POSE_MODEL and VITE_FACE_MODEL in .env.local.
const VERSION = '1.2.3'; // keep equal to @mediapipe/tasks-vision in package.json
const WASM = import.meta.env.VITE_POSE_WASM || `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const POSE_MODEL = import.meta.env.VITE_POSE_MODEL || 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const FACE_MODEL = import.meta.env.VITE_FACE_MODEL || 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const EVERY_MS = 250;

let loading = null;
function loadModels() {
  loading ||= (async () => {
    const { FilesetResolver, PoseLandmarker, FaceLandmarker } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks(WASM);
    const [pose, face] = await Promise.all([
      PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: POSE_MODEL }, runningMode: 'VIDEO', numPoses: 1 }),
      FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: FACE_MODEL }, runningMode: 'VIDEO', numFaces: 1 }),
    ]);
    return { pose, face };
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

/**
 * videoRef: the <video> showing the user's camera.
 * { enabled, active }: enabled = models loaded and loop running; active = currently measuring (not paused).
 * onAlert(): called once when posture has been bad for 10 seconds in a row.
 * Returns { status: off | loading | calibrating | on | failed, live, recalibrate, getSummary }.
 */
export default function useCameraMonitor(videoRef, { enabled, active }, onAlert) {
  const [status, setStatus] = useState('off');
  const [live, setLive] = useState(null);
  const analyzer = useRef(null);
  if (!analyzer.current) analyzer.current = new CameraAnalyzer(); // survives pauses and the audio-only switch
  const activeRef = useRef(active); activeRef.current = active;
  const alertRef = useRef(onAlert); alertRef.current = onAlert;

  useEffect(() => {
    if (!enabled) { setStatus((s) => (s === 'on' || s === 'calibrating' ? s : 'off')); return undefined; }
    let stopped = false; let timer; let lastKey = '';
    setStatus('loading');
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 25000); });
    Promise.race([loadModels(), timeout]).then((models) => {
      clearTimeout(timer);
      if (stopped) return;
      setStatus(analyzer.current.state === 'on' ? 'on' : 'calibrating');
      const loop = () => {
        if (stopped) return;
        const v = videoRef.current;
        if (activeRef.current && v && v.readyState >= 2 && v.videoWidth) {
          try {
            const now = performance.now();
            const pose = models.pose.detectForVideo(v, now).landmarks?.[0] || null;
            const face = models.face.detectForVideo(v, now).faceLandmarks?.[0] || null;
            const r = analyzer.current.ingest({ pose, face, w: v.videoWidth, h: v.videoHeight, now });
            if (r.state === 'on') {
              setStatus('on');
              if (r.newAlert) alertRef.current?.();
              const key = `${r.posture}|${r.issue}|${r.eyeContact}|${r.smiling}|${r.eyesClosed}|${r.head}`;
              if (key !== lastKey) { lastKey = key; setLive({ posture: r.posture, issue: r.issue, eyeContact: r.eyeContact, smiling: r.smiling, eyesClosed: r.eyesClosed, head: r.head }); }
            } else setStatus('calibrating');
          } catch { setStatus('failed'); return; }
        }
        timer = setTimeout(loop, EVERY_MS);
      };
      loop();
    }).catch(() => { clearTimeout(timer); if (!stopped) setStatus('failed'); });
    return () => { stopped = true; clearTimeout(timer); };
  }, [enabled, videoRef]);

  const recalibrate = () => { analyzer.current.recalibrate(); setLive(null); setStatus((s) => (s === 'on' ? 'calibrating' : s)); };
  const getSummary = (from = 0) => analyzer.current.summary(from);
  const mark = () => analyzer.current.mark();
  return { status, live, recalibrate, getSummary, mark };
}