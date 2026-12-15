// Interview question bank (mock). In production this lives in the admin-managed bank (see requirements §5):
// designation-wise technical, HR and situational questions with model answers and scoring rubrics.
// kind: intro | cv | tech | situational | hr | salary | open.   `keys` are rubric keywords used by the demo scorer.
// `level` (optional): 'fresher' | 'junior' | 'mid'. No level means the question suits everyone.
const Q = (id, kind, en, bn, modelEn, modelBn, keysEn, keysBn = [], level) => ({ id, kind, en, bn, model: { en: modelEn, bn: modelBn }, keys: { en: keysEn, bn: keysBn }, ...(level ? { level } : {}) });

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
  followup: { id: 'fu', kind: 'followup', en: 'Could you give a specific example to support that?', bn: 'আপনার কথার সমর্থনে একটি নির্দিষ্ট উদাহরণ দিতে পারবেন?',
    model: { en: 'Use a real situation: what was the task, what did you do, and what was the result.', bn: 'একটি বাস্তব ঘটনা বলুন: কাজটি কী ছিল, আপনি কী করেছেন এবং ফল কী হয়েছে।' }, keys: { en: ['example', 'when', 'result', 'task', 'did'], bn: ['উদাহরণ', 'যখন', 'ফল', 'কাজ'] } },
};

export const technical = {
  bcs: [
    Q('bcs1', 'tech', 'Why do you want to serve in the public administration of Bangladesh?', 'বাংলাদেশের জনপ্রশাসনে কাজ করতে চান কেন?',
      'Explain a genuine motivation for public service, link it to service delivery and accountability, and show awareness of the responsibilities that come with the post.',
      'জনসেবার প্রকৃত অনুপ্রেরণা ব্যাখ্যা করুন, সেবা প্রদান ও জবাবদিহির সঙ্গে যুক্ত করুন এবং পদের দায়িত্ব সম্পর্কে সচেতনতা দেখান।',
      ['public', 'service', 'people', 'citizen', 'accountab', 'responsib', 'development', 'country', 'serve'], ['জনসেবা', 'জনগণ', 'দেশ', 'জবাবদিহি', 'দায়িত্ব', 'উন্নয়ন']),
    Q('bcs2', 'tech', 'What are the Sustainable Development Goals, and which one matters most for Bangladesh?', 'টেকসই উন্নয়ন অভীষ্ট (এসডিজি) কী এবং বাংলাদেশের জন্য কোনটি সবচেয়ে গুরুত্বপূর্ণ?',
      'The SDGs are 17 global goals to be achieved by 2030, covering poverty, health, education, climate and more. Pick one (for example climate action or quality education), and justify it with national context.',
      'এসডিজি হলো ২০৩০ সালের মধ্যে অর্জনের জন্য ১৭টি বৈশ্বিক লক্ষ্য, যেখানে দারিদ্র্য, স্বাস্থ্য, শিক্ষা, জলবায়ু ইত্যাদি আছে। একটি লক্ষ্য বেছে দেশের প্রেক্ষাপটে যুক্তি দিন।',
      ['17', '2030', 'goal', 'poverty', 'education', 'climate', 'health', 'sustainable', 'global'], ['১৭', '২০৩০', 'লক্ষ্য', 'দারিদ্র্য', 'শিক্ষা', 'জলবায়ু', 'স্বাস্থ্য']),
    Q('bcs3', 'tech', 'Explain how the Padma Bridge can change the economy of the south-west region.', 'পদ্মা সেতু দক্ষিণ-পশ্চিমাঞ্চলের অর্থনীতি কীভাবে বদলাতে পারে?',
      'Better road connectivity to Dhaka, lower transport cost and time, growth in agriculture, industry and tourism, and new jobs. Mention a limitation such as the need for supporting infrastructure.',
      'ঢাকার সঙ্গে সড়ক যোগাযোগ উন্নত হবে, পরিবহন খরচ ও সময় কমবে, কৃষি-শিল্প-পর্যটন বাড়বে এবং কর্মসংস্থান তৈরি হবে। সহায়ক অবকাঠামোর প্রয়োজনের মতো একটি সীমাবদ্ধতাও বলুন।',
      ['connect', 'transport', 'cost', 'time', 'agriculture', 'industry', 'tourism', 'job', 'gdp', 'south'], ['যোগাযোগ', 'পরিবহন', 'কৃষি', 'শিল্প', 'পর্যটন', 'কর্মসংস্থান', 'জিডিপি']),
  ],
  bank: [
    Q('bank1', 'tech', 'What is the difference between a commercial bank and the central bank?', 'বাণিজ্যিক ব্যাংক ও কেন্দ্রীয় ব্যাংকের মধ্যে পার্থক্য কী?',
      'A commercial bank takes deposits and gives loans to the public. The central bank issues currency, sets monetary policy, regulates banks and acts as the banker to the government and banks.',
      'বাণিজ্যিক ব্যাংক জনগণের আমানত নেয় ও ঋণ দেয়। কেন্দ্রীয় ব্যাংক মুদ্রা ইস্যু করে, মুদ্রানীতি ঠিক করে, ব্যাংক নিয়ন্ত্রণ করে এবং সরকার ও ব্যাংকের ব্যাংকার হিসেবে কাজ করে।',
      ['deposit', 'loan', 'currency', 'monetary', 'policy', 'regulat', 'central', 'commercial', 'government'], ['আমানত', 'ঋণ', 'মুদ্রা', 'মুদ্রানীতি', 'নিয়ন্ত্রণ', 'কেন্দ্রীয়', 'বাণিজ্যিক']),
    Q('bank2', 'tech', 'What is KYC, and why does it matter for a bank?', 'কেওয়াইসি কী এবং ব্যাংকের জন্য এটি গুরুত্বপূর্ণ কেন?',
      'KYC means Know Your Customer: verifying identity and risk profile. It prevents fraud, money laundering and terror financing, and is required by regulators.',
      'কেওয়াইসি মানে গ্রাহককে জানা: পরিচয় ও ঝুঁকির তথ্য যাচাই। এটি জালিয়াতি, মানি লন্ডারিং ও সন্ত্রাসে অর্থায়ন রোধ করে এবং নিয়ন্ত্রক সংস্থার বাধ্যতামূলক শর্ত।',
      ['know your customer', 'identity', 'verify', 'fraud', 'money laundering', 'risk', 'regulat', 'compliance'], ['গ্রাহক', 'পরিচয়', 'যাচাই', 'জালিয়াতি', 'মানি লন্ডারিং', 'ঝুঁকি']),
    Q('bank3', 'tech', 'How does a bank earn its profit?', 'ব্যাংক কীভাবে মুনাফা অর্জন করে?',
      'Mainly from the gap between the interest it charges on loans and the interest it pays on deposits (net interest margin), plus fees, commissions and investment income.',
      'প্রধানত ঋণের সুদ ও আমানতের সুদের ব্যবধান (নেট ইন্টারেস্ট মার্জিন), এর সঙ্গে ফি, কমিশন ও বিনিয়োগ আয় থেকে।',
      ['interest', 'margin', 'spread', 'loan', 'deposit', 'fee', 'commission', 'investment'], ['সুদ', 'ব্যবধান', 'ঋণ', 'আমানত', 'ফি', 'কমিশন', 'বিনিয়োগ']),
  ],
  tech: [
    Q('tech1', 'tech', 'What is the difference between an array and a linked list?', 'অ্যারে ও লিঙ্কড লিস্টের মধ্যে পার্থক্য কী?',
      'An array stores items in contiguous memory with O(1) index access but costly insertion in the middle. A linked list stores nodes with pointers, so insertion and deletion are cheap but access is O(n).',
      'অ্যারে ধারাবাহিক মেমরিতে আইটেম রাখে, ইন্ডেক্স দিয়ে O(1) সময়ে পাওয়া যায় কিন্তু মাঝখানে ঢোকানো ব্যয়বহুল। লিঙ্কড লিস্টে নোড পয়েন্টার দিয়ে যুক্ত থাকে, তাই ঢোকানো ও মোছা সহজ কিন্তু অ্যাক্সেস O(n)।',
      ['memory', 'index', 'pointer', 'node', 'insert', 'delete', 'access', 'o(1)', 'o(n)', 'contiguous'], ['মেমরি', 'ইন্ডেক্স', 'পয়েন্টার', 'নোড', 'ঢোকানো', 'মোছা']),
    Q('tech2', 'tech', 'What is a REST API? Explain what happens when a browser requests a web page.', 'রেস্ট এপিআই কী? ব্রাউজার ওয়েব পেজ চাইলে কী ঘটে ব্যাখ্যা করুন।',
      'A REST API exposes resources over HTTP using methods like GET and POST and returns data such as JSON. A browser resolves the domain through DNS, opens a connection, sends an HTTP request, and renders the response.',
      'রেস্ট এপিআই এইচটিটিপির মাধ্যমে GET, POST ইত্যাদি মেথড দিয়ে রিসোর্স দেয় এবং JSON এর মতো ডেটা ফেরত দেয়। ব্রাউজার ডিএনএসের মাধ্যমে ডোমেইন খুঁজে সংযোগ খোলে, এইচটিটিপি রিকোয়েস্ট পাঠায় এবং রেসপন্স রেন্ডার করে।',
      ['http', 'get', 'post', 'json', 'dns', 'server', 'request', 'response', 'resource', 'stateless'], ['এইচটিটিপি', 'ডিএনএস', 'সার্ভার', 'রিকোয়েস্ট', 'রেসপন্স', 'ডেটা']),
    Q('tech3', 'tech', 'What is database normalization and why is it used?', 'ডেটাবেস নরমালাইজেশন কী এবং কেন ব্যবহার করা হয়?',
      'Normalization organizes tables to reduce redundancy and avoid update, insert and delete anomalies, using normal forms such as 1NF, 2NF and 3NF. Sometimes you denormalize for read performance.',
      'নরমালাইজেশন টেবিল সাজিয়ে পুনরাবৃত্তি কমায় এবং আপডেট, ইনসার্ট ও ডিলিট অসংগতি এড়ায়, যেমন ১এনএফ, ২এনএফ, ৩এনএফ। পড়ার গতির জন্য কখনও ডিনরমালাইজ করা হয়।',
      ['redundan', 'duplicate', 'anomal', '1nf', '2nf', '3nf', 'table', 'key', 'consisten'], ['পুনরাবৃত্তি', 'অসংগতি', 'টেবিল', 'কী', 'সামঞ্জস্য']),
    Q('tech4', 'tech', 'Explain the four pillars of object-oriented programming with a small example.', 'অবজেক্ট-ওরিয়েন্টেড প্রোগ্রামিংয়ের চার স্তম্ভ একটি ছোট উদাহরণসহ ব্যাখ্যা করুন।',
      'Encapsulation hides data behind methods, abstraction exposes only what is needed, inheritance reuses behaviour from a parent class, and polymorphism lets different classes respond to the same call in their own way. For example, Circle and Square both implement area().',
      'এনক্যাপসুলেশন মেথডের আড়ালে ডেটা রাখে, অ্যাবস্ট্রাকশন শুধু প্রয়োজনীয় অংশ দেখায়, ইনহেরিটেন্স প্যারেন্ট ক্লাসের আচরণ পুনরায় ব্যবহার করে, আর পলিমরফিজম ভিন্ন ক্লাসকে একই কলে নিজের মতো সাড়া দিতে দেয়। যেমন Circle ও Square দুটিই area() বাস্তবায়ন করে।',
      ['encapsulation', 'abstraction', 'inheritance', 'polymorphism', 'class', 'object', 'method', 'example'], ['এনক্যাপসুলেশন', 'অ্যাবস্ট্রাকশন', 'ইনহেরিটেন্স', 'পলিমরফিজম', 'ক্লাস'], 'fresher'),
    Q('tech5', 'tech', 'How does a database index work, and when can it hurt performance?', 'ডেটাবেস ইন্ডেক্স কীভাবে কাজ করে এবং কখন তা পারফরম্যান্সের ক্ষতি করে?',
      'An index is a separate sorted structure, usually a B-tree, that lets the database find rows without scanning the whole table. It speeds up reads on the indexed columns but slows inserts, updates and deletes and uses storage, so index only columns used in filters, joins and sorting.',
      'ইন্ডেক্স একটি আলাদা সাজানো কাঠামো, সাধারণত বি-ট্রি, যা পুরো টেবিল স্ক্যান না করেই সারি খুঁজে দেয়। এটি পড়া দ্রুত করে কিন্তু ইনসার্ট, আপডেট, ডিলিট ধীর করে ও জায়গা নেয়, তাই ফিল্টার, জয়েন ও সর্টে ব্যবহৃত কলামেই ইন্ডেক্স দিন।',
      ['index', 'b-tree', 'scan', 'read', 'write', 'insert', 'update', 'storage', 'query', 'filter', 'join'], ['ইন্ডেক্স', 'স্ক্যান', 'কুয়েরি', 'ইনসার্ট'], 'junior'),
    Q('tech6', 'tech', 'How do you resolve a merge conflict in Git, and how do you avoid them in a team?', 'গিটে মার্জ কনফ্লিক্ট কীভাবে সমাধান করেন এবং দলে কীভাবে এড়ান?',
      'Open the conflicted files, choose or combine the right changes, mark them resolved, run the tests and commit. To avoid conflicts: small branches, frequent rebases or pulls from main, clear ownership of files, and short-lived pull requests.',
      'কনফ্লিক্টযুক্ত ফাইল খুলে সঠিক পরিবর্তন বেছে বা মিলিয়ে নিন, সমাধান চিহ্নিত করুন, টেস্ট চালান ও কমিট করুন। এড়াতে: ছোট ব্রাঞ্চ, নিয়মিত মেইন থেকে পুল বা রিবেস, ফাইলের দায়িত্ব স্পষ্ট ও স্বল্পস্থায়ী পুল রিকোয়েস্ট।',
      ['branch', 'merge', 'conflict', 'rebase', 'pull', 'commit', 'test', 'review', 'pull request'], ['ব্রাঞ্চ', 'মার্জ', 'কনফ্লিক্ট', 'কমিট'], 'junior'),
    Q('tech7', 'tech', 'Design a rate limiter for a public API. What algorithm would you choose and what trade-offs do you see?', 'একটি পাবলিক এপিআইয়ের জন্য রেট লিমিটার ডিজাইন করুন। কোন অ্যালগরিদম বেছে নেবেন এবং ট্রেড-অফ কী?',
      'Identify the client by key or IP, then count requests per window. A token bucket allows short bursts at a steady average rate, a sliding window is more accurate but costs more memory, and a fixed window is simple but allows spikes at the boundary. Store counters in a shared fast store such as Redis, return 429 with a retry-after header, and think about distributed consistency and failure behaviour.',
      'ক্লায়েন্টকে কী বা আইপি দিয়ে চিনে প্রতি উইন্ডোতে অনুরোধ গুনুন। টোকেন বাকেট ছোট বার্স্ট ও স্থির গড় হার দেয়, স্লাইডিং উইন্ডো নির্ভুল কিন্তু বেশি মেমরি নেয়, ফিক্সড উইন্ডো সহজ কিন্তু সীমানায় স্পাইক হয়। কাউন্টার রেডিসের মতো শেয়ার্ড দ্রুত স্টোরে রাখুন, ৪২৯ ও retry-after হেডার দিন এবং ডিস্ট্রিবিউটেড সামঞ্জস্য ও ব্যর্থতার আচরণ ভাবুন।',
      ['token bucket', 'sliding window', 'fixed window', 'redis', '429', 'distributed', 'burst', 'counter', 'trade-off', 'scale'], ['টোকেন', 'উইন্ডো', 'রেডিস', 'কাউন্টার', 'স্কেল'], 'mid'),
    Q('tech8', 'tech', 'Your service latency doubled after a release. How do you investigate and fix it?', 'একটি রিলিজের পর আপনার সার্ভিসের লেটেন্সি দ্বিগুণ হয়েছে। কীভাবে খুঁজে বের করে ঠিক করবেন?',
      'Confirm with metrics and the release timeline, compare traces to find the slow component, check database queries, cache hit rates and external calls, then roll back if users are hurting. Fix the root cause, add a test or alert, and write a short post-mortem.',
      'মেট্রিক ও রিলিজের সময়রেখা দিয়ে নিশ্চিত হন, ট্রেস তুলনা করে ধীর অংশ খুঁজুন, ডেটাবেস কুয়েরি, ক্যাশ হিট রেট ও বাহ্যিক কল দেখুন, ব্যবহারকারী ক্ষতিগ্রস্ত হলে রোলব্যাক করুন। মূল কারণ ঠিক করে টেস্ট বা অ্যালার্ট যোগ করুন ও সংক্ষিপ্ত পোস্ট-মর্টেম লিখুন।',
      ['metric', 'trace', 'profil', 'query', 'cache', 'rollback', 'root cause', 'alert', 'monitor', 'post-mortem'], ['মেট্রিক', 'ট্রেস', 'ক্যাশ', 'রোলব্যাক', 'মূল কারণ'], 'mid'),
  ],
};

// Every interview has 7 main questions; the chosen length (10, 15, 20 min) only sets the time limit.
export const QUESTIONS_PER_INTERVIEW = 7;

/**
 * FIXED question mix per interview length. Change the numbers here and nothing else.
 *   intro     the opening question (always first)
 *   github    questions about the candidate's GitHub projects
 *   cv        questions from the candidate's CV (a missing GitHub question is replaced by a CV one)
 *   bank      questions from the question bank (database)
 *   followups LLM follow-ups added LIVE by the backend after bank answers (see backend/app/services/followup.py)
 *
 *   10 min: 1 intro + 1 GitHub + 1 CV + 4 bank                  = 7 questions
 *   15 min: 1 intro + 1 GitHub + 1 CV + 6 bank + 1 follow-up    = 10 questions
 *   20 min: 1 intro + 2 GitHub + 1 CV + 8 bank + 2 follow-ups   = 14 questions
 * Order asked: intro, then GitHub / CV, then the bank questions (follow-ups come right after a bank question).
 * Counts are strict: GitHub never gives more than `github`, CV never more than `cv`. If one of them cannot give a question
 * (no link, no CV, server error) a bank question fills that slot, so the total stays fixed.
 */
export const INTERVIEW_PLAN = {
  10: { intro: 1, github: 1, cv: 1, bank: 4, followups: 0 },
  15: { intro: 1, github: 1, cv: 1, bank: 6, followups: 1 },
  20: { intro: 1, github: 2, cv: 1, bank: 8, followups: 2 },
};
const BANK_MAX = 10; // the backend's /questions/plan accepts at most 10 questions per request
/** Questions in the list built before the interview starts (follow-ups are not in it yet). */
export const plannedBase = (minutes) => { const p = INTERVIEW_PLAN[minutes]; return p ? p.intro + p.github + p.cv + p.bank : QUESTIONS_PER_INTERVIEW; };
/** Questions the candidate will be asked in total, follow-ups included. */
export const plannedTotal = (minutes) => { const p = INTERVIEW_PLAN[minutes]; return p ? plannedBase(minutes) + p.followups : QUESTIONS_PER_INTERVIEW; };
/** How many bank questions to ask the backend for: the planned ones plus spares for a GitHub or CV slot that stays empty. */
export const bankRequestCount = (minutes) => { const p = INTERVIEW_PLAN[minutes]; return p ? Math.min(BANK_MAX, p.bank + p.github + p.cv) : QUESTIONS_PER_INTERVIEW; };
/** How many GitHub questions to ask the GitHub server for. */
export const githubRequestCount = (minutes) => INTERVIEW_PLAN[minutes]?.github ?? 1;

/**
 * Console check that the built list matches the plan. Logs one [verify plan] block and returns { ok, problems }.
 * It checks the total (follow-ups are added later by the backend), intro first, and the GitHub / CV / bank split.
 */
export function verifyPlan(minutes, questions, ctx = {}) {
  const plan = INTERVIEW_PLAN[minutes];
  const kinds = questions.map((q) => (q.id.startsWith('bank_') ? 'bank' : q.id.startsWith('gh_') || q.kind === 'github' ? 'github' : q.kind === 'cv' ? 'cv' : q.id === 'intro' ? 'intro' : 'local'));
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
  if (plan && count('github') < plan.github) console.log('[verify plan] note: fewer GitHub questions than planned ->', ctx.githubLink ? 'a GitHub link is saved but the GitHub server gave too few (see the [github questions] lines)' : 'no GitHub link in your profile', '-> a bank question took the slot');
  if (plan && count('cv') < plan.cv) console.log('[verify plan] note: no CV question ->', !ctx.cv ? 'no CV reached the interview (none uploaded, still parsing, or the upload failed: see the [cv] lines)' : 'the CV has no project, skill or gap year to ask about', '-> a bank question took the slot');
  if (count('local')) console.log('[verify plan] note: local-fallback questions are in the list -> the [bank] log shows why the backend gave too few');
  problems.forEach((x) => console.log('[verify plan] PROBLEM:', x));
  return { ok: !problems.length, problems, kinds };
}

/** Builds the question list for a session. `cv` = confirmed CV fields (skills, projects, gapYears, education). */
export function pickTechnical(all, level, count = 3) {
  const shuffle = (l) => [...l].sort(() => Math.random() - 0.5);
  const fits = (q) => !q.level || q.level === 'all' || q.level === level;
  // questions tagged for this level first, then untagged ones, then (only if still short) the rest
  const picked = [...shuffle(all.filter((q) => q.level === level)), ...shuffle(all.filter((q) => !q.level || q.level === 'all'))];
  if (picked.length < count) picked.push(...shuffle(all.filter((q) => !fits(q))).sort((a, b) => Math.abs(rank(a.level) - rank(level)) - Math.abs(rank(b.level) - rank(level))));
  return picked.slice(0, count);
}
const rank = (l) => ({ fresher: 0, junior: 1, mid: 2 }[l] ?? 1);

export function buildQuestions({ track, cv, level, minutes, github = [], bankQuestions = [] }) {
  const all = technical[track] || technical.bcs;
  // Fixed mix (see INTERVIEW_PLAN). Strict: an empty GitHub or CV slot is filled by one more bank question,
  // never by the other source, so the total never changes and neither source goes over its number.
  const plan = INTERVIEW_PLAN[minutes];
  if (plan) {
    const gh = github.slice(0, plan.github);
    const cvQs = cvQuestions(cv, plan.cv);
    const own = [...gh, ...cvQs];
    const bankNeed = plan.bank + (plan.github + plan.cv - own.length);
    const local = pickTechnical(all, level || 'fresher', bankNeed); // only used if the backend returns too few
    const bank = [...bankQuestions, ...local].slice(0, bankNeed);
    return [common.intro, ...own, ...bank];
  }
  const tech = pickTechnical(all, level || 'fresher');
  const n = QUESTIONS_PER_INTERVIEW;
  const cvQs = cvQuestions(cv, n > 5 ? 2 : 1); // short interviews keep room for technical questions
  const order = [common.intro, ...cvQs, ...github, tech[0], tech[1], common.situational, tech[2], common.hr, common.salary, common.open].filter(Boolean);
  // trim from the middle so the opening and the closing questions always stay
  while (order.length > n) order.splice(order.length - 3, 1);
  return order;
}

// Up to `max` questions from the confirmed CV fields: gap (if any), one project, one skill.
function cvQuestions(cv, max) {
  if (!cv) return [];
  const EMPTY = /^(no|none|nil|n\/?a|not applicable|-+|no (work )?(experience|projects?|skills?))( yet)?\.?$/i; // not a real entry
  const first = (text) => (text || '').split(/[,\n;]/).map((x) => x.trim()).find((x) => x && !EMPTY.test(x)) || '';
  const project = first(cv.projects);
  const skill = first(cv.skills);
  const list = [];
  if (cv.gapYears > 0) list.push(Q('cvgap', 'cv', `I see a gap of ${cv.gapYears} year(s) in your CV. What did you do during that time?`, `আপনার সিভিতে ${cv.gapYears} বছরের বিরতি দেখছি। ওই সময়ে আপনি কী করেছেন?`,
    'Be honest and specific: what you did, what you learned, and how you are ready now.', 'সৎ ও নির্দিষ্ট হোন: কী করেছেন, কী শিখেছেন এবং এখন আপনি কীভাবে প্রস্তুত।',
    ['learn', 'prepar', 'study', 'work', 'course', 'skill', 'ready'], ['শিখ', 'প্রস্তুতি', 'কাজ', 'দক্ষতা']));
  if (project) list.push(Q('cvproj', 'cv', `Your CV mentions "${project}". What did you do there, and what was the hardest part?`, `আপনার সিভিতে "${project}" আছে। এতে আপনার ভূমিকা কী ছিল এবং সবচেয়ে কঠিন অংশ কোনটি ছিল?`,
    'Describe the goal, your own role, the hardest problem, how you solved it, and the result.', 'লক্ষ্য, আপনার ভূমিকা, সবচেয়ে কঠিন সমস্যা, সমাধান এবং ফল বর্ণনা করুন।',
    ['role', 'team', 'tool', 'result', 'learn', 'challenge', 'built'], ['ভূমিকা', 'দল', 'ফল', 'শিখ', 'চ্যালেঞ্জ']));
  if (skill) list.push(Q('cvskill', 'cv', `You list ${skill} on your CV. Where have you used it, and what problem did you solve with it?`, `আপনার সিভিতে ${skill} আছে। এটি কোথায় ব্যবহার করেছেন এবং কোন সমস্যা সমাধান করেছেন?`,
    'Name a real project or task, the problem, how you used the skill, and what came of it.', 'একটি বাস্তব প্রজেক্ট বা কাজ, সমস্যা, দক্ষতাটি কীভাবে ব্যবহার করলেন এবং ফল বলুন।',
    ['project', 'used', 'problem', 'built', 'solve', 'result'], ['প্রজেক্ট', 'ব্যবহার', 'সমস্যা', 'ফল']));
  return list.slice(0, max);
}