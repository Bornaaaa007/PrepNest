// Sample question bank (mock). Replace with GET /api/questions in production.
// tracks: which designation tracks draw this question. Only 'tech' is live; 'bcs' and 'bank' mark retired content.
const G = ['bcs', 'bank', 'tech'];
const q = (id, tracks, subject, topic, difficulty, lang, text, options, answer, explanation) => ({
  id, tracks, subject, topic, difficulty, lang, text, options, answer, explanation, source: 'PrepNest sample',
});

const all = [
  // ---- Math and code samples
  q('qm01', G, 'Mathematics', 'Algebra', 'medium', 'en', 'If $x + \\frac{1}{x} = 3$, what is $x^2 + \\frac{1}{x^2}$?', ['$5$', '$7$', '$9$', '$11$'], 1, 'Square both sides: $x^2 + 2 + \\frac{1}{x^2} = 9$, so the value is $7$.'),
  q('qm02', G, 'Mathematics', 'Geometry', 'easy', 'bn', 'একটি বৃত্তের ব্যাসার্ধ $r = 7$ সেমি হলে ক্ষেত্রফল কত? ($\\pi = \\frac{22}{7}$)', ['$44$ বর্গ সেমি', '$154$ বর্গ সেমি', '$49$ বর্গ সেমি', '$308$ বর্গ সেমি'], 1, 'ক্ষেত্রফল $= \\pi r^2 = \\frac{22}{7} \\times 49 = 154$ বর্গ সেমি।'),
  q('qc01', ['tech'], 'Programming', 'JavaScript', 'easy', 'en', 'What does this code print?\n```js\nconst a = [1, 2, 3];\nconsole.log(a.map((n) => n * 2).length);\n```', ['2', '3', '6', '12'], 1, '`map` returns a new array with the same number of items, so the length is 3.'),
  q('qc02', ['tech'], 'Programming', 'SQL', 'medium', 'en', 'Which query returns each department with more than five employees?\n```sql\nSELECT dept, COUNT(*) FROM employees\nGROUP BY dept\n___ COUNT(*) > 5;\n```', ['`WHERE`', '`HAVING`', '`ORDER BY`', '`LIMIT`'], 1, '`HAVING` filters groups after aggregation.'),
  // ---- General (all tracks)
  q('q05', G, 'Mathematics', 'Percentage', 'easy', 'en', 'If 15% of a number is 45, the number is', ['200', '250', '300', '350'], 2, '15% of x = 45, so x = 45 ÷ 0.15 = 300.'),
  q('q06', G, 'Mathematics', 'Time and speed', 'medium', 'en', 'A 150 m long train passes a pole in 10 seconds. Its speed in km/h is', ['45', '54', '60', '72'], 1, 'Speed = 150 ÷ 10 = 15 m/s. Multiply by 18/5 to get 54 km/h.'),
  q('q07', G, 'English', 'Vocabulary', 'medium', 'en', "Choose the synonym of 'EPHEMERAL'.", ['Lasting', 'Short-lived', 'Ancient', 'Powerful'], 1, 'Ephemeral means lasting for a very short time.'),
  q('q08', G, 'English', 'Grammar', 'easy', 'en', 'She has been living in Dhaka ___ 2015.', ['for', 'since', 'from', 'by'], 1, "Use 'since' with a point in time (2015) and 'for' with a duration."),
  q('q09', G, 'English', 'Vocabulary', 'easy', 'en', "Choose the antonym of 'SCARCE'.", ['Rare', 'Abundant', 'Limited', 'Meagre'], 1, 'Scarce means in short supply, so its opposite is abundant.'),
  q('q10', G, 'Mental ability', 'Number series', 'medium', 'en', 'Find the next number: 2, 6, 12, 20, 30, ?', ['40', '42', '44', '36'], 1, 'The gaps are 4, 6, 8, 10, so the next gap is 12 and 30 + 12 = 42.'),
  // ---- BCS (also useful for bank)
  q('q01', ['bcs', 'bank'], 'Bangla Literature', 'Poets', 'easy', 'bn', 'বাংলাদেশের জাতীয় কবি কে?', ['রবীন্দ্রনাথ ঠাকুর', 'কাজী নজরুল ইসলাম', 'জসীমউদ্দীন', 'সুকান্ত ভট্টাচার্য'], 1, 'কাজী নজরুল ইসলাম বাংলাদেশের জাতীয় কবি।'),
  q('q02', ['bcs'], 'Bangla Literature', 'Poets', 'easy', 'bn', "'অগ্নিবীণা' কাব্যগ্রন্থের রচয়িতা কে?", ['জীবনানন্দ দাশ', 'কাজী নজরুল ইসলাম', 'মাইকেল মধুসূদন দত্ত', 'সুফিয়া কামাল'], 1, "'অগ্নিবীণা' ১৯২২ সালে প্রকাশিত নজরুলের প্রথম কাব্যগ্রন্থ।"),
  q('q03', ['bcs', 'bank'], 'Bangladesh Affairs', 'History', 'medium', 'en', 'In which year did UNESCO proclaim 21 February International Mother Language Day?', ['1952', '1971', '1999', '2008'], 2, 'UNESCO proclaimed it in November 1999, and it was first observed worldwide in 2000.'),
  q('q04', ['bcs'], 'Bangladesh Affairs', 'Constitution', 'medium', 'bn', 'বাংলাদেশের সংবিধান কার্যকর হয় কবে?', ['২৬ মার্চ ১৯৭১', '১৬ ডিসেম্বর ১৯৭২', '১৫ আগস্ট ১৯৭৫', '৪ নভেম্বর ১৯৭২'], 1, 'সংবিধান ৪ নভেম্বর ১৯৭২ গৃহীত হয় এবং ১৬ ডিসেম্বর ১৯৭২ কার্যকর হয়।'),
  q('q11', ['bcs'], 'Bangladesh Affairs', 'Geography', 'medium', 'bn', 'আয়তনে বাংলাদেশের বৃহত্তম জেলা কোনটি?', ['খুলনা', 'রাঙামাটি', 'বান্দরবান', 'সিলেট'], 1, 'রাঙামাটি আয়তনে দেশের বৃহত্তম জেলা।'),
  q('q12', ['bcs'], 'Bangladesh Affairs', 'Geography', 'easy', 'en', 'Which is the largest mangrove forest in the world, partly located in Bangladesh?', ['Amazon', 'Sundarbans', 'Daintree', 'Everglades'], 1, 'The Sundarbans, shared by Bangladesh and India, is the largest mangrove forest.'),
  // ---- Bank
  q('q13', ['bank'], 'Banking', 'Basics', 'easy', 'en', 'KYC in banking stands for', ['Keep Your Cash', 'Know Your Customer', 'Key Yield Credit', 'Know Your Credit'], 1, 'KYC (Know Your Customer) is the identity-verification process banks run before opening accounts.'),
  q('q14', ['bank'], 'Banking', 'Monetary policy', 'medium', 'en', 'CRR stands for', ['Cash Reserve Requirement', 'Credit Risk Ratio', 'Central Reserve Rate', 'Capital Reserve Return'], 0, 'Banks must keep a fixed share of their deposits with the central bank as the Cash Reserve Requirement.'),
  q('q15', ['bank'], 'Banking', 'Instruments', 'medium', 'en', 'Which instrument is an order to a bank to pay a sum on demand to the bearer or a named person?', ['Promissory note', 'Bill of exchange', 'Cheque', 'Debenture'], 2, 'A cheque is a bill of exchange drawn on a bank and payable on demand.'),
  q('q16', ['bank'], 'Mathematics', 'Interest', 'easy', 'en', 'Simple interest on Tk 5,000 at 8% per annum for 3 years is', ['Tk 1,000', 'Tk 1,200', 'Tk 1,500', 'Tk 1,600'], 1, 'SI = P × R × T ÷ 100 = 5,000 × 8 × 3 ÷ 100 = Tk 1,200.'),
  q('q17', ['bank'], 'Mathematics', 'Profit and loss', 'medium', 'en', 'A trader sells an article for Tk 1,200 and gains 20%. The cost price is', ['Tk 960', 'Tk 1,000', 'Tk 1,040', 'Tk 1,100'], 1, 'Selling price = 120% of cost, so cost = 1,200 ÷ 1.2 = Tk 1,000.'),
  q('q18', ['bank'], 'Accounting', 'Fundamentals', 'easy', 'en', 'The accounting equation is', ['Assets = Liabilities + Equity', 'Assets = Equity − Liabilities', 'Liabilities = Assets + Equity', 'Equity = Assets + Liabilities'], 0, 'Everything a business owns (assets) is funded by owners (equity) or creditors (liabilities).'),
  q('q19', ['bank'], 'Accounting', 'Cash book', 'easy', 'en', 'In a cash book, the debit side records', ['Payments', 'Receipts', 'Depreciation', 'Accruals'], 1, 'Cash received is a debit to the cash account, so receipts go on the debit side.'),
  q('q20', ['bank'], 'Accounting', 'Trial balance', 'medium', 'en', 'A trial balance is mainly prepared to check', ['Profit for the year', 'Arithmetical accuracy of ledger posting', 'Cash position', 'Tax liability'], 1, 'It confirms that total debits equal total credits, though some errors can still go unnoticed.'),
  q('q21', ['bank'], 'Banking', 'Basics', 'easy', 'bn', 'বাংলাদেশের কেন্দ্রীয় ব্যাংক কোনটি?', ['সোনালী ব্যাংক', 'বাংলাদেশ ব্যাংক', 'জনতা ব্যাংক', 'বাংলাদেশ উন্নয়ন ব্যাংক'], 1, 'বাংলাদেশ ব্যাংক দেশের কেন্দ্রীয় ব্যাংক।'),
  // ---- Tech
  q('q22', ['tech'], 'Data Structures', 'Algorithms', 'easy', 'en', 'Time complexity of binary search on a sorted array of n elements is', ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'], 1, 'Each step halves the search space, giving O(log n).'),
  q('q23', ['tech'], 'Data Structures', 'Stacks and queues', 'easy', 'en', 'Which data structure follows the LIFO principle?', ['Queue', 'Stack', 'Tree', 'Graph'], 1, 'A stack removes the most recently added item first (last in, first out).'),
  q('q24', ['tech'], 'Data Structures', 'Algorithms', 'medium', 'en', 'Worst-case time complexity of Quick Sort is', ['O(n log n)', 'O(n²)', 'O(n)', 'O(log n)'], 1, 'With consistently poor pivots (for example a sorted array and a first-element pivot), Quick Sort degrades to O(n²).'),
  q('q25', ['tech'], 'Databases', 'SQL', 'easy', 'en', 'Which SQL keyword removes duplicate rows from a query result?', ['UNIQUE', 'DISTINCT', 'DIFFERENT', 'REMOVE'], 1, 'SELECT DISTINCT returns only unique rows.'),
  q('q26', ['tech'], 'Web', 'HTTP', 'easy', 'en', "Which HTTP status code means 'Not Found'?", ['200', '301', '404', '500'], 2, '404 means the server cannot find the requested resource.'),
  q('q27', ['tech'], 'OOP', 'Polymorphism', 'medium', 'en', 'A subclass providing its own implementation of a method already defined in its superclass is called', ['Overloading', 'Overriding', 'Encapsulation', 'Abstraction'], 1, 'Overriding replaces the inherited implementation; overloading uses the same name with different parameters.'),
  q('q28', ['tech'], 'Networking', 'OSI model', 'medium', 'en', 'Which OSI layer is responsible for routing packets between networks?', ['Data link', 'Network', 'Transport', 'Session'], 1, 'The network layer (layer 3) handles logical addressing and routing.'),
  q('q29', ['tech'], 'Tools', 'Git', 'easy', 'en', 'Which command creates a new branch and switches to it?', ['git branch -d feature', 'git checkout -b feature', 'git merge feature', 'git init feature'], 1, "'git checkout -b' (or 'git switch -c') creates and switches in one step."),
  q('q30', ['tech'], 'Programming', 'Java', 'easy', 'en', 'Which of these is NOT a primitive data type in Java?', ['int', 'boolean', 'String', 'char'], 2, 'String is a class (reference type), not a primitive.'),
  q('q31', ['tech'], 'Operating Systems', 'Scheduling', 'hard', 'en', 'Which scheduling algorithm can cause starvation of long processes?', ['Round Robin', 'First Come First Served', 'Shortest Job First', 'None of these'], 2, 'If short jobs keep arriving, Shortest Job First may never schedule a long job.'),
  // ---- Hard questions, so every difficulty choice has something to serve
  q('qh01', G, 'Mathematics', 'Probability', 'hard', 'en', 'Two fair dice are rolled. What is the probability that the sum is 8?', ['1/6', '5/36', '1/9', '7/36'], 1, 'The pairs (2,6), (3,5), (4,4), (5,3) and (6,2) give 8, so 5 of 36.'),
  q('qh02', G, 'Mathematics', 'Interest', 'hard', 'en', 'The difference between compound and simple interest on Tk 10,000 for 2 years at 10% a year is', ['Tk 10', 'Tk 100', 'Tk 200', 'Tk 210'], 1, 'Simple interest is 2,000 and compound interest is 2,100, so the difference is Tk 100.'),
  q('qh03', G, 'Mathematics', 'Time and work', 'hard', 'bn', 'ক একটি কাজ ১২ দিনে এবং খ ১৮ দিনে করতে পারে। দুজনে ৪ দিন কাজ করার পর কাজের কত অংশ বাকি থাকে?', ['৪/৯', '৫/৯', '১/৩', '২/৯'], 0, 'প্রতিদিন দুজনে করে ১/১২ + ১/১৮ = ৫/৩৬ অংশ। ৪ দিনে ৫/৯, বাকি ৪/৯।'),
  q('qh04', ['tech'], 'Data Structures', 'Trees', 'hard', 'en', 'What is the maximum number of nodes in a binary tree of height 4, where a single root has height 0?', ['15', '16', '31', '32'], 2, 'The maximum is 2^(h+1) - 1 = 31.'),
];

// Scope is tech-only (requirements v1.1, alignment slice 7). BCS and bank questions are retired: they are no longer served or listed,
// but stay in `bank` so results saved earlier can still open them. General aptitude questions (math, English, mental ability) stay, tagged tech.
export const retiredQuestions = all.filter((x) => !x.tracks.includes('tech'));
export const questions = all.filter((x) => x.tracks.includes('tech')).map((x) => ({ ...x, tracks: ['tech'] }));

// Every known question by id (includes archived and retired ones, filled by api/live.js).
export const bank = new Map([...questions, ...retiredQuestions].map((x) => [x.id, x]));

export const topicsFor = (track, type = 'mcq') => {
  const map = new Map();
  questions.filter((x) => x.tracks.includes(track) && (x.type || 'mcq') === type).forEach((x) => {
    map.set(x.subject, (map.get(x.subject) || 0) + 1);
  });
  return [...map.entries()].map(([subject, count]) => ({ subject, count }));
};
