import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { flagInterview, getInterview, getInterviewReport, rateInterview, recordings } from '../api/part3';
import { getBackendReport } from '../api/backendSession';
import { Badge, Button, EmptyState, Field, Loading, ProgressBar } from '../components/ui';
import { findDesignation, findEmployer } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import '../styles/reviews.css';
import PracticeNext from '../components/PracticeNext';
import { isStudent } from '../api/viva';
import QuestionText from '../components/QuestionText';
import ReviewModal from '../components/ReviewModal';
import { canReview, markAsked, wasAskedBefore } from '../api/reviews';

const tone = { correct: '', acceptable: 'amber', weak: 'red', skipped: 'red' };
const scoreTone = (n) => (n >= 4 ? '' : n >= 2.5 ? 'amber' : 'red'); // backend per-question score is 0 to 5
const isStub = (text) => /^This is a stub transcript/.test(text || '');

function Metric({ label, value, sub }) {
  return <div className="stat"><b>{value ?? '-'}</b>{label}{sub && <div className="muted" style={{ fontSize: '.8rem' }}>{sub}</div>}</div>;
}
function Bar({ label, value }) {
  return <div><div className="row between"><span>{label}</span><b>{value}%</b></div><ProgressBar value={value} max={100} label={label} /></div>;
}

/**
 * Interview report (requirements 4.6.4).
 * When the interview ran on a backend session, GET /reports/{id} is the ONLY source of scores, feedback, transcripts,
 * delivery numbers and tips. The local report then only supplies what the server does not know: employer, language,
 * date, camera metrics, recording, rating and flag. If the server report cannot be loaded, no score is shown (no
 * local demo numbers pretending to be the evaluation). Interviews with no backend session keep the local report.
 */
export default function InterviewReport() {
  const { id } = useParams();
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const loc = useLocation();
  const [r, setR] = useState(undefined);          // local report: null = missing
  const [sess, setSess] = useState(undefined);    // local session (holds backendId): null = missing
  const [rating, setRating] = useState(null);
  const [video, setVideo] = useState(() => recordings.get(id) || null);
  const [flagNote, setFlagNote] = useState('');
  const [server, setServer] = useState(null);     // the backend report (GET /reports/{id})
  const [srvState, setSrvState] = useState('loading'); // 'loading' | 'ok' | 'error' | 'none' (no backend session)
  const [srvMsg, setSrvMsg] = useState('');
  const [warn, setWarn] = useState([]);           // report differs from what was asked (shown, not hidden)
  const [tries, setTries] = useState(0);          // Retry button
  const [reviewOpen, setReviewOpen] = useState(false); // the review pop-up (first interview)
  const [canRev, setCanRev] = useState(false);         // this person has not reviewed PrepNest yet

  useEffect(() => {
    Promise.all([getInterviewReport(user.id, id), getInterview(id)]).then(([x, s]) => { setR(x); setSess(s); setRating(x?.rating ?? null); });
  }, [id, user.id]);

  // First finished interview: ask for a review once, a moment after the score appears. If they skip it, a card stays on this page.
  const hasReport = !!r;
  const userId = user.id;
  const justFinished = Boolean(loc.state?.justFinished);
  useEffect(() => {
    if (!hasReport) return undefined;
    let live = true;
    let timer = 0;
    canReview({ id: userId }).then((can) => {
      if (!live) return;
      setCanRev(can);
      if (can && justFinished && !wasAskedBefore(userId)) {
        timer = setTimeout(() => { if (!live) return; markAsked(userId); setReviewOpen(true); }, 1200);
      }
    });
    return () => { live = false; clearTimeout(timer); };
  }, [hasReport, userId, justFinished]);

  // Step 8: fetch the backend report for this interview and check it matches what was just asked.
  const rReady = !!r;
  useEffect(() => {
    if (!rReady || sess === undefined) return undefined;
    // The saved report carries backendId (works on any device); the local session is the fallback for older reports.
    const backendId = r?.backendId || sess?.backendId;
    if (!backendId) {
      console.log('[verify step 8] SKIP | this interview has no backend session, so there is no server report (it ran on the local list)');
      setSrvState('none');
      return undefined;
    }
    let live = true;
    setSrvState('loading');
    (async () => {
      const rep = await getBackendReport(backendId);
      if (!live) return;
      if (!rep) {
        console.log('[verify step 8] FAIL | GET /reports/{id} gave no report (see the [session] report lines above)');
        setServer(null); setSrvMsg('The server did not return the report.'); setSrvState('error');
        return;
      }
      const ids = rep.answers.map((a) => a.question.id);
      const asked = r.answers.map((a) => a.qid); // the questions actually answered; an early End covers fewer than the full list
      const problems = [];
      if (rep.session_id !== backendId) problems.push('report session_id differs from the interview');
      if (ids.length !== asked.length) problems.push(`report has ${ids.length} answers, the interview gave ${asked.length}`);
      if (asked.some((q, i) => ids[i] !== q)) problems.push('report questions are not in the order they were asked');
      const withText = rep.answers.filter((a) => a.transcript).length; // information only: a skipped answer or an unrecognised clip has none
      console.log(`[verify step 8] ${problems.length ? 'FAIL' : 'PASS'} | GET /reports/${backendId.slice(0, 8)}: ${rep.answers.length} questions, ${withText} with a transcript, overall ${rep.overall}/100, stub=${rep.stub}${problems.length ? ' | ' + problems.join('; ') : ' | same session, same questions, same order'}`, rep);
      if (rep.session_id !== backendId) { setServer(null); setSrvMsg('The report belongs to a different interview, so it is not shown.'); setSrvState('error'); return; }
      setServer(rep); setWarn(problems); setSrvState('ok');
    })();
    return () => { live = false; };
    // r is read once when it is ready; flagging or rating changes r and must not refetch the report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rReady, sess, tries]);

  if (r === undefined || sess === undefined) return <Loading />;
  if (r === null) return <div className="page container"><EmptyState title={t('p3.rep.missing')} action={<Button to="/dashboard">{t('nav.dashboard')}</Button>} /></div>;

  const ok = srvState === 'ok';
  const local = srvState === 'none'; // no backend session: the local report is all there is
  const d = r.delivery;                // local delivery numbers (camera comes from here in every mode)
  const sd = ok ? server.delivery : null;
  const emp = findEmployer(r.employer); const des = findDesignation(r.employer, r.designation);
  const answered = r.answers.filter((a) => !a.skipped);
  const localOf = (qid) => r.answers.find((a) => a.qid === qid);
  const sendFlag = async () => { await flagInterview(user.id, id, flagNote); setR({ ...r, flag: { note: flagNote, at: Date.now() } }); };
  const rate = async (n) => { setRating(n); await rateInterview(user.id, id, n); };
  const dropVideo = () => { URL.revokeObjectURL(video); recordings.delete(id); setVideo(null); };
  const meta = `${r.course ? t('p21.label', { course: r.courseLabel || r.course }) : `${tr(emp)} · ${tr(des)}`} · ${r.lang === 'bn' ? 'বাংলা' : 'English'} · ${new Date(r.finishedAt).toLocaleString()}`;
  const overall = ok ? server.overall : r.overall;

  const closeReview = (saved) => {
    setReviewOpen(false);
    if (saved) { setCanRev(false); setRating(saved.rating); }
  };

  return (
    <div className="page container stack">
      {reviewOpen && <ReviewModal user={user} interviewId={id} onClose={closeReview} />}
      {/* ---------- header ---------- */}
      {(ok || local) ? (
        <div className="panel lift row" style={{ gap: '2rem' }}>
          <div className="score-ring" style={{ '--pct': `${overall}%` }}><div><span>{overall}<small>/ 100</small></span></div></div>
          <div>
            <h1 style={{ fontSize: 'var(--step-3)' }}>{overall >= 70 ? t('p3.rep.great') : overall >= 45 ? t('p3.rep.ok') : t('p3.rep.low')}</h1>
            <p className="muted" style={{ margin: 0 }}>{meta}</p>
            {local && <p className="muted" style={{ margin: '.4rem 0 0' }}>{t('p3.rep.demo')}</p>}
            {ok && server.stub && <p role="alert" style={{ margin: '.4rem 0 0' }}><Badge tone="amber">Demo data</Badge> The server returned fixed demo values, not a real evaluation of your answers.</p>}
          </div>
        </div>
      ) : (
        <div className="panel lift">
          <h1 style={{ fontSize: 'var(--step-3)' }}>Interview report</h1>
          <p className="muted" style={{ margin: 0 }}>{meta}</p>
        </div>
      )}

      {srvState === 'loading' && (
        <div className="panel row" style={{ gap: '1rem' }}><span className="spinner" aria-hidden="true" /><p role="status" style={{ margin: 0 }}>Loading your evaluation from the server...</p></div>
      )}
      {srvState === 'error' && (
        <div className="panel stack" role="alert">
          <h2 style={{ fontSize: 'var(--step-2)' }}>Evaluation not available</h2>
          <p style={{ margin: 0 }}>{srvMsg} Your answers were saved, but no score is shown until the server report loads. Try again in a moment.</p>
          <div><Button size="small" onClick={() => setTries((n) => n + 1)}>Retry</Button></div>
        </div>
      )}
      {ok && warn.length > 0 && (
        <div className="panel" role="status"><Badge tone="amber">Check</Badge> {warn.join('; ')}.</div>
      )}

      {/* ---------- server report (primary) ---------- */}
      {ok && (
        <>
          <div className="grid three">
            <Metric label={t('p3.rep.answered')} value={`${server.answers.filter((a) => a.transcript).length}/${server.answers.length}`} />
            <Metric label={t('p3.rep.words')} value={sd.words} />
            <Metric label="Delivery score" value={`${sd.delivery_score}/100`} />
          </div>

          <div className="panel">
            <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.delivery')}</h2>
            <div className="grid three">
              <Metric label={t('p3.rep.wpm')} value={sd.wpm == null ? '-' : Math.round(sd.wpm)} sub={sd.pace && t(`p3.pace.${sd.pace}`)} />
              <Metric label={t('p3.rep.fillers')} value={sd.fillers} />
              <Metric label={t('p3.rep.pauses')} value={sd.pauses} sub={`Over 2 seconds · longest ${sd.longest_pause_sec}s`} />
              <Metric
                label={t('p3.rep.posture')}
                value={sd.posture == null ? 'Not measured' : `${sd.posture}%`}
                sub={sd.posture != null ? t('p3.rep.alerts', { n: d.alerts }) : r.audioOnly ? t('p3.rep.audiosub') : t('p7.rep.posture.none')}
              />
            </div>
            {(sd.grammar != null || sd.fluency != null) && (
              <div className="stack" style={{ marginTop: '1.2rem' }}>
                <h3>{t('p3.rep.english')}</h3>
                <div className="grid two">
                  {sd.grammar != null && <Bar label={t('p3.rep.grammar')} value={sd.grammar} />}
                  {sd.fluency != null && <Bar label={t('p3.rep.fluency')} value={sd.fluency} />}
                </div>
              </div>
            )}
          </div>

          {server.tips?.length > 0 && (
            <div className="panel">
              <h2 style={{ fontSize: 'var(--step-2)' }}>Tips</h2>
              <ul>{server.tips.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}

          {!isStudent(user) && <PracticeNext reportId={server.report_id} />}

          {server.progress?.length > 1 && (
            <div className="panel">
              <h3>Recent interview scores</h3>
              <p style={{ margin: 0 }}>{server.progress.join(' → ')}</p>
            </div>
          )}
        </>
      )}

      {/* ---------- local numbers: only when this interview never had a backend session ---------- */}
      {local && (
        <>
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
        </>
      )}

      {/* ---------- camera metrics (measured on this device, shown in every mode) ---------- */}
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

      {/* ---------- answer by answer: server ---------- */}
      {ok && (
        <>
          {server.viva && <VivaPanel viva={server.viva} t={t} />}
          <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.byanswer')}</h2>
          {server.answers.map((a, i) => {
            const mine = localOf(a.question.id);
            const has = !!a.transcript;
            const graded = a.score.scored !== false;
            const better = a.score.better_answer || mine?.question?.model?.[r.lang]; // the server's model answer, else the question bank's
            const bars = [['content', a.score.content_correctness], ['relevance', a.score.relevance], ['completeness', a.score.completeness], ['structure', a.score.structure]]
              .filter(([, v]) => v != null); // structure is null when it does not apply: no fake score
            return (
              <div className="panel" key={`${a.question.id}${i}`}>
                <div className="row between">
                  <div><strong>{i + 1}.</strong> <QuestionText as="strong" text={a.question.text} /></div>
                  <Badge tone={has ? (graded ? scoreTone(a.score.overall) : 'amber') : 'red'}>{has ? (graded ? `${a.score.overall}/5` : 'Not scored') : mine?.skipped ? t('p3.verdict.skipped') : 'No answer'}</Badge>
                </div>
                {has ? (
                  <>
                    <p className="muted" style={{ margin: '.6rem 0' }}>
                      {isStub(a.transcript) && <><Badge tone="amber">Demo transcript</Badge>{' '}</>}{a.transcript}
                    </p>
                    <div className="grid two">
                      {graded && bars.map(([k, v]) => <Bar key={k} label={t(`p3.crit.${k}`)} value={Math.round(v * 20)} />)}
                    </div>
                    {a.score.feedback && <p style={{ margin: '.6rem 0 0' }}>{a.score.feedback}</p>}
                    {a.delivery_feedback && <p className="muted" style={{ margin: '.4rem 0 0' }}>{a.delivery_feedback}</p>}
                  </>
                ) : (
                  <p className="muted" style={{ margin: '.6rem 0' }}>{mine?.skipped ? t('p3.verdict.skipped') : 'No speech was detected in this answer.'}</p>
                )}
                {better && <div className="explain"><strong>{t('p3.rep.better')}</strong><p style={{ margin: '.3rem 0 0' }}>{better}</p></div>}
              </div>
            );
          })}

          <div className="panel">
            <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.transcript')}</h2>
            {server.answers.map((a, i) => (
              <div key={i} className="review-item">
                <p style={{ margin: 0 }}><strong>{t('p3.rep.interviewer')}:</strong> <QuestionText text={a.question.text} /></p>
                <p style={{ margin: '.3rem 0 0' }}><strong>{t('p3.rep.you')}:</strong> {a.transcript || <em className="muted">{localOf(a.question.id)?.skipped ? t('p3.verdict.skipped') : 'No speech detected'}</em>}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {/* course viva without a backend session (seeded demo data): the same weakest-first topic list */}
      {local && r.viva && <VivaPanel viva={r.viva} t={t} />}

      {/* ---------- answer by answer: local (no backend session) ---------- */}
      {local && (
        <>
          <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.byanswer')}</h2>
          {r.answers.map((a, i) => (
            <div className="panel" key={`${a.qid}${i}`}>
              <div className="row between">
                <div><strong>{i + 1}.</strong> <QuestionText as="strong" text={a.question[r.lang]} /></div>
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
                <p style={{ margin: 0 }}><strong>{t('p3.rep.interviewer')}:</strong> <QuestionText text={a.question[r.lang]} /></p>
                <p style={{ margin: '.3rem 0 0' }}><strong>{t('p3.rep.you')}:</strong> {a.text || <em className="muted">{t('p3.verdict.skipped')}</em>}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ---------- recording, rating, flag (local, every mode) ---------- */}
      {r.recording && (
        <div className="panel">
          <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.recording')}</h2>
          <p className="muted">{t('p17.retention')}</p>
          {video ? (<><video controls src={video} style={{ width: '100%', maxHeight: 360, borderRadius: 10, background: '#000' }} /><div style={{ marginTop: '.8rem' }}><Button variant="danger" size="small" onClick={dropVideo}>{t('p3.rep.recording.del')}</Button></div></>) : <p className="muted">{t('p3.rep.recording.none')}</p>}
        </div>
      )}

      {canRev && (
        <div className="panel rv-nudge">
          <div><h3>{t('p23.rv.card.h')}</h3><p className="muted">{t('p23.rv.card.p')}</p></div>
          <Button onClick={() => setReviewOpen(true)}>{t('p23.rv.card.btn')}</Button>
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
const STATUS_TONE = { weak: 'red', revise: 'amber', strong: '' };

/** Course viva: one row per topic (weakest first) with a score bar, a badge, and the points the student missed. */
function VivaPanel({ viva, t }) {
  return (
    <div className="panel stack">
      <div>
        <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p21.rep.title')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('p21.rep.sub')}</p>
      </div>
      {viva.weakest && viva.topics[0]?.status !== 'strong' && <p style={{ margin: 0, fontWeight: 600 }}>{t('p21.rep.weakest', { topic: viva.weakest })}</p>}
      <div>
        {viva.topics.map((x) => (
          <div className="topic-row" key={x.topic}>
            <div className="row between">
              <strong>{x.topic}</strong>
              <span className="row" style={{ gap: '.6rem' }}>
                <span className="muted">{t('p21.rep.asked', { n: x.asked })} · {x.score}/100</span>
                <Badge tone={STATUS_TONE[x.status]}>{t(`p21.status.${x.status}`)}</Badge>
              </span>
            </div>
            <div className={`topic-bar ${x.status}`} role="img" aria-label={`${x.topic}: ${x.score}/100`}><i style={{ width: `${x.score}%` }} /></div>
            {x.status !== 'strong' && x.missed_points.length > 0 && (
              <div className="chips" aria-label={t('p21.rep.missed')}>
                {x.missed_points.map((m) => <span key={m} className={`chip ${x.status}`}>{m}</span>)}
              </div>
            )}
          </div>
        ))}
      </div>
      {viva.not_covered.length > 0 && <p className="muted" style={{ margin: 0 }}>{t('p21.rep.notcovered', { list: viva.not_covered.join(', ') })}</p>}
      <div><Button to="/interview/setup">{t('p21.rep.cta', { course: viva.course_name })}</Button></div>
    </div>
  );
}