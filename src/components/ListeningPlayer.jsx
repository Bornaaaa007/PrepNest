import { useEffect, useRef, useState } from 'react';
import { Button, ProgressBar } from './ui';
import { useI18n } from '../i18n';

const MAX_PLAYS = 2;
const tts = typeof window !== 'undefined' && 'speechSynthesis' in window;

/** One voice per speaker where the device has them; otherwise the pitch tells the speakers apart. */
function pickVoices() {
  const english = window.speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
  const ranked = [...english].sort((a, b) => Number(/GB/i.test(b.lang)) - Number(/GB/i.test(a.lang)));
  return { A: ranked[0], B: ranked.find((v) => v.name !== ranked[0]?.name) };
}

/**
 * Plays the recording at test.audio when that file exists; otherwise reads the script with browser voices (FR-7.2).
 * Both are limited to two plays and cannot be rewound, as in the exam.
 */
export default function ListeningPlayer({ test, disabled, onUnavailable }) {
  const { t } = useI18n();
  const [source, setSource] = useState(test.audio ? 'checking' : 'voice'); // checking | file | voice
  const [plays, setPlays] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const audio = useRef(null);
  const run = useRef(0);

  useEffect(() => {
    if (!test.audio) return undefined;
    let on = true;
    fetch(test.audio, { method: 'HEAD' })
      .then((r) => on && setSource(r.ok && r.headers.get('content-type')?.startsWith('audio') ? 'file' : 'voice'))
      .catch(() => on && setSource('voice'));
    return () => { on = false; };
  }, [test.audio]);
  useEffect(() => { if (source === 'voice' && !tts) onUnavailable?.(); }, [source, onUnavailable]);
  useEffect(() => { if (tts) window.speechSynthesis.getVoices(); return () => { run.current += 1; if (tts) window.speechSynthesis.cancel(); }; }, []);
  useEffect(() => { if (disabled) { run.current += 1; if (tts) window.speechSynthesis.cancel(); audio.current?.pause(); setPlaying(false); } }, [disabled]);

  const speakLine = (i, token, voices) => {
    if (token !== run.current) return;
    if (i >= test.script.length) { setPlaying(false); setProgress(100); return; }
    const [who, line] = test.script[i];
    const u = new SpeechSynthesisUtterance(line);
    u.lang = 'en-GB'; u.rate = 0.92;
    if (voices[who]) u.voice = voices[who];
    u.pitch = voices.B ? 1 : who === 'A' ? 1 : 1.35;
    let done = false;
    const next = () => { if (done || token !== run.current) return; done = true; clearTimeout(guard); setProgress(Math.round(((i + 1) / test.script.length) * 100)); setTimeout(() => speakLine(i + 1, token, voices), 350); };
    const guard = setTimeout(next, 4000 + line.length * 120); // some browsers never report the end of a line
    u.onend = next; u.onerror = next;
    window.speechSynthesis.speak(u);
  };

  const play = () => {
    if (plays >= MAX_PLAYS || playing) return;
    setPlays(plays + 1); setPlaying(true); setProgress(0);
    if (source === 'file') { audio.current.currentTime = 0; audio.current.play().catch(() => { setPlaying(false); setPlays(plays); }); return; }
    window.speechSynthesis.cancel();
    speakLine(0, ++run.current, pickVoices());
  };

  if (source === 'voice' && !tts) return <p>{t('p4.ie.notts')}</p>;
  return (
    <div className="stack">
      <div className="row">
        <Button onClick={play} disabled={source === 'checking' || plays >= MAX_PLAYS || playing || disabled}>{playing ? t('p4.ie.playing') : t('p4.ie.play', { n: MAX_PLAYS - plays })}</Button>
        <span className="muted">{t(source === 'file' ? 'p7.audio.file' : 'p4.ie.play.hint')}</span>
      </div>
      {(playing || progress > 0) && <ProgressBar value={progress} max={100} label={t('p7.audio.progress')} />}
      {source === 'file' && (
        <audio ref={audio} src={test.audio} preload="auto" onEnded={() => { setPlaying(false); setProgress(100); }}
          onTimeUpdate={(e) => e.target.duration && setProgress(Math.round((e.target.currentTime / e.target.duration) * 100))} />
      )}
    </div>
  );
}
