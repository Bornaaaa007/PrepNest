import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import { useI18n } from '../i18n';

/**
 * Camera + microphone check for the interview.
 * Calls onChange({ ready, audioOnly }) whenever the state changes.
 * ready = mic works and the user has made a sound. Camera is optional (audio-only fallback).
 */
export default function DeviceCheck({ onChange }) {
  const { t } = useI18n();
  const videoRef = useRef(null);
  const stream = useRef(null);
  const raf = useRef(0);
  const ctx = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | asking | ok | denied | error
  const [audioOnly, setAudioOnly] = useState(false);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const downlink = typeof navigator !== 'undefined' ? navigator.connection?.downlink : undefined; // Chrome/Android only

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    ctx.current?.close?.();
    ctx.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    stop(); setStatus('asking'); setHeard(false); setLevel(0);
    let s; let noVideo = false;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 480 } });
    } catch (e1) {
      try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); noVideo = true; } // camera missing or blocked: audio-only fallback
      catch (e2) { setStatus(e2.name === 'NotAllowedError' ? 'denied' : 'error'); return; }
    }
    stream.current = s; setAudioOnly(noVideo); setStatus('ok');
    if (videoRef.current && !noVideo) videoRef.current.srcObject = s;
    // microphone level meter
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx.current = new AC();
    const analyser = ctx.current.createAnalyser();
    analyser.fftSize = 512;
    ctx.current.createMediaStreamSource(s).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
      setLevel(peak);
      if (peak > 0.12) setHeard(true);
      raf.current = requestAnimationFrame(tick);
    };
    tick();
  };

  useEffect(() => { onChange?.({ ready: status === 'ok' && heard, audioOnly }); }, [status, heard, audioOnly, onChange]);

  return (
    <div className="panel stack">
      {status === 'ok' && !audioOnly && <video ref={videoRef} autoPlay muted playsInline style={{ width: '100%', maxHeight: 280, borderRadius: 10, background: '#000', objectFit: 'cover' }} />}
      {status === 'ok' && audioOnly && <p className="panel rule" style={{ margin: 0 }}>{t('p2.dev.audioonly')}</p>}
      {status === 'ok' && (
        <div>
          <div className="progress" role="meter" aria-label={t('p2.dev.mic')} aria-valuenow={Math.round(level * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(100, level * 250)}%` }} /></div>
          <p className="muted" style={{ margin: '.4rem 0 0' }}>{heard ? t('p2.dev.heard') : t('p2.dev.speak')}</p>
        </div>
      )}
      {status === 'denied' && <p role="alert" style={{ color: 'var(--red)', fontWeight: 600 }}>{t('p2.dev.denied')}</p>}
      {status === 'error' && <p role="alert" style={{ color: 'var(--red)', fontWeight: 600 }}>{t('p2.dev.error')}</p>}
      {downlink !== undefined && <p className="muted" style={{ margin: 0 }}>{downlink >= 1.5 ? t('p2.dev.net.ok') : t('p2.dev.net.slow')} ({downlink} Mbps)</p>}
      <Button variant={status === 'ok' ? 'secondary' : 'primary'} onClick={start} loading={status === 'asking'}>{status === 'ok' ? t('p2.dev.recheck') : t('p2.dev.start')}</Button>
    </div>
  );
}