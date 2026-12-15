// Profile-based onboarding data (requirements 4.3 and 4.4). In production, roles, skills and the
// role-to-profile mapping are managed by admins with expert input (FR-4.1).

export const degreeLevels = [
  { id: 'diploma', key: 'p11.deg.diploma' },
  { id: 'bachelor', key: 'p11.deg.bachelor' },
  { id: 'master', key: 'p11.deg.master' },
  { id: 'phd', key: 'p11.deg.phd' },
  { id: 'other', key: 'p11.deg.other' },
];

// Managed skills list (FR: "Skills and tools from a managed list, with free-text additions").
export const skillList = [
  { id: 'dsa', en: 'Data structures & algorithms', bn: 'ডেটা স্ট্রাকচার ও অ্যালগরিদম' },
  { id: 'oop', en: 'OOP', bn: 'ওওপি' },
  { id: 'js', en: 'JavaScript', bn: 'জাভাস্ক্রিপ্ট' },
  { id: 'python', en: 'Python', bn: 'পাইথন' },
  { id: 'java', en: 'Java', bn: 'জাভা' },
  { id: 'cpp', en: 'C / C++', bn: 'সি / সি++' },
  { id: 'sql', en: 'SQL', bn: 'এসকিউএল' },
  { id: 'react', en: 'React', bn: 'রিয়্যাক্ট' },
  { id: 'nodejs', en: 'Node.js', bn: 'নোড.জেএস' },
  { id: 'git', en: 'Git', bn: 'গিট' },
  { id: 'testing', en: 'Testing', bn: 'টেস্টিং' },
  { id: 'docker', en: 'Docker', bn: 'ডকার' },
  { id: 'ml', en: 'Machine learning', bn: 'মেশিন লার্নিং' },
  { id: 'dl', en: 'Deep learning', bn: 'ডিপ লার্নিং' },
  { id: 'stats', en: 'Statistics', bn: 'পরিসংখ্যান' },
  { id: 'pandas', en: 'Pandas / NumPy', bn: 'প্যান্ডাস / নামপাই' },
  { id: 'networking', en: 'Networking (TCP/IP, routing)', bn: 'নেটওয়ার্কিং (টিসিপি/আইপি, রাউটিং)' },
  { id: 'cisco', en: 'Cisco / MikroTik', bn: 'সিসকো / মাইক্রোটিক' },
  { id: 'linux', en: 'Linux', bn: 'লিনাক্স' },
  { id: 'sysadmin', en: 'System administration', bn: 'সিস্টেম অ্যাডমিনিস্ট্রেশন' },
  { id: 'security', en: 'Security basics', bn: 'নিরাপত্তার মূল বিষয়' },
  { id: 'cloud', en: 'Cloud (AWS/Azure)', bn: 'ক্লাউড (এডব্লিউএস/অ্যাজুর)' },
];
// `skillList` / `targetRoles` hold only ACTIVE entries (what onboarding offers). `skillBank` / `roleBank` hold every entry, including
// archived ones, so profiles saved earlier still resolve. api/live.js swaps all four from the admin settings (item: admin management, 4.12).
export const BASE_SKILLS = structuredClone(skillList); // built-in defaults, copied before any admin overlay
export const skillBank = [...skillList];
export const findSkill = (id) => skillBank.find((s) => s.id === id);

// Launch roles (final list to be decided). `designation` links to the existing question track and catalog.
export const targetRoles = [
  {
    id: 'swe', designation: 'tech-swe', en: 'Software Engineer', bn: 'সফটওয়্যার ইঞ্জিনিয়ার',
    fields: ['cse', 'eee'],
    skills: ['dsa', 'oop', 'js', 'python', 'java', 'cpp', 'sql', 'react', 'nodejs', 'git'],
  },
  {
    id: 'ml', designation: 'tech-ml', en: 'Data / ML Engineer', bn: 'ডেটা / এমএল ইঞ্জিনিয়ার',
    fields: ['cse', 'eee', 'economics'],
    skills: ['python', 'ml', 'dl', 'stats', 'pandas', 'sql', 'dsa', 'git'],
  },
  {
    id: 'net', designation: 'tech-net', en: 'Networking / IT Engineer', bn: 'নেটওয়ার্কিং / আইটি ইঞ্জিনিয়ার',
    fields: ['cse', 'eee'],
    skills: ['networking', 'cisco', 'linux', 'sysadmin', 'security', 'cloud', 'python'],
  },
  {
    id: 'da', designation: 'tech-ba', en: 'Data / Business Analyst', bn: 'ডেটা / বিজনেস অ্যানালিস্ট',
    fields: ['cse', 'eee', 'economics', 'bba', 'management', 'finance'],
    skills: ['sql', 'python', 'pandas', 'stats'],
  },
  {
    id: 'pm', designation: 'tech-pm', en: 'Product Manager', bn: 'প্রোডাক্ট ম্যানেজার',
    fields: ['cse', 'eee', 'economics', 'bba', 'management'],
    skills: ['sql', 'stats', 'testing'],
  },
];
export const BASE_ROLES = structuredClone(targetRoles);
export const roleBank = [...targetRoles];
export const findRole = (id) => roleBank.find((r) => r.id === id);

export const emptyEducation = () => ({ degree: '', field: '', institution: '', year: '' });
export const emptyJob = () => ({ title: '', org: '', duration: '', skills: '' });

/** Years -> level. Thresholds are a starting assumption: under 1 year Fresher, 1 to under 3 Junior, 3+ Mid. */
export function levelFromYears(years) {
  const y = Number(years) || 0;
  return y < 1 ? 'fresher' : y < 3 ? 'junior' : 'mid';
}

/**
 * Derives the experience level and role fit (FR-4.2) from the profile.
 * Score = 0.4 education field match + 0.5 skills match (4 matching expected skills = full) + 0.1 any experience listed.
 * strong >= 0.6, partial >= 0.3, else gap.
 */
export function deriveProfile({ education = [], experience = {}, skills = [], extraSkills = [], roleId }) {
  const role = findRole(roleId);
  const years = experience.fresher ? 0 : Number(experience.years) || 0;
  const level = levelFromYears(years);
  if (!role) return { level, fit: 'gap', fieldMatch: false, matched: [], missing: [] };

  const have = new Set(skills);
  const extras = extraSkills.map((x) => x.trim().toLowerCase()).filter(Boolean);
  role.skills.forEach((id) => {
    const s = findSkill(id);
    if (s && extras.some((x) => x === id || x === s.en.toLowerCase())) have.add(id);
  });
  const matched = role.skills.filter((id) => have.has(id));
  const missing = role.skills.filter((id) => !have.has(id));
  const fieldMatch = education.some((e) => role.fields.includes(e.field));
  const hasExperience = (experience.items || []).some((j) => j.title?.trim());
  const score = 0.4 * (fieldMatch ? 1 : 0) + 0.5 * Math.min(matched.length / 4, 1) + 0.1 * (hasExperience ? 1 : 0);
  const fit = score >= 0.6 ? 'strong' : score >= 0.3 ? 'partial' : 'gap';
  return { level, fit, fieldMatch, matched, missing };
}
