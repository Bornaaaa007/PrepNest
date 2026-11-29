// Short basics tests for the cross-field readiness check (FR-4.2). Mock content, replace with admin-managed sets.
// Each domain has 6 questions. `topic` is used to suggest what to study first.
const b = (id, topic, text, options, answer, explanation) => ({ id, topic, text, options, answer, explanation });

export const basicsDomains = {
  accounting: { en: 'Accounting basics', bn: 'হিসাববিজ্ঞানের মূল বিষয়' },
  tech: { en: 'IT and programming basics', bn: 'আইটি ও প্রোগ্রামিং এর মূল বিষয়' },
  banking: { en: 'Banking and finance basics', bn: 'ব্যাংকিং ও ফিন্যান্সের মূল বিষয়' },
};

export const basics = {
  accounting: [
    b('ac1', 'Journal entry', 'When a business buys office equipment for cash, which accounts are affected?', ['Debit Cash, credit Equipment', 'Debit Equipment, credit Cash', 'Debit Equipment, credit Capital', 'Debit Expense, credit Equipment'], 1, 'Equipment (an asset) increases, so it is debited. Cash (an asset) decreases, so it is credited.'),
    b('ac2', 'Accounting equation', 'The basic accounting equation is', ['Assets = Liabilities + Equity', 'Assets = Liabilities - Equity', 'Equity = Assets + Liabilities', 'Liabilities = Assets + Equity'], 0, 'Everything a business owns (assets) is financed by what it owes (liabilities) plus what the owners put in (equity).'),
    b('ac3', 'Trial balance', 'A trial balance is prepared to check that', ['Profit is correct', 'Total debits equal total credits', 'All assets are recorded', 'Tax has been paid'], 1, 'Double-entry bookkeeping means total debits must equal total credits. A trial balance tests this.'),
    b('ac4', 'Ledger', 'The ledger is best described as', ['A book of original entry', 'A collection of all accounts', 'A statement of profit', 'A list of customers only'], 1, 'The ledger groups all transactions account by account. The journal is the book of original entry.'),
    b('ac5', 'Depreciation', 'Depreciation is', ['A cash payment to suppliers', 'Spreading the cost of an asset over its useful life', 'An increase in asset value', 'A type of liability'], 1, 'Depreciation allocates an asset\'s cost over the years it is used.'),
    b('ac6', 'Debit and credit', 'Which of these normally has a credit balance?', ['Cash', 'Rent expense', 'Sales revenue', 'Furniture'], 2, 'Revenue, liabilities and equity normally have credit balances. Assets and expenses have debit balances.'),
  ],
  tech: [
    b('te1', 'Data structures', 'Which data structure works on the "last in, first out" principle?', ['Queue', 'Stack', 'Array', 'Graph'], 1, 'A stack removes the most recently added item first.'),
    b('te2', 'Algorithms', 'The time complexity of binary search on a sorted array of n items is', ['O(n)', 'O(n log n)', 'O(log n)', 'O(1)'], 2, 'Binary search halves the search range each step, so it takes about log n steps.'),
    b('te3', 'Databases', 'Which SQL command is used to retrieve data from a table?', ['INSERT', 'UPDATE', 'SELECT', 'DELETE'], 2, 'SELECT reads rows. The other commands change data.'),
    b('te4', 'OOP', 'Wrapping data and methods together in a class and hiding internal details is called', ['Inheritance', 'Polymorphism', 'Encapsulation', 'Recursion'], 2, 'Encapsulation bundles data with the code that uses it and limits direct access.'),
    b('te5', 'Networking', 'Which protocol is used to load secure web pages?', ['FTP', 'HTTPS', 'SMTP', 'DHCP'], 1, 'HTTPS is HTTP over TLS encryption.'),
    b('te6', 'Operating systems', 'What does an operating system scheduler do?', ['Stores files on disk', 'Decides which process uses the CPU next', 'Compiles programs', 'Connects to the internet'], 1, 'The scheduler picks which ready process runs on the CPU and for how long.'),
  ],
  banking: [
    b('bk1', 'Banking basics', 'KYC in banking stands for', ['Keep Your Cash', 'Know Your Customer', 'Key Yearly Cost', 'Known Yield Calculation'], 1, 'KYC is the process of verifying a customer\'s identity to prevent fraud and money laundering.'),
    b('bk2', 'Central bank', 'Which institution is the central bank of Bangladesh?', ['Sonali Bank', 'Bangladesh Bank', 'Bangladesh Development Bank', 'Investment Corporation of Bangladesh'], 1, 'Bangladesh Bank issues currency and sets monetary policy.'),
    b('bk3', 'Interest', 'Simple interest on Tk 10,000 at 10% per year for 2 years is', ['Tk 1,000', 'Tk 2,000', 'Tk 2,100', 'Tk 1,200'], 1, 'Simple interest = P × r × t = 10,000 × 0.10 × 2 = Tk 2,000.'),
    b('bk4', 'Loans', 'An NPL (non-performing loan) is a loan', ['Given at zero interest', 'On which repayments are overdue for a long period', 'Given only to the government', 'Fully repaid early'], 1, 'Loans that stay unpaid beyond a set period are classified as non-performing.'),
    b('bk5', 'Instruments', 'A crossed cheque can be', ['Paid in cash over the counter', 'Paid only through a bank account', 'Used only once a year', 'Cancelled by the payee'], 1, 'Crossing a cheque means it must be credited to a bank account, not paid in cash.'),
    b('bk6', 'Monetary policy', 'If a central bank raises its policy rate, borrowing generally becomes', ['Cheaper', 'More expensive', 'Free', 'Unchanged for everyone'], 1, 'A higher policy rate pushes lending rates up, so loans cost more.'),
  ],
};

export const LEVELS = { ready: 0.8, needs: 0.5 }; // >= 80% Ready, >= 50% Needs Basics, else Not Ready
export const levelFor = (ratio) => (ratio >= LEVELS.ready ? 'ready' : ratio >= LEVELS.needs ? 'needs' : 'not');
