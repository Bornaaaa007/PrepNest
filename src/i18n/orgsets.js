// Strings for organization question sets, kept in their own file so the shared i18n files stay untouched. useOrgT() -> ot(key, vars)
import { useCallback } from 'react';
import { useI18n } from './index';

const D = {
  tab: { en: 'Question sets', bn: 'প্রশ্নসেট' },
  h: { en: 'Your organization’s questions', bn: 'আপনার প্রতিষ্ঠানের প্রশ্ন' },
  intro: { en: 'Upload your own interview questions (with model answers and keywords) or MCQs. Students who joined with your code can practise them instead of the PrepNest bank.', bn: 'নিজেদের ইন্টারভিউ প্রশ্ন (মডেল উত্তর ও কিওয়ার্ডসহ) বা MCQ আপলোড করুন। আপনার কোডে যুক্ত শিক্ষার্থীরা PrepNest ব্যাংকের বদলে এগুলো অনুশীলন করতে পারবে।' },
  tpl: { en: 'Download template', bn: 'টেমপ্লেট ডাউনলোড' },
  tplInt: { en: 'Interview template', bn: 'ইন্টারভিউ টেমপ্লেট' },
  tplMcq: { en: 'MCQ template', bn: 'MCQ টেমপ্লেট' },
  sampleInt: { en: 'Interview sample', bn: 'ইন্টারভিউ নমুনা' },
  sampleMcq: { en: 'MCQ sample', bn: 'MCQ নমুনা' },
  upload: { en: 'Upload a file (.csv or .xlsx)', bn: 'ফাইল আপলোড (.csv বা .xlsx)' },
  help: { en: 'Interview columns match PrepNest’s own scoring file. Keywords: | separates points, ~ separates spellings of one point. Dates and formulas are not needed.', bn: 'ইন্টারভিউ কলাম PrepNest-এর নিজস্ব স্কোরিং ফাইলের মতোই। কিওয়ার্ড: | দিয়ে পয়েন্ট আলাদা, ~ দিয়ে একই পয়েন্টের বানান আলাদা।' },
  kindInt: { en: 'Interview questions', bn: 'ইন্টারভিউ প্রশ্ন' },
  kindMcq: { en: 'MCQ', bn: 'MCQ' },
  rows: { en: '{ok} valid, {bad} with errors', bn: '{ok}টি ঠিক, {bad}টিতে ত্রুটি' },
  rowN: { en: 'Row {n}', bn: 'সারি {n}' },
  preview: { en: 'Preview', bn: 'প্রিভিউ' },
  setName: { en: 'Set name', bn: 'সেটের নাম' },
  save: { en: 'Save {n} valid questions', bn: '{n}টি ঠিক প্রশ্ন সংরক্ষণ' },
  skipNote: { en: 'Rows with errors are skipped. Fix them in the file and upload again, or save the valid ones now.', bn: 'ত্রুটিযুক্ত সারি বাদ যাবে। ফাইল ঠিক করে আবার আপলোড করুন, অথবা এখন ঠিকগুলো সংরক্ষণ করুন।' },
  cancel: { en: 'Cancel', bn: 'বাতিল' },
  saved: { en: 'Saved {n} questions.', bn: '{n}টি প্রশ্ন সংরক্ষিত হয়েছে।' },
  none: { en: 'No question sets yet.', bn: 'এখনও কোনো প্রশ্নসেট নেই।' },
  del: { en: 'Delete', bn: 'মুছুন' },
  delQ: { en: 'Delete this set? Students will no longer get these questions. Their old results keep the scores but not the question text.', bn: 'এই সেট মুছবেন? শিক্ষার্থীরা আর এই প্রশ্ন পাবে না। পুরনো ফলাফলে স্কোর থাকবে, প্রশ্নের লেখা থাকবে না।' },
  count: { en: '{n} questions', bn: '{n}টি প্রশ্ন' },
  added: { en: 'Added', bn: 'যুক্ত হয়েছে' },
  yourQ: { en: 'Your questions', bn: 'আপনার প্রশ্ন' },
  yourQp: { en: 'How students did on your questions. MCQs show the share answered correctly; interview questions show the average score.', bn: 'আপনার প্রশ্নে শিক্ষার্থীরা কেমন করেছে। MCQ-তে সঠিক উত্তরের হার, ইন্টারভিউ প্রশ্নে গড় স্কোর।' },
  noData: { en: 'Not asked yet', bn: 'এখনও জিজ্ঞাসা হয়নি' },
  question: { en: 'Question', bn: 'প্রশ্ন' },
  asked: { en: 'Times asked', bn: 'কতবার' },
  result: { en: 'Result', bn: 'ফলাফল' },
  correct: { en: '{n}% correct', bn: '{n}% সঠিক' },
  avg: { en: 'avg {n}/100', bn: 'গড় {n}/100' },
  src: { en: 'Questions from', bn: 'প্রশ্নের উৎস' },
  srcBank: { en: 'PrepNest bank', bn: 'PrepNest ব্যাংক' },
  srcOrg: { en: '{org} ({n} questions)', bn: '{org} ({n}টি প্রশ্ন)' },
  srcOrgHint: { en: 'Interview with your organization’s questions only (no CV or GitHub questions).', bn: 'শুধু আপনার প্রতিষ্ঠানের প্রশ্ন নিয়ে ইন্টারভিউ (CV বা GitHub প্রশ্ন থাকবে না)।' },
  readErr: { en: 'Could not read this file. Use the template (.csv or .xlsx).', bn: 'ফাইলটি পড়া যায়নি। টেমপ্লেট (.csv বা .xlsx) ব্যবহার করুন।' },
  tooBig: { en: 'File is larger than 2 MB.', bn: 'ফাইল ২ এমবির বেশি।' },
};

export function useOrgT() {
  const { lang } = useI18n();
  return useCallback((k, vars = {}) => Object.entries(vars).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, b), D[k]?.[lang] || D[k]?.en || k), [lang]);
}
