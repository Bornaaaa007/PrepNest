// Bangla for messages the (mock) API returns as English text. A real API should return error codes instead.
const BN = {
  'Friend completed first session': 'বন্ধু প্রথম সেশন সম্পন্ন করেছে',
  'Welcome bonus: invited by a friend': 'স্বাগত বোনাস: বন্ধুর আমন্ত্রণ',
  'Account not found.': 'অ্যাকাউন্ট পাওয়া যায়নি।',
  'Already claimed today.': 'আজকের রিওয়ার্ড ইতিমধ্যে নেওয়া হয়েছে।',
  'Already refunded.': 'ইতিমধ্যে ফেরত দেওয়া হয়েছে।',
  'An account with this email already exists.': 'এই ইমেইলে আগেই একটি অ্যাকাউন্ট আছে।',
  'An account with this phone or email already exists. Log in instead.': 'এই ফোন বা ইমেইলে আগেই অ্যাকাউন্ট আছে। লগইন করুন।',
  'Buy a plan first.': 'আগে একটি প্ল্যান কিনুন।',
  'Choose something to add.': 'কী যোগ করবেন তা বেছে নিন।',
  'Enter a phone number or email.': 'ফোন নম্বর বা ইমেইল লিখুন।',
  'Enter your verification code.': 'ভেরিফিকেশন কোড লিখুন।',
  'Item not found.': 'আইটেম পাওয়া যায়নি।',
  'No IELTS credits left.': 'আর কোনো IELTS ক্রেডিট নেই।',
  'No account found with this phone or email.': 'এই ফোন বা ইমেইলে কোনো অ্যাকাউন্ট নেই।',
  'No free MCQ sessions left.': 'আর কোনো ফ্রি MCQ সেশন নেই।',
  'No mock interviews left.': 'আর কোনো মক ইন্টারভিউ বাকি নেই।',
  'Keep at least one active question in each track.': 'প্রতিটি ট্র্যাকে অন্তত একটি সক্রিয় প্রশ্ন রাখুন।',
  'No questions match these choices. Try another language or topic.': 'এই বাছাইয়ে কোনো প্রশ্ন নেই। অন্য ভাষা বা টপিক বেছে নিন।',
  'No streak reward waiting.': 'কোনো স্ট্রিক রিওয়ার্ড বাকি নেই।',
  'Not enough coins.': 'পর্যাপ্ত কয়েন নেই।',
  'Organization not found.': 'প্রতিষ্ঠান পাওয়া যায়নি।',
  'Parent not found.': 'মূল আইটেম পাওয়া যায়নি।',
  'Phone, email or password is incorrect.': 'ফোন, ইমেইল বা পাসওয়ার্ড ভুল।',
  'Plan not found.': 'প্ল্যান পাওয়া যায়নি।',
  'Retry sessions are free.': 'রিট্রাই সেশন ফ্রি।',
  'That code is not correct. Check the code and try again.': 'কোডটি সঠিক নয়। দেখে আবার চেষ্টা করুন।',
  'This account is suspended. Contact support.': 'অ্যাকাউন্টটি স্থগিত। সাপোর্টে যোগাযোগ করুন।',
  'User not found.': 'ব্যবহারকারী পাওয়া যায়নি।',
  'Your Mistake Notebook is empty.': 'আপনার ভুলের খাতা খালি।',
  'MCQ session completed': 'MCQ সেশন সম্পন্ন',
  'Mock interview completed': 'মক ইন্টারভিউ সম্পন্ন',
  'Profile setup completed': 'প্রোফাইল সেটআপ সম্পন্ন',
  'Redeemed for 1 MCQ session': '১টি MCQ সেশনের জন্য রিডিম',
  'Redeemed for 1 mock interview': '১টি মক ইন্টারভিউয়ের জন্য রিডিম',
};
const PATTERNS = [
  [/^Day (\d+) login$/, (m) => `${m[1]}তম দিনের লগইন`],
  [/^(\d+)-day streak reward: free (MCQ session|mock interview)$/, (m) => `${m[1]} দিনের স্ট্রিক রিওয়ার্ড: ফ্রি ${m[2] === 'MCQ session' ? 'MCQ সেশন' : 'মক ইন্টারভিউ'}`],
];
export function toBangla(text) {
  if (typeof text !== 'string') return text;
  if (BN[text]) return BN[text];
  for (const [re, make] of PATTERNS) { const m = text.match(re); if (m) return make(m); }
  return text;
}
