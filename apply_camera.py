"""
PrepNest camera feedback: edits your existing files in place (nothing is replaced).
Run from the project root (the folder with package.json):   python apply_camera.py
Saves a .bak copy of each file it edits. Running it twice is safe.
"""
import os, re, sys

ROOT = os.getcwd()
for need in ('src/utils/camera.js', 'src/components/useCameraMonitor.js', 'src/i18n/p18.en.js', 'src/i18n/p18.bn.js'):
    if not os.path.exists(os.path.join(ROOT, need)):
        sys.exit(f'Missing {need}. Unzip the camera files into the project root first.')

ROOM = [
("import usePostureDetector from '../components/usePostureDetector';\n",
 "import useCameraMonitor from '../components/useCameraMonitor';\n"),
("  const videoRef = useRef(null);\n",
 "  const videoRef = useRef(null);\n  const cameraRef = useRef(null);\n"),
("    await finishInterview(sess);\n",
 "    const cam = cameraRef.current?.getSummary?.(); // posture / eye contact summary measured on this device\n    await finishInterview(cam ? { ...sess, camera: { ...cam, alerts: sess.alerts.filter((a) => a.type === 'sustained') } } : sess);\n"),
(re.compile(r"  const posture = usePostureDetector\(videoRef, \{.*?\}, detect\);\n", re.S),
 "  // 10 seconds of continuous poor posture: always show this one (it is not held back by the 20 s rate limit)\n  const sustainedAlert = () => {\n    setS((p) => ({ ...p, alerts: [...p.alerts, { type: 'sustained', at: p.elapsed, q: p.index }] }));\n    if (alertsOn) { lastAlert.current = Date.now(); setBanner('sustained'); setTimeout(() => setBanner(null), 8000); }\n  };\n  const posture = useCameraMonitor(videoRef, {\n    enabled: !!stream && !!s && !s.audioOnly && ['asking', 'answering', 'paused'].includes(phase),\n    active: ['asking', 'answering'].includes(phase),\n  }, sustainedAlert);\n  cameraRef.current = posture;\n"),
("              {posture.status === 'on' && <button className=\"btn small secondary\" onClick={posture.recalibrate}>{t('p7.pose.recal')}</button>}\n            </div>\n          )}\n",
 "              {posture.status === 'on' && <button className=\"btn small secondary\" onClick={posture.recalibrate}>{t('p7.pose.recal')}</button>}\n            </div>\n          )}\n          {!s.audioOnly && stream && posture.status === 'on' && posture.live && (\n            <div className=\"cam-live\" role=\"status\">\n              {posture.live.posture && <span className={`cam-chip ${posture.live.posture}`}>{t(`p18.posture.${posture.live.posture}`)}{posture.live.issue ? ` · ${t(`p18.issue.${posture.live.issue}`)}` : ''}</span>}\n              <span className={`cam-chip ${posture.live.eyeContact ? 'good' : 'normal'}`}>{t(posture.live.eyeContact ? 'p18.eye.yes' : 'p18.eye.no')}</span>\n              {posture.live.smiling && <span className=\"cam-chip good\">{t('p18.smile')}</span>}\n            </div>\n          )}\n"),
]

PART3 = [
("  const posture = session.audioOnly || !(session.postureOk || alerts > 0) ? null : clamp(100 - alerts * 8, 30, 100);\n",
 "  // Measured by the camera monitor when it ran long enough; otherwise the older alert-count score.\n  const cam = session.camera && session.camera.seconds >= 15 ? session.camera : null;\n  const posture = session.audioOnly ? null\n    : cam ? clamp(Math.round(cam.postureGoodPct + cam.postureNormalPct * 0.7 - (cam.alerts?.length || 0) * 3), 20, 100)\n    : !(session.postureOk || alerts > 0) ? null : clamp(100 - alerts * 8, 30, 100);\n"),
("  return { words, wpm, pace, fillers, repeats, pauses, alerts, posture, grammar, fluency, issues, speakSecs: Math.round(speakSecs) };\n",
 "  return { words, wpm, pace, fillers, repeats, pauses, alerts, posture, camera: cam, grammar, fluency, issues, speakSecs: Math.round(speakSecs) };\n"),
]

PART4 = [
("    interviewTrend: [...interviews].reverse().map((r) => ({ at: r.finishedAt, pct: r.overall })),\n",
 "    interviewTrend: [...interviews].reverse().map((r) => ({ at: r.finishedAt, pct: r.overall })),\n    cameraTrend: [...interviews].reverse().filter((r) => r.delivery?.camera).map((r) => ({ at: r.finishedAt, posture: r.delivery.camera.postureGoodPct, eye: r.delivery.camera.eyeContactPct })),\n"),
]

ANALYTICS = [
("<LineChart series={[{ name: t('p4.an.inttrend'), color: '#d93a2f', points: a.interviewTrend.map((p) => ({ label: dayLabel(p.at), y: p.pct })) }]} label={t('p4.an.inttrend')} /></div>\n      </div>\n",
 "<LineChart series={[{ name: t('p4.an.inttrend'), color: '#d93a2f', points: a.interviewTrend.map((p) => ({ label: dayLabel(p.at), y: p.pct })) }]} label={t('p4.an.inttrend')} /></div>\n      </div>\n\n      {a.cameraTrend?.length > 0 && (\n        <div className=\"panel\"><h3>{t('p18.an.title')}</h3>\n          <LineChart series={[\n            { name: t('p18.an.posture'), points: a.cameraTrend.map((p) => ({ label: dayLabel(p.at), y: p.posture })) },\n            { name: t('p18.an.eye'), color: '#d93a2f', points: a.cameraTrend.map((p) => ({ label: dayLabel(p.at), y: p.eye })) },\n          ]} label={t('p18.an.title')} />\n        </div>\n      )}\n"),
]

REPORT = [
("      <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rep.byanswer')}</h2>\n",
 """      {d.camera && (() => {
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
"""),
]

I18N = [
("import p17bn from './p17.bn';\n", "import p17bn from './p17.bn';\nimport p18en from './p18.en';\nimport p18bn from './p18.bn';\n"),
("...p16en, ...p17en }", "...p16en, ...p17en, ...p18en }"),
("...p16bn, ...p17bn }", "...p16bn, ...p17bn, ...p18bn }"),
]

CSS = """
/* camera feedback chips (posture / eye contact / smile) */
.cam-live { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .4rem; }
.cam-chip { font-size: var(--step--1); font-weight: 600; padding: .2rem .6rem; border-radius: 999px; background: #e3efe9; color: #14604a; }
.cam-chip.good { background: #d9f0e6; color: #14604a; }
.cam-chip.normal { background: #fdf0cf; color: #8a5a00; }
.cam-chip.bad { background: #fbe0dd; color: #b3261e; }
"""

def edit(rel, pairs, marker):
    path = os.path.join(ROOT, rel)
    raw = open(path, newline='', encoding='utf-8').read()
    if marker in raw:
        print(f'skip    {rel} (already patched)'); return True
    crlf = '\r\n' in raw
    s = raw.replace('\r\n', '\n')
    for old, new in pairs:
        if hasattr(old, 'subn'):
            found = len(old.findall(s))
            label = old.pattern[:90]
        else:
            found = s.count(old)
            label = old.strip().splitlines()[0][:100]
        if found != 1:
            print(f'FAILED  {rel}: could not find the exact spot to edit near:\n    {label}\n    Nothing was changed in this file. Send me the file and I will adjust.')
            return False
        s = old.sub(lambda _m, n=new: n, s) if hasattr(old, 'subn') else s.replace(old, new)
    open(path + '.bak', 'w', newline='', encoding='utf-8').write(raw)
    open(path, 'w', newline='', encoding='utf-8').write(s.replace('\n', '\r\n') if crlf else s)
    print(f'patched {rel}  (backup: {rel}.bak)')
    return True

def append_css(rel):
    path = os.path.join(ROOT, rel)
    raw = open(path, newline='', encoding='utf-8').read()
    if '.cam-chip' in raw:
        print(f'skip    {rel} (already patched)'); return True
    open(path + '.bak', 'w', newline='', encoding='utf-8').write(raw)
    nl = '\r\n' if '\r\n' in raw else '\n'
    open(path, 'w', newline='', encoding='utf-8').write(raw.rstrip() + nl + CSS.replace('\n', nl))
    print(f'patched {rel}  (backup: {rel}.bak)')
    return True

results = [
    edit('src/pages/InterviewRoom.jsx', ROOM, 'useCameraMonitor'),
    edit('src/api/part3.js', PART3, 'session.camera'),
    edit('src/api/part4.js', PART4, 'cameraTrend'),
    edit('src/pages/Analytics.jsx', ANALYTICS, 'cameraTrend'),
    edit('src/pages/InterviewReport.jsx', REPORT, 'p18.rep.title'),
    edit('src/i18n/index.jsx', I18N, 'p18en'),
    append_css('src/styles/global.css'),
]
if all(results):
    print('\nDone. Run: npm run check:i18n  then  npm run dev, and start a new mock interview with the camera on.')
else:
    sys.exit(1)