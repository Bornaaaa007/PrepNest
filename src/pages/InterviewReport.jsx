import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { flagInterview, getInterview, getInterviewReport, rateInterview, recordings } from '../api/part3';
import { getBackendReport } from '../api/backendSession';
import { Badge, Button, EmptyState, Field, Loading, ProgressBar } from '../components/ui';
import { findDesignation, findEmployer } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const tone = { correct: '', acceptable: 'amber', weak: 'red', skipped: 'red' };

function Metric({ label, value, sub }) {
  return <div className="stat"><b>{value ?? '-'}</b>{label}{sub && <div className="muted" style={{ fontSize: '.8rem' }}>{sub}</div>}</div>;
}
function Bar({ label, value }) {
  return <div><div className="row between"><span>{label}</span><b>{value}%</b></div><ProgressBar value={value} max={100} label={label} /></div>;
}

/** Interview report (requirements 4.6.4): overall score, answer-by-answer evaluation, delivery metrics, transcript, recording. */
export default function InterviewReport() {
  const { id } = useParams();
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const [r, setR] = useState(undefined);
  const [rating, setRating] = useState(null);
  const [video, setVideo] = useState(() => recordings.get(id) || null);
  const [flagNote, setFlagNote] = useState('');
  const [server, setServer] = useState(null); // the backend's report (GET /reports/{id}), null if this interview had no backend session
  useEffect(() => { getInterviewReport(user.id, id).then((x) => { setR(x); setRating(x?.rating ?? null); }); }, [id, user.id]);

  // Step 8: fetch the backend report for this interview and check it matches what was just asked.
  useEffect(() => {
    if (!r) return undefined;
    let live = true;
    (async () => {
      const sess = await getInterview(id);
      if (!sess?.backendId) { console.log('[verify step 8] SKIP | this interview has no backend session, so there is no server report (it ran on the local list)'); return; }
      const rep = await getBackendReport(sess.backendId);
      if (!live) return;
      if (!rep) { console.log('[verify step 8] FAIL | GET /reports/{id} gave no report (see the [session] report lines above)'); return; }
      const ids = rep.answers.map((a) => a.question.id);
      const asked = r.answers.map((a) => a.qid);
      const problems = [];
      if (rep.session_id !== sess.backendId) problems.push('report session_id differs from the interview');
      if (ids.length !== sess.questions.length) problems.push(`report has ${ids.length} questions, the interview had ${sess.questions.length}`);
      if (asked.some((q, i) => ids[i] !== q)) problems.push('report questions are not in the order they were asked');
      const withText = rep.answers.filter((a) => a.transcript).length; // information only: a typed answer or an unrecognised clip may have none
      console.log(`[verify step 8] ${problems.length ? 'FAIL' : 'PASS'} | GET /reports/${sess.backendId.slice(0, 8)}: ${rep.answers.length} questions, ${withText} with a transcript, overall ${rep.overall}/100${problems.length ? ' | ' + problems.join('; ') : ' | same session, same questions, same order'}`, rep);
      setServer(rep);
    })();
    return () => { live = false; };
  }, [r, id]);

  if (r === undefined) return <Loading />;
  if (r === null) return <div className="page container"><EmptyState title={t('p3.rep.missing')} action={<Button to="/dashboard">{t('nav.dashboard')}</Button>} /></div>;

  const d = r.delivery;
  const emp = findEmployer(r.employer); const des = findDesignation(r.employer, r.designation);
  const answered = r.answers.filter((a) => !a.skipped);
  const sendFlag = async () => { await flagInterview(user.id, id, flagNote); setR({ ...r, flag: { note: flagNote, at: Date.now() } }); };
  const rate = async (n) => { setRating(n); await rateInterview(user.id, id, n); };
  const dropVideo = () => { URL.revokeObjectURL(video); recordings.delete(id); setVideo(null); };

  return (
    <div className="page container stack">
      <div className="panel lift row" style={{ gap: '2rem' }}>
        <div className="score-ring" style={{ '--pct': `${r.overall}%` }}><div><span>{r.overall}<small>/ 100</small></span></div></div>
        <div>
          <h1 style={{ fontSize: 'var(--step-3)' }}>{r.overall >= 70 ? t('p3.rep.great') : r.overall >= 45 ? t('p3.rep.ok') : t('p3.rep.low')}</h1>
          <p className="muted" style={{ margin: 0 }}>{tr(emp)} · {tr(des)} · {r.lang === 'bn' ? 'বাংলা' : 'English'} · {new Date(r.finishedAt).toLocaleString()}</p>
          <p className="muted" style={{ margin: '.4rem 0 0' }}>{t('p3.rep.demo')}</p>
        </div>
      </div>

      <div className="grid three">
        <Metric label={t('p3.rep.tech')} value={`${r.tech.correct}/${r.tech.total}`} sub={t('p3.rep.tech.sub', { n: r.tech.acceptable })} />
        <Metric label={t('p3.rep.answered')} value={`${answered.length}/${r.answers.length}`} />
        <Metric label={t('p3.rep.words')} value={d.words} />
      </div>

      <div className="panel">
        <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.delivery')}</h2>
        <div className="grid three">
          <Metric label={t('p3.rep.wpm')} value={d.wpm} sub={d.pace && t(`p3.pace.${d.pace}`)} />
          <Metric label={t('p3.rep.fillers')} value={d.fillers} />
          <Metric label={t('p3.rep.repeats')} value={d.repeats} />
          <Metric label={t('p3.rep.pauses')} value={d.pauses} sub={t('p3.rep.pauses.sub')} />
          <Metric label={t('p3.rep.posture')} value={d.posture == null ? t('p3.rep.off') : `${d.posture}%`} sub={d.posture != null ? t('p3.rep.alerts', { n: d.alerts }) : r.audioOnly ? t('p3.rep.audiosub') : t('p7.rep.posture.none')} />
        </div>
        {d.grammar != null && (
          <div className="stack" style={{ marginTop: '1.2rem' }}>
            <h3>{t('p3.rep.english')}</h3>
            <div className="grid two"><Bar label={t('p3.rep.grammar')} value={d.grammar} /><Bar label={t('p3.rep.fluency')} value={d.fluency} /></div>
            {d.issues.length > 0 && <ul>{d.issues.map((k) => <li key={k}>{t(`p3.gr.${k}`)}</li>)}</ul>}
          </div>
        )}
      </div>

      {server && (
        <div className="panel">
          <h2 style={{ fontSize: 'var(--step-2)' }}>Server report</h2>
          <p className="muted">From the backend ({server.answers.length} questions). {server.stub ? 'Scores are fixed demo values until the answer scorer is built; the transcripts and speech numbers are what the server heard.' : ''}</p>
          <div className="grid three">
            <Metric label="Overall (server)" value={`${server.overall}/100`} />
            <Metric label="Words" value={server.delivery.words} />
            <Metric label="Pace" value={server.delivery.wpm == null ? '-' : `${server.delivery.wpm} wpm`} sub={server.delivery.pace} />
            <Metric label="Fillers" value={server.delivery.fillers} />
            <Metric label="Pauses" value={server.delivery.pauses} sub={`longest ${server.delivery.longest_pause_sec}s`} />
            <Metric label="Posture" value={server.delivery.posture == null ? '-' : `${server.delivery.posture}%`} />
          </div>
          {server.answers.map((a, i) => (
            <div className="review-item" key={`${a.question.id}${i}`}>
              <p style={{ margin: 0 }}><strong>{i + 1}. {a.question.text}</strong> <Badge tone={a.transcript ? '' : 'red'}>{a.transcript ? `${a.score.overall}/5` : 'no answer'}</Badge></p>
              <p className="muted" style={{ margin: '.3rem 0 0' }}>{a.transcript || '-'}</p>
            </div>
          ))}
          <h3>Tips</h3>
          <ul>{server.tips.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}

      {d.camera && (() => {
        const c = d.camera;
        const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
        const tips = [];
        if (c.eyeContactPct < 55) tips.push('eye');
        if (c.postureBadPct > 25) tips.push('posture');
        if (c.eyesClosedPct > 12) tips.push('closed');
        if (c.smilePct < 5) tips.push('smile');
        if (!tips.length) tips.push('good');
        return (
          <div className="panel">
            <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p18.rep.title')}</h2>
            <p className="muted">{t('p18.rep.privacy')}</p>
            <div className="grid three">
              <Metric label={t('p18.rep.good')} value={`${c.postureGoodPct}%`} sub={t('p18.rep.goodsub', { n: c.postureBadPct })} />
              <Metric label={t('p18.rep.eye')} value={`${c.eyeContactPct}%`} />
              <Metric label={t('p18.rep.smile')} value={`${c.smilePct}%`} />
              <Metric label={t('p18.rep.closed')} value={`${c.eyesClosedPct}%`} />
              <Metric label={t('p18.rep.alerts')} value={c.alerts?.length || 0} sub={c.alerts?.length ? t('p18.rep.alertsat', { times: c.alerts.map((x) => mmss(x.at)).join(', ') }) : undefined} />
            </div>
            {c.topIssues?.length > 0 && <p>{t('p18.rep.issues', { list: c.topIssues.map((x) => `${t(`p18.issue.${x.issue}`)} (${x.sec}s)`).join(', ') })}</p>}
            {c.lookedAway?.length > 0 && <p>{t('p18.rep.away', { list: c.lookedAway.map((x) => `${mmss(x.at)} (${x.len}s)`).join(', ') })}</p>}
            <h3>{t('p18.tip.title')}</h3>
            <ul>{tips.map((k) => <li key={k}>{t(`p18.tip.${k}`)}</li>)}</ul>
          </div>
        );
      })()}

      <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.byanswer')}</h2>
      {r.answers.map((a, i) => (
        <div className="panel" key={`${a.qid}${i}`}>
          <div className="row between">
            <strong>{i + 1}. {a.question[r.lang]}</strong>
            <Badge tone={tone[a.scores.verdict]}>{t(`p3.verdict.${a.scores.verdict}`)}{a.scores.overall != null && a.scores.verdict !== 'skipped' ? ` · ${a.scores.overall}` : ''}</Badge>
          </div>
          {a.scores.verdict !== 'skipped' && (
            <>
              <p className="muted" style={{ margin: '.6rem 0' }}>{a.text}</p>
              {a.scores.content != null && (
                <div className="grid two">
                  {['content', 'relevance', 'completeness', 'structure'].map((k) => <Bar key={k} label={t(`p3.crit.${k}`)} value={a.scores[k]} />)}
                </div>
              )}
                           <ul>{a.scores.hints.map((h) => <li key={h}>{t(`p3.hint.${h}`)}</li>)}</ul>
            </>
          )}
          <div className="explain"><strong>{t('p3.rep.better')}</strong><p style={{ margin: '.3rem 0 0' }}>{a.question.model[r.lang]}</p></div>
        </div>
      ))}

      <div className="panel">
        <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.transcript')}</h2>
        {r.answers.map((a, i) => (
          <div key={i} className="review-item">
            <p style={{ margin: 0 }}><strong>{t('p3.rep.interviewer')}:</strong> {a.question[r.lang]}</p>
            <p style={{ margin: '.3rem 0 0' }}><strong>{t('p3.rep.you')}:</strong> {a.text || <em className="muted">{t('p3.verdict.skipped')}</em>}</p>
          </div>
        ))}
      </div>

      {r.recording && (
        <div className="panel">
          <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.recording')}</h2>
          <p className="muted">{t('p17.retention')}</p>
          {video ? (<><video controls src={video} style={{ width: '100%', maxHeight: 360, borderRadius: 10, background: '#000' }} /><div style={{ marginTop: '.8rem' }}><Button variant="danger" size="small" onClick={dropVideo}>{t('p3.rep.recording.del')}</Button></div></>) : <p className="muted">{t('p3.rep.recording.none')}</p>}
        </div>
      )}

      <div className="panel">
        <h3>{t('p3.rep.rate')}</h3>
        <div className="row" role="radiogroup" aria-label={t('p3.rep.rate')}>
          {[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={rating === n} className={`btn small ${rating === n ? '' : 'secondary'}`} onClick={() => rate(n)}>{n}</button>)}
        </div>
        {rating && <p className="muted" style={{ margin: '.6rem 0 0' }}>{t('p3.rep.thanks')}</p>}
        <h4 style={{ marginBottom: '.3rem' }}>{t('p17.flag.h')}</h4>
        {r.flag ? <p className="muted" role="status">{t('p17.flag.sent')}</p> : (
          <>
            <p className="muted" style={{ margin: '0 0 .4rem' }}>{t('p17.flag.p')}</p>
            <Field as="textarea" rows={2} label={t('p17.flag.label')} value={flagNote} onChange={(e) => setFlagNote(e.target.value)} />
            <Button size="small" variant="secondary" disabled={flagNote.trim().length < 5} onClick={sendFlag}>{t('p17.flag.btn')}</Button>
          </>
        )}
      </div>

      <div className="row"><Button to="/interview/setup">{t('p3.rep.again')}</Button><Button variant="secondary" to="/dashboard">{t('nav.dashboard')}</Button></div>
    </div>
  );
}