
const Q = (id, kind, en, bn, modelEn, modelBn, keysEn, keysBn = [], level) => ({
  id, kind, en, bn,
  model: { en: modelEn, bn: modelBn },
  keys: { en: keysEn, bn: keysBn },
  ...(level ? { level } : {}),
});

export const common = {
  intro: Q('intro', 'intro', 'Please tell me about yourself.', 'আপনার সম্পর্কে একটু বলুন।',
    'Start with your name and education, then your key skills or experience, one achievement, and why you are applying for this post. Keep it to about a minute.',
    'নাম ও শিক্ষাগত যোগ্যতা দিয়ে শুরু করুন, তারপর দক্ষতা বা অভিজ্ঞতা, একটি অর্জন এবং এই পদে আবেদনের কারণ বলুন। প্রায় এক মিনিটের মধ্যে শেষ করুন।',
    ['name', 'study', 'graduate', 'degree', 'skill', 'experience', 'project', 'goal', 'apply', 'position'], ['নাম', 'পড়া', 'স্নাতক', 'দক্ষতা', 'অভিজ্ঞতা', 'লক্ষ্য', 'পদ']),
  situational: Q('sit', 'situational', 'A colleague is not finishing his part of a shared task and the deadline is close. What will you do?', 'একজন সহকর্মী যৌথ কাজের নিজের অংশ শেষ করছেন না, অথচ সময় প্রায় শেষ। আপনি কী করবেন?',
    'Talk to the colleague privately to understand the problem, offer help, and agree a plan. If it still does not move, inform the supervisor calmly with facts, and make sure the deadline is met.',
    'প্রথমে সহকর্মীর সঙ্গে ব্যক্তিগতভাবে কথা বলে সমস্যা বুঝুন, সাহায্যের প্রস্তাব দিন এবং পরিকল্পনা ঠিক করুন। তাতেও কাজ না এগোলে শান্তভাবে তথ্যসহ সুপারভাইজারকে জানান এবং সময়সীমা রক্ষা নিশ্চিত করুন।',
    ['talk', 'understand', 'help', 'plan', 'supervisor', 'manager', 'deadline', 'team', 'communicate', 'support'], ['কথা', 'সাহায্য', 'পরিকল্পনা', 'সুপারভাইজার', 'সময়', 'দল']),
  hr: Q('hr', 'hr', 'What are your biggest strength and one weakness?', 'আপনার সবচেয়ে বড় শক্তি এবং একটি দুর্বলতা কী?',
    'Name a real strength with a short example, then a real weakness and the steps you are taking to improve it.',
    'একটি সত্যিকারের শক্তি উদাহরণসহ বলুন, তারপর একটি সত্যিকারের দুর্বলতা এবং তা কাটাতে আপনি কী করছেন তা জানান।',
    ['strength', 'weakness', 'example', 'improve', 'learn', 'working on', 'practice'], ['শক্তি', 'দুর্বলতা', 'উদাহরণ', 'উন্নতি', 'শিখ']),
  salary: Q('sal', 'salary', 'What salary do you expect, and why?', 'আপনি কত বেতন আশা করেন এবং কেন?',
    'Show you have researched the pay scale for the post, state a reasonable range, and say you are open to the organization\'s standard scale and growth.',
    'পদটির বেতন কাঠামো জানেন তা দেখান, যুক্তিসঙ্গত একটি পরিসর বলুন এবং প্রতিষ্ঠানের নির্ধারিত স্কেল ও বিকাশের সুযোগে আপনি নমনীয় তা জানান।',
    ['scale', 'range', 'market', 'experience', 'negotiable', 'growth', 'research', 'according'], ['স্কেল', 'পরিসর', 'অভিজ্ঞতা', 'বেতন', 'প্রতিষ্ঠান']),
  open: Q('open', 'open', 'Why should we select you for this post? Do you want to ask us anything?', 'এই পদে আমরা কেন আপনাকে নির্বাচন করব? আপনার কি আমাদের কিছু জিজ্ঞাসা আছে?',
    'Link your skills to the needs of the post, give one proof point, and close with one thoughtful question about the role or training.',
    'পদের চাহিদার সঙ্গে আপনার দক্ষতা মেলান, একটি প্রমাণ দিন এবং কাজ বা প্রশিক্ষণ নিয়ে একটি ভাবনাচিন্তাপূর্ণ প্রশ্ন দিয়ে শেষ করুন।',
    ['skill', 'contribute', 'learn', 'dedicated', 'fit', 'value', 'question', 'training', 'role'], ['দক্ষতা', 'অবদান', 'শিখ', 'নিষ্ঠা', 'প্রশ্ন', 'প্রশিক্ষণ']),
  followup: {
    id: 'fu', kind: 'followup',
    en: 'Could you give a specific example to support that?',
    bn: 'আপনার কথার সমর্থনে একটি নির্দিষ্ট উদাহরণ দিতে পারবেন?',
    model: {
      en: 'Use a real situation: what was the task, what did you do, and what was the result.',
      bn: 'একটি বাস্তব ঘটনা বলুন: কাজটি কী ছিল, আপনি কী করেছেন এবং ফল কী হয়েছে।'
    },
    keys: { en: ['example', 'when', 'result', 'task', 'did'], bn: ['উদাহরণ', 'যখন', 'ফল', 'কাজ'] }
  },
};

export const technical = {
  bcs: [
    Q('bcs1', 'tech', 'Why do you want to serve in the public administration of Bangladesh?', 'বাংলাদেশের জনপ্রশাসনে কাজ করতে চান কেন?',
      'Explain a genuine motivation for public service, link it to service delivery and accountability, and show awareness of the responsibilities that come with the post.',
      'জনসেবার প্রকৃত অনুপ্রেরণা ব্যাখ্যা করুন, সেবা প্রদান ও জবাবদিহির সঙ্গে যুক্ত করুন এবং পদের দায়িত্ব সম্পর্কে সচেতনতা দেখান।',
      ['public', 'service', 'people', 'citizen', 'accountab', 'responsib', 'development', 'country', 'serve'], ['জনসেবা', 'জনগণ', 'দেশ', 'জবাবদিহি', 'দায়িত্ব', 'উন্নয়ন']),
    Q('bcs2', 'tech', 'What are the Sustainable Development Goals, and which one matters most for Bangladesh?', 'টেকসই উন্নয়ন অভীষ্ট (এসডিজি) কী এবং বাংলাদেশের জন্য কোনটি সবচেয়ে গুরুত্বপূর্ণ?',
      'The SDGs are 17 global goals to be achieved by 2030, covering poverty, health, education, climate and more. Pick one and justify it with national context.',
      'এসডিজি হলো ২০৩০ সালের মধ্যে অর্জনের জন্য ১৭টি বৈশ্বিক লক্ষ্য। একটি লক্ষ্য বেছে দেশের প্রেক্ষাপটে যুক্তি দিন।',
      ['17', '2030', 'goal', 'poverty', 'education', 'climate', 'health', 'sustainable', 'global'], ['১৭', '২০৩০', 'লক্ষ্য', 'দারিদ্র্য', 'শিক্ষা', 'জলবায়ু', 'স্বাস্থ্য']),
    Q('bcs3', 'tech', 'Explain how the Padma Bridge can change the economy of the south-west region.', 'পদ্মা সেতু দক্ষিণ-পশ্চিমাঞ্চলের অর্থনীতি কীভাবে বদলাতে পারে?',
      'Better road connectivity to Dhaka, lower transport cost and time, growth in agriculture, industry and tourism, and new jobs. Mention a limitation such as the need for supporting infrastructure.',
      'ঢাকার সঙ্গে সড়ক যোগাযোগ উন্নত হবে, পরিবহন খরচ ও সময় কমবে, কৃষি-শিল্প-পর্যটন বাড়বে এবং কর্মসংস্থান তৈরি হবে।',
      ['connect', 'transport', 'cost', 'time', 'agriculture', 'industry', 'tourism', 'job', 'gdp', 'south'], ['যোগাযোগ', 'পরিবহন', 'কৃষি', 'শিল্প', 'পর্যটন', 'কর্মসংস্থান']),
  ],
  bank: [
    Q('bank1', 'tech', 'What is the difference between a commercial bank and the central bank?', 'বাণিজ্যিক ব্যাংক ও কেন্দ্রীয় ব্যাংকের মধ্যে পার্থক্য কী?',
      'A commercial bank takes deposits and gives loans to the public. The central bank issues currency, sets monetary policy, regulates banks and acts as the banker to the government and banks.',
      'বাণিজ্যিক ব্যাংক জনগণের আমানত নেয় ও ঋণ দেয়। কেন্দ্রীয় ব্যাংক মুদ্রা ইস্যু করে, মুদ্রানীতি ঠিক করে এবং ব্যাংক নিয়ন্ত্রণ করে।',
      ['deposit', 'loan', 'currency', 'monetary', 'policy', 'regulat', 'central', 'commercial', 'government'], ['আমানত', 'ঋণ', 'মুদ্রা', 'মুদ্রানীতি', 'নিয়ন্ত্রণ']),
    Q('bank2', 'tech', 'What is KYC, and why does it matter for a bank?', 'কেওয়াইসি কী এবং ব্যাংকের জন্য এটি গুরুত্বপূর্ণ কেন?',
      'KYC means Know Your Customer: verifying identity and risk profile. It prevents fraud, money laundering and terror financing, and is required by regulators.',
      'কেওয়াইসি মানে গ্রাহককে জানা: পরিচয় ও ঝুঁকির তথ্য যাচাই। এটি জালিয়াতি ও মানি লন্ডারিং রোধ করে।',
      ['know your customer', 'identity', 'verify', 'fraud', 'money laundering', 'risk', 'regulat', 'compliance'], ['গ্রাহক', 'পরিচয়', 'যাচাই', 'জালিয়াতি', 'মানি লন্ডারিং', 'ঝুঁকি']),
    Q('bank3', 'tech', 'How does a bank earn its profit?', 'ব্যাংক কীভাবে মুনাফা অর্জন করে?',
      'Mainly from the gap between the interest it charges on loans and the interest it pays on deposits, plus fees, commissions and investment income.',
      'প্রধানত ঋণের সুদ ও আমানতের সুদের ব্যবধান, এর সঙ্গে ফি, কমিশন ও বিনিয়োগ আয় থেকে।',
      ['interest', 'margin', 'spread', 'loan', 'deposit', 'fee', 'commission', 'investment'], ['সুদ', 'ব্যবধান', 'ঋণ', 'আমানত', 'ফি', 'কমিশন', 'বিনিয়োগ']),
  ],
  tech: [
    Q('tech1', 'tech', 'What is the difference between an array and a linked list?', 'অ্যারে ও লিঙ্কড লিস্টের মধ্যে পার্থক্য কী?',
      'An array stores items in contiguous memory with O(1) index access but costly insertion in the middle. A linked list stores nodes with pointers, so insertion and deletion are cheap but access is O(n).',
      'অ্যারে ধারাবাহিক মেমরিতে আইটেম রাখে, ইন্ডেক্স দিয়ে O(1) সময়ে পাওয়া যায় কিন্তু মাঝখানে ঢোকানো ব্যয়বহুল। লিঙ্কড লিস্টে নোড পয়েন্টার দিয়ে যুক্ত থাকে, তাই ঢোকানো ও মোছা সহজ কিন্তু অ্যাক্সেস O(n)।',
      ['memory', 'index', 'pointer', 'node', 'insert', 'delete', 'access', 'o(1)', 'o(n)', 'contiguous'], ['মেমরি', 'ইন্ডেক্স', 'পয়েন্টার', 'নোড', 'ঢোকানো', 'মোছা']),
    Q('tech2', 'tech', 'What is a REST API? Explain what happens when a browser requests a web page.', 'রেস্ট এপিআই কী? ব্রাউজার ওয়েব পেজ চাইলে কী ঘটে ব্যাখ্যা করুন।',
      'A REST API exposes resources over HTTP using methods like GET and POST and returns data such as JSON. A browser resolves the domain through DNS, opens a connection, sends an HTTP request, and renders the response.',
      'রেস্ট এপিআই এইচটিটিপির মাধ্যমে GET, POST ইত্যাদি মেথড দিয়ে রিসোর্স দেয় এবং JSON এর মতো ডেটা ফেরত দেয়।',
      ['http', 'get', 'post', 'json', 'dns', 'server', 'request', 'response', 'resource', 'stateless'], ['এইচটিটিপি', 'ডিএনএস', 'সার্ভার', 'রিকোয়েস্ট', 'রেসপন্স', 'ডেটা']),
    Q('tech3', 'tech', 'What is database normalization and why is it used?', 'ডেটাবেস নরমালাইজেশন কী এবং কেন ব্যবহার করা হয়?',
      'Normalization organizes tables to reduce redundancy and avoid update, insert and delete anomalies, using normal forms such as 1NF, 2NF and 3NF.',
      'নরমালাইজেশন টেবিল সাজিয়ে পুনরাবৃত্তি কমায় এবং আপডেট, ইনসার্ট ও ডিলিট অসংগতি এড়ায়।',
      ['redundan', 'duplicate', 'anomal', '1nf', '2nf', '3nf', 'table', 'key', 'consisten'], ['পুনরাবৃত্তি', 'অসংগতি', 'টেবিল', 'কী', 'সামঞ্জস্য']),
    Q('tech4', 'tech', 'Explain the four pillars of object-oriented programming with a small example.', 'অবজেক্ট-ওরিয়েন্টেড প্রোগ্রামিংয়ের চার স্তম্ভ একটি ছোট উদাহরণসহ ব্যাখ্যা করুন।',
      'Encapsulation hides data behind methods, abstraction exposes only what is needed, inheritance reuses behaviour from a parent class, and polymorphism lets different classes respond to the same call in their own way.',
      'এনক্যাপসুলেশন মেথডের আড়ালে ডেটা রাখে, অ্যাবস্ট্রাকশন শুধু প্রয়োজনীয় অংশ দেখায়, ইনহেরিটেন্স প্যারেন্ট ক্লাসের আচরণ পুনরায় ব্যবহার করে, আর পলিমরফিজম ভিন্ন ক্লাসকে একই কলে নিজের মতো সাড়া দিতে দেয়।',
      ['encapsulation', 'abstraction', 'inheritance', 'polymorphism', 'class', 'object', 'method', 'example'], ['এনক্যাপসুলেশন', 'অ্যাবস্ট্রাকশন', 'ইনহেরিটেন্স', 'পলিমরফিজম', 'ক্লাস'], 'fresher'),
    Q('tech5', 'tech', 'How does a database index work, and when can it hurt performance?', 'ডেটাবেস ইন্ডেক্স কীভাবে কাজ করে এবং কখন তা পারফরম্যান্সের ক্ষতি করে?',
      'An index is a separate sorted structure, usually a B-tree, that lets the database find rows without scanning the whole table. It speeds up reads but slows writes and uses storage.',
      'ইন্ডেক্স একটি আলাদা সাজানো কাঠামো, সাধারণত বি-ট্রি, যা পুরো টেবিল স্ক্যান না করেই সারি খুঁজে দেয়।',
      ['index', 'b-tree', 'scan', 'read', 'write', 'insert', 'update', 'storage', 'query', 'filter', 'join'], ['ইন্ডেক্স', 'স্ক্যান', 'কুয়েরি', 'ইনসার্ট'], 'junior'),
    Q('tech6', 'tech', 'How do you resolve a merge conflict in Git, and how do you avoid them in a team?', 'গিটে মার্জ কনফ্লিক্ট কীভাবে সমাধান করেন এবং দলে কীভাবে এড়ান?',
      'Open the conflicted files, choose or combine the right changes, mark them resolved, run the tests and commit. Avoid conflicts with small branches and frequent updates from main.',
      'কনফ্লিক্টযুক্ত ফাইল খুলে সঠিক পরিবর্তন বেছে বা মিলিয়ে নিন, সমাধান চিহ্নিত করুন, টেস্ট চালান ও কমিট করুন।',
      ['branch', 'merge', 'conflict', 'rebase', 'pull', 'commit', 'test', 'review', 'pull request'], ['ব্রাঞ্চ', 'মার্জ', 'কনফ্লিক্ট', 'কমিট'], 'junior'),
    Q('tech7', 'tech', 'Design a rate limiter for a public API. What algorithm would you choose and what trade-offs do you see?', 'একটি পাবলিক এপিআইয়ের জন্য রেট লিমিটার ডিজাইন করুন। কোন অ্যালগরিদম বেছে নেবেন এবং ট্রেড-অফ কী?',
      'Identify the client by key or IP, then count requests per window. A token bucket allows short bursts, a sliding window is more accurate but costs more memory, and a fixed window is simple but allows spikes at the boundary.',
      'ক্লায়েন্টকে কী বা আইপি দিয়ে চিনে প্রতি উইন্ডোতে অনুরোধ গুনুন। টোকেন বাকেট ছোট বার্স্ট দেয়, স্লাইডিং উইন্ডো নির্ভুল কিন্তু বেশি মেমরি নেয়।',
      ['token bucket', 'sliding window', 'fixed window', 'redis', '429', 'distributed', 'burst', 'counter', 'trade-off', 'scale'], ['টোকেন', 'উইন্ডো', 'রেডিস', 'কাউন্টার', 'স্কেল'], 'mid'),
    Q('tech8', 'tech', 'Your service latency doubled after a release. How do you investigate and fix it?', 'একটি রিলিজের পর আপনার সার্ভিসের লেটেন্সি দ্বিগুণ হয়েছে। কীভাবে খুঁজে বের করে ঠিক করবেন?',
      'Confirm with metrics and the release timeline, compare traces to find the slow component, check database queries, cache hit rates and external calls, then roll back if users are hurting. Fix the root cause and add a test or alert.',
      'মেট্রিক ও রিলিজের সময়রেখা দিয়ে নিশ্চিত হন, ট্রেস তুলনা করে ধীর অংশ খুঁজুন, ডেটাবেস কুয়েরি, ক্যাশ হিট রেট ও বাহ্যিক কল দেখুন।',
      ['metric', 'trace', 'profil', 'query', 'cache', 'rollback', 'root cause', 'alert', 'monitor', 'post-mortem'], ['মেট্রিক', 'ট্রেস', 'ক্যাশ', 'রোলব্যাক', 'মূল কারণ'], 'mid'),
  ],
};

export const QUESTIONS_PER_INTERVIEW = 7;

export const INTERVIEW_PLAN = {
  10: { intro: 1, github: 1, cv: 1, bank: 4, followups: 0 },
  15: { intro: 1, github: 1, cv: 1, bank: 6, followups: 1 },
  20: { intro: 1, github: 2, cv: 1, bank: 8, followups: 2 },
};

const BANK_MAX = 10;
export const plannedBase = (minutes) => {
  const p = INTERVIEW_PLAN[minutes];
  return p ? p.intro + p.github + p.cv + p.bank : QUESTIONS_PER_INTERVIEW;
};
export const plannedTotal = (minutes) => {
  const p = INTERVIEW_PLAN[minutes];
  return p ? plannedBase(minutes) + p.followups : QUESTIONS_PER_INTERVIEW;
};
export const bankRequestCount = (minutes) => {
  const p = INTERVIEW_PLAN[minutes];
  return p ? Math.min(BANK_MAX, p.bank + p.github + p.cv) : QUESTIONS_PER_INTERVIEW;
};
export const githubRequestCount = (minutes) => INTERVIEW_PLAN[minutes]?.github ?? 1;

export function verifyPlan(minutes, questions, ctx = {}) {
  const plan = INTERVIEW_PLAN[minutes];
  const kinds = questions.map((q) =>
    q.id.startsWith('bank_') ? 'bank' :
      q.id.startsWith('gh_') || q.kind === 'github' ? 'github' :
        q.kind === 'cv' ? 'cv' : q.id === 'intro' ? 'intro' : 'local'
  );
  const count = (k) => kinds.filter((x) => x === k).length;
  const problems = [];

  if (!plan) problems.push(`no plan for ${minutes} min, used the default list`);
  else {
    if (questions.length !== plannedBase(minutes)) problems.push(`expected ${plannedBase(minutes)} questions before follow-ups, got ${questions.length}`);
    if (kinds[0] !== 'intro') problems.push('first question is not the intro');
    if (count('github') > plan.github) problems.push(`more than ${plan.github} GitHub question(s)`);
    if (count('cv') > plan.cv) problems.push(`more than ${plan.cv} CV question(s)`);
  }

  const summary = `${minutes} min -> ${questions.length} questions (+${plan?.followups ?? 0} follow-up(s) live): intro ${count('intro')}, GitHub ${count('github')}, CV ${count('cv')}, bank ${count('bank')}, local-fallback ${count('local')}`;
  console.log('[verify plan]', problems.length ? 'FAIL' : 'PASS', '|', summary);
  console.log('[verify plan] order:', kinds.join(' > '));
  if (plan && count('github') < plan.github) console.log('[verify plan] note: fewer GitHub questions than planned ->', ctx.githubLink ? 'a GitHub link is saved but the GitHub server gave too few' : 'no GitHub link in your profile', '-> a bank question took the slot');
  if (plan && count('cv') < plan.cv) console.log('[verify plan] note: no CV question ->', !ctx.cv ? 'no CV reached the interview' : 'the CV has no eligible experience, education gap or skill data', '-> a bank question took the slot');
  if (count('local')) console.log('[verify plan] note: local-fallback questions are in the list');
  problems.forEach((x) => console.log('[verify plan] PROBLEM:', x));
  return { ok: !problems.length, problems, kinds };
}

export function pickTechnical(all, level, count = 3) {
  const shuffle = (items) => [...items].sort(() => Math.random() - 0.5);
  const fits = (q) => !q.level || q.level === 'all' || q.level === level;
  const picked = [
    ...shuffle(all.filter((q) => q.level === level)),
    ...shuffle(all.filter((q) => !q.level || q.level === 'all')),
  ];
  if (picked.length < count) {
    picked.push(...shuffle(all.filter((q) => !fits(q))).sort(
      (a, b) => Math.abs(rank(a.level) - rank(level)) - Math.abs(rank(b.level) - rank(level))
    ));
  }
  return picked.slice(0, count);
}
const rank = (level) => ({ fresher: 0, junior: 1, mid: 2 }[level] ?? 1);

export function buildQuestions({ track, cv, level, minutes, github = [], bankQuestions = [] }) {
  const all = technical[track] || technical.bcs;
  const plan = INTERVIEW_PLAN[minutes];

  if (plan) {
    const gh = github.slice(0, plan.github);
    const cvQs = cvQuestions(cv, 1);
    const own = [...gh, ...cvQs];
    const bankNeed = plan.bank + (plan.github + plan.cv - own.length);
    const local = pickTechnical(all, level || 'fresher', bankNeed);
    const bank = [...bankQuestions, ...local].slice(0, bankNeed);
    return [common.intro, ...own, ...bank];
  }

  const tech = pickTechnical(all, level || 'fresher');
  const cvQs = cvQuestions(cv, 1);
  const order = [common.intro, ...cvQs, ...github, tech[0], tech[1], common.situational, tech[2], common.hr, common.salary, common.open].filter(Boolean);
  while (order.length > QUESTIONS_PER_INTERVIEW) order.splice(order.length - 3, 1);
  return order;
}

function cvQuestions(cv, max = 1) {
  if (!cv || max <= 0) return [];

  const EMPTY = /^(no|none|nil|n\/?a|not applicable|-+|no (work )?(experience|projects?|skills?))( yet)?\.?$/i;
  const valid = (value) => {
    if (value == null) return '';
    if (Array.isArray(value)) return value.map(valid).find(Boolean) || '';
    if (typeof value === 'object') {
      return valid(value.name || value.title || value.role || value.position || value.skill || value.company || value.organization);
    }
    const text = String(value).trim();
    return text && !EMPTY.test(text) ? text : '';
  };
  const first = (value) => {
    if (Array.isArray(value)) return value.map(valid).find(Boolean) || '';
    return String(value || '').split(/[,;\n]/).map(valid).find(Boolean) || '';
  };
  const shuffle = (items) => [...items].sort(() => Math.random() - 0.5);

  const candidates = [];

  // Experience category: only available when actual role/organization data exists.
  const experience = Array.isArray(cv.experience) ? cv.experience[0] : cv.experience;
  if (experience && typeof experience === 'object') {
    const role = valid(experience.role || experience.position || experience.title);
    const organization = valid(experience.organization || experience.company || experience.employer);
    if (role || organization) {
      const context = [role, organization].filter(Boolean).join(' at ');
      const templates = [
        Q('cvexp-responsibilities', 'cv',
          `You worked as ${context}. What were your main responsibilities in this role?`,
          `আপনি ${context} হিসেবে কাজ করেছেন। এই পদে আপনার প্রধান দায়িত্বগুলো কী ছিল?`,
          'Describe your regular responsibilities, your own contribution, and the outcomes of your work.',
          'আপনার নিয়মিত দায়িত্ব, নিজের অবদান এবং কাজের ফলাফল ব্যাখ্যা করুন।',
          ['responsibility', 'task', 'role', 'contribution', 'work', 'result'], ['দায়িত্ব', 'কাজ', 'ভূমিকা', 'অবদান', 'ফলাফল']),
        Q('cvexp-problem', 'cv',
          `You worked as ${context}. What was a significant problem or challenge you faced in this role?`,
          `আপনি ${context} হিসেবে কাজ করেছেন। এই কাজে আপনার সম্মুখীন হওয়া উল্লেখযোগ্য সমস্যা বা চ্যালেঞ্জ কী ছিল?`,
          'Explain the situation, why it was challenging, and what was at stake.',
          'পরিস্থিতি, কেন এটি চ্যালেঞ্জিং ছিল এবং কী ঝুঁকি ছিল তা ব্যাখ্যা করুন।',
          ['problem', 'challenge', 'situation', 'difficulty', 'issue'], ['সমস্যা', 'চ্যালেঞ্জ', 'পরিস্থিতি', 'কঠিন']),
        Q('cvexp-resolution', 'cv',
          `You worked as ${context}. Describe a problem you faced and how you resolved it.`,
          `আপনি ${context} হিসেবে কাজ করেছেন। একটি সমস্যার কথা বলুন এবং কীভাবে সেটি সমাধান করেছিলেন তা ব্যাখ্যা করুন।`,
          'Describe the problem, the steps you personally took, why you chose that approach, and the result.',
          'সমস্যা, আপনি নিজে কী পদক্ষেপ নিয়েছিলেন, কেন সেই পদ্ধতি বেছে নিয়েছিলেন এবং ফলাফল ব্যাখ্যা করুন।',
          ['problem', 'resolve', 'solution', 'steps', 'decision', 'result'], ['সমস্যা', 'সমাধান', 'পদক্ষেপ', 'সিদ্ধান্ত', 'ফলাফল']),
        Q('cvexp-strengths', 'cv',
          `You worked as ${context}. What strengths helped you perform well, and what weakness did you have to improve?`,
          `আপনি ${context} হিসেবে কাজ করেছেন। ভালো কাজ করতে কোন শক্তিগুলো আপনাকে সাহায্য করেছে এবং কোন দুর্বলতা উন্নত করতে হয়েছে?`,
          'Give a real example of a strength and explain one weakness you identified and how you worked to improve it.',
          'একটি শক্তির বাস্তব উদাহরণ দিন এবং একটি দুর্বলতা কীভাবে উন্নত করেছেন তা ব্যাখ্যা করুন।',
          ['strength', 'weakness', 'improve', 'example', 'learn', 'develop'], ['শক্তি', 'দুর্বলতা', 'উন্নতি', 'উদাহরণ', 'শেখা']),
      ];
      candidates.push(shuffle(templates)[0]);
    }
  } else if (valid(experience)) {
    // A plain-text experience field is valid data, but it may not contain a role or organization.
    // Do not invent either; ask about the experience exactly as described in the CV.
    candidates.push(Q('cvexp-general', 'cv',
      `Your CV lists this experience: ${valid(experience)}. What were your main responsibilities?`,
      `আপনার সিভিতে এই অভিজ্ঞতার কথা উল্লেখ আছে: ${valid(experience)}। আপনার প্রধান দায়িত্বগুলো কী ছিল?`,
      'Describe your responsibilities and your own contribution.',
      'আপনার দায়িত্ব ও নিজের অবদান ব্যাখ্যা করুন।',
      ['responsibility', 'task', 'role', 'contribution', 'work'], ['দায়িত্ব', 'কাজ', 'ভূমিকা', 'অবদান']));
  }

  // Education category: only available when a positive gap duration was parsed.
  const gapYears = Number(cv.gapYears);
  if (Number.isFinite(gapYears) && gapYears > 0) {
    candidates.push(Q('cvgap', 'cv',
      `I see a gap of ${gapYears} year(s) in your education history. What did you do during that time?`,
      `আপনার শিক্ষাজীবনে ${gapYears} বছরের বিরতি দেখা যাচ্ছে। ওই সময়ে আপনি কী করেছেন?`,
      'Be honest and specific: explain what you did during the gap, what you learned, and how you used the time.',
      'সৎ ও নির্দিষ্টভাবে বলুন: বিরতির সময় কী করেছেন, কী শিখেছেন এবং সময়টি কীভাবে কাজে লাগিয়েছেন।',
      ['learn', 'prepar', 'study', 'work', 'course', 'skill'], ['শিখ', 'প্রস্তুতি', 'পড়াশোনা', 'কাজ', 'দক্ষতা']));
  }

  // Skills category: one real skill is enough to make this category eligible.
  const skill = first(cv.skills);
  if (skill) {
    candidates.push(Q('cvskill', 'cv',
      `You mentioned in your cv you know ${skill}. Have you built any real-world project based on this?`,
      `আপনি উল্লেখ করেছেন যে আপনার ${skill} দক্ষতা রয়েছে। এই দক্ষতার ওপর ভিত্তি করে কি কোনো বাস্তব প্রজেক্ট তৈরি করেছেন?`,
      'Describe the real-world project, the problem it addressed, how you applied the skill, your contribution, and the outcome. If you have not built one, explain how you have used or practised the skill.',
      'বাস্তব প্রজেক্টটি, এটি কোন সমস্যা সমাধান করেছে, দক্ষতাটি কীভাবে ব্যবহার করেছেন, আপনার অবদান এবং ফলাফল ব্যাখ্যা করুন। প্রজেক্ট না করে থাকলে কীভাবে দক্ষতাটি ব্যবহার বা অনুশীলন করেছেন তা বলুন।',
      ['project', 'real-world', 'built', 'skill', 'used', 'problem', 'result'], ['প্রজেক্ট', 'বাস্তব', 'তৈরি', 'দক্ষতা', 'ব্যবহার', 'সমস্যা', 'ফলাফল']));
  }

  // Randomly choose one eligible category. Experience templates are randomized within that category.
  return candidates.length ? shuffle(candidates).slice(0, max) : [];
}
