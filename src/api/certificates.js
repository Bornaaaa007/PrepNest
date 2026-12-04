// Practice certificates, derived from finished sessions. Demo: read from localStorage on this device.
// Real build: the server issues and signs them, so they can be verified from anywhere.
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
export const CERT_RULES = { mcqQuestions: 10, mcqPercent: 70, interviewScore: 70 };
const certId = (kind, id) => `VM-${kind === 'mcq' ? 'Q' : 'I'}-${id.split('_').pop().toUpperCase()}`;

export function certificatesFor(user) {
  const mcq = read(`vm_results_${user.id}`, [])
    .filter((r) => !r.retry && !r.demo && r.total >= CERT_RULES.mcqQuestions && (r.correct / r.total) * 100 >= CERT_RULES.mcqPercent)
    .map((r) => ({ id: certId('mcq', r.id), kind: 'mcq', score: Math.round((r.correct / r.total) * 100), at: r.finishedAt, questions: r.total }));
  const interviews = read(`vm_interviews_${user.id}`, [])
    .filter((r) => !r.demo && r.overall >= CERT_RULES.interviewScore)
    .map((r) => ({ id: certId('interview', r.id), kind: 'interview', score: r.overall, at: r.finishedAt, designation: r.designation, employer: r.employer }));
  return [...mcq, ...interviews].map((c) => ({ ...c, name: user.name })).sort((a, b) => b.at - a.at);
}
export async function listCertificates(user) { return certificatesFor(user); }
export async function verifyCertificate(id) {
  const wanted = id.trim().toUpperCase();
  for (const u of read('vm_users', [])) {
    const hit = certificatesFor(u).find((c) => c.id === wanted);
    if (hit) return hit;
  }
  return null;
}
