"""
PrepNest backend phase 1: edits your existing files in place (no file is replaced).

Run from the project root (the folder that contains package.json):
    python apply_phase1.py

It changes three files: src/api/index.js, src/api/part3.js, src/context/AuthContext.jsx.
A copy of each original is saved next to it as <name>.bak. Running it twice is safe.
"""
import os, sys

ROOT = os.getcwd()
if not os.path.exists(os.path.join(ROOT, 'package.json')) or not os.path.isdir(os.path.join(ROOT, 'src', 'api')):
    sys.exit('Run this from the PrepNest project root (the folder with package.json).')
for need in ('src/api/cloud.js', 'src/lib/supabase.js'):
    if not os.path.exists(os.path.join(ROOT, need)):
        sys.exit(f'Missing {need}. Unzip the phase 1 files into the project root first.')

INDEX = [
("import { ensureStaffSeed } from './admin';\n",
 "import { ensureStaffSeed } from './admin';\nimport { cloudEnabled, isCloudId } from '../lib/supabase';\nimport * as cloud from './cloud';\n"),
("  write('vm_users', [...users, user]);\n  return publicUser(user);\n}\nexport async function signupOrg",
 "  if (cloudEnabled) { // real account: the password goes to Supabase Auth, never into our own tables\n    const { id: _id, password: _pw, ...profile } = user;\n    return cloud.signUp(contact, password, profile);\n  }\n  write('vm_users', [...users, user]);\n  return publicUser(user);\n}\nexport async function signupOrg"),
("export async function login(identifier, password, otp) {\n  await delay();\n",
 "export async function login(identifier, password, otp) {\n  await delay();\n  if (cloudEnabled) {\n    try { return await cloud.signIn(identifier, password); }\n    catch (e) { if (e.code !== 'credentials') throw e; /* not a cloud account: fall through to the demo accounts */ }\n  }\n"),
("export async function getUser(id) {\n",
 "export async function getUser(id) {\n  if (isCloudId(id)) return cloud.getProfile(id);\n"),
("export async function updateUser(id, patch) {\n",
 "export async function updateUser(id, patch) {\n  if (isCloudId(id)) return cloud.updateProfile(patch);\n"),
("export async function deleteAccount(id) {\n",
 "export async function deleteAccount(id) {\n  if (isCloudId(id)) await cloud.deleteAccount();\n"),
("    mistakes: read(`vm_mistakes_${id}`, []),\n  };\n}",
 "    mistakes: read(`vm_mistakes_${id}`, []),\n    ...(isCloudId(id) ? { interviews: await cloud.listReports(id) } : {}),\n  };\n}\n\n// ---------- cloud session helpers (used by AuthContext) ----------\nexport const restoreCloudSession = () => (cloudEnabled ? cloud.restoreSession() : null);\nexport const cloudSignOut = () => (cloudEnabled ? cloud.signOut() : null);\nexport const onCloudSignedOut = (cb) => (cloudEnabled ? cloud.onSignedOut(cb) : () => {});"),
]

PART3 = [
("import { buildQuestions, common } from '../data/interviewBank';\n",
 "import { buildQuestions, common } from '../data/interviewBank';\nimport { isCloudId } from '../lib/supabase';\nimport * as cloud from './cloud';\n"),
("  const key = `vm_interviews_${session.userId}`;\n  write(key, [report, ...read(key, [])]);\n  write(`vm_interview_${session.id}`, { ...session, status: 'done' });\n  return report;\n}",
 "  if (isCloudId(session.userId)) {\n    // If the network drops right at the end, keep the report on this device and retry later: never lose a finished interview.\n    try { await cloud.saveReport(report); } catch { write(pendKey(session.userId), [report, ...read(pendKey(session.userId), [])]); }\n  } else {\n    const key = `vm_interviews_${session.userId}`;\n    write(key, [report, ...read(key, [])]);\n  }\n  write(`vm_interview_${session.id}`, { ...session, status: 'done' });\n  return report;\n}"),
("export async function listInterviews(userId) { return read(`vm_interviews_${userId}`, []); }\nexport async function getInterviewReport(userId, id) { return read(`vm_interviews_${userId}`, []).find((r) => r.id === id) || null; }\nexport async function rateInterview(userId, id, rating) {\n",
 "const pendKey = (userId) => `vm_pending_reports_${userId}`;\nasync function flushPending(userId) {\n  const left = [];\n  for (const r of read(pendKey(userId), [])) { try { await cloud.saveReport(r); } catch { left.push(r); } }\n  write(pendKey(userId), left);\n  return left;\n}\nexport async function listInterviews(userId) {\n  if (isCloudId(userId)) {\n    const pending = await flushPending(userId);\n    const saved = await cloud.listReports(userId);\n    const seen = new Set(saved.map((r) => r.id));\n    return [...pending.filter((r) => !seen.has(r.id)), ...saved];\n  }\n  return read(`vm_interviews_${userId}`, []);\n}\nexport async function getInterviewReport(userId, id) {\n  if (isCloudId(userId)) return (await cloud.getReport(userId, id)) || read(pendKey(userId), []).find((r) => r.id === id) || null;\n  return read(`vm_interviews_${userId}`, []).find((r) => r.id === id) || null;\n}\nexport async function rateInterview(userId, id, rating) {\n  if (isCloudId(userId)) return cloud.rateReport(userId, id, rating);\n"),
("export async function flagInterview(userId, id, note) {\n",
 "export async function flagInterview(userId, id, note) {\n  if (isCloudId(userId)) return cloud.flagReport(userId, id, note);\n"),
("export async function deleteInterview(userId, id) {\n",
 "export async function deleteInterview(userId, id) {\n  if (isCloudId(userId)) return cloud.deleteReport(userId, id);\n"),
]

AUTH = [
("    (async () => {\n      const id = localStorage.getItem('vm_auth');\n      if (id) setUser(await api.getUser(id));\n      setReady(true);\n    })();\n  }, []);\n\n  const signIn = useCallback((u) => { localStorage.setItem('vm_auth', u.id); setUser(u); setTimedOut(false); }, []);\n  const signOut = useCallback(() => { localStorage.removeItem('vm_auth'); setUser(null); }, []);",
 "    (async () => {\n      try {\n        const cloudUser = await api.restoreCloudSession(); // real (Supabase) session, if one exists\n        if (cloudUser) { setUser(cloudUser); setReady(true); return; }\n      } catch { /* offline: fall back to the demo session below */ }\n      const id = localStorage.getItem('vm_auth');\n      if (id) setUser(await api.getUser(id));\n      setReady(true);\n    })();\n    // the Supabase session ended somewhere else (expired, or logged out in another tab)\n    return api.onCloudSignedOut(() => setUser((u) => (u && /^[0-9a-f-]{36}$/i.test(u.id) ? null : u)));\n  }, []);\n\n  const isCloud = (u) => /^[0-9a-f-]{36}$/i.test(u?.id || '');\n  const signIn = useCallback((u) => { if (isCloud(u)) localStorage.removeItem('vm_auth'); else localStorage.setItem('vm_auth', u.id); setUser(u); setTimedOut(false); }, []);\n  const signOut = useCallback(() => { localStorage.removeItem('vm_auth'); api.cloudSignOut(); setUser(null); }, []);"),
]

def apply(rel, pairs, marker):
    path = os.path.join(ROOT, rel)
    raw = open(path, newline='', encoding='utf-8').read()
    if marker in raw:
        print(f'skip   {rel} (already patched)'); return True
    crlf = '\r\n' in raw
    s = raw.replace('\r\n', '\n')
    for old, new in pairs:
        if s.count(old) != 1:
            print(f'FAILED {rel}: could not find the exact spot to edit near:\n   {old.strip().splitlines()[0][:90]}\n   (nothing was changed in this file; send me the file and I will adjust)')
            return False
        s = s.replace(old, new)
    open(path + '.bak', 'w', newline='', encoding='utf-8').write(raw)
    if crlf: s = s.replace('\n', '\r\n')
    open(path, 'w', newline='', encoding='utf-8').write(s)
    print(f'patched {rel}  (backup: {rel}.bak)')
    return True

ok = [
    apply('src/api/index.js', INDEX, "from './cloud'"),
    apply('src/api/part3.js', PART3, "from './cloud'"),
    apply('src/context/AuthContext.jsx', AUTH, 'restoreCloudSession'),
]
if all(ok):
    print('\nDone. Next: npm install @supabase/supabase-js, then follow supabase/PHASE1_SETUP.md')
else:
    sys.exit(1)
