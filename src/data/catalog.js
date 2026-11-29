// Static catalog used by onboarding. In production this is managed by admins (see README → API contract).
export const majors = [
  { id: 'cse', en: 'CSE / Computer Science', bn: 'সিএসই / কম্পিউটার সায়েন্স' },
  { id: 'eee', en: 'EEE', bn: 'ইইই' },
  { id: 'bba', en: 'BBA', bn: 'বিবিএ' },
  { id: 'accounting', en: 'Accounting', bn: 'হিসাববিজ্ঞান' },
  { id: 'finance', en: 'Finance', bn: 'ফিন্যান্স' },
  { id: 'marketing', en: 'Marketing', bn: 'মার্কেটিং' },
  { id: 'economics', en: 'Economics', bn: 'অর্থনীতি' },
  { id: 'english', en: 'English', bn: 'ইংরেজি' },
  { id: 'law', en: 'Law', bn: 'আইন' },
  { id: 'pharmacy', en: 'Pharmacy', bn: 'ফার্মেসি' },
  { id: 'civil', en: 'Civil Engineering', bn: 'সিভিল ইঞ্জিনিয়ারিং' },
  { id: 'management', en: 'Management', bn: 'ব্যবস্থাপনা' },
  { id: 'other', en: 'Other', bn: 'অন্যান্য' },
];

// track = which question pool the designation draws from (bcs | bank | tech)
export const employers = [
  {
    id: 'bcs', en: 'BCS', bn: 'বিসিএস', track: 'bcs',
    designations: [
      { id: 'bcs-admin', en: 'Administration cadre', bn: 'প্রশাসন ক্যাডার', track: 'bcs' },
      { id: 'bcs-police', en: 'Police cadre', bn: 'পুলিশ ক্যাডার', track: 'bcs' },
      { id: 'bcs-edu', en: 'Education cadre', bn: 'শিক্ষা ক্যাডার', track: 'bcs' },
      { id: 'bcs-tech', en: 'Technical cadre (ICT)', bn: 'টেকনিক্যাল ক্যাডার (আইসিটি)', track: 'tech' },
    ],
  },
  {
    id: 'bb', en: 'Bangladesh Bank', bn: 'বাংলাদেশ ব্যাংক', track: 'bank',
    designations: [
      { id: 'bb-ad', en: 'Assistant Director (General)', bn: 'সহকারী পরিচালক (সাধারণ)', track: 'bank' },
      { id: 'bb-ap', en: 'Assistant Programmer', bn: 'সহকারী প্রোগ্রামার', track: 'tech' },
      { id: 'bb-officer', en: 'Officer (General)', bn: 'অফিসার (সাধারণ)', track: 'bank' },
    ],
  },
  {
    id: 'sob', en: 'Sonali / Janata / Agrani / Rupali', bn: 'সোনালী / জনতা / অগ্রণী / রূপালী', track: 'bank',
    designations: [
      { id: 'sob-so', en: 'Senior Officer', bn: 'সিনিয়র অফিসার', track: 'bank' },
      { id: 'sob-officer', en: 'Officer', bn: 'অফিসার', track: 'bank' },
      { id: 'sob-ap', en: 'Assistant Programmer', bn: 'সহকারী প্রোগ্রামার', track: 'tech' },
    ],
  },
  {
    id: 'petro', en: 'Petro Bangla', bn: 'পেট্রোবাংলা', track: 'bank',
    designations: [
      { id: 'petro-am', en: 'Assistant Manager', bn: 'সহকারী ম্যানেজার', track: 'bank' },
      { id: 'petro-acc', en: 'Accountant', bn: 'হিসাবরক্ষক', track: 'bank' },
    ],
  },
  {
    id: 'bpdb', en: 'BPDB and other government bodies', bn: 'বিপিডিবি ও অন্যান্য সরকারি প্রতিষ্ঠান', track: 'bcs',
    designations: [
      { id: 'gov-officer', en: 'Officer', bn: 'অফিসার', track: 'bcs' },
      { id: 'gov-acc', en: 'Accountant', bn: 'হিসাবরক্ষক', track: 'bank' },
    ],
  },
  {
    id: 'tech', en: 'Tech companies', bn: 'টেক কোম্পানি', track: 'tech',
    designations: [
      { id: 'tech-swe', en: 'Software Engineer', bn: 'সফটওয়্যার ইঞ্জিনিয়ার', track: 'tech' },
      { id: 'tech-ba', en: 'Business Analyst', bn: 'বিজনেস অ্যানালিস্ট', track: 'tech' },
      { id: 'tech-qa', en: 'QA Engineer', bn: 'কিউএ ইঞ্জিনিয়ার', track: 'tech' },
    ],
  },
];

export const findEmployer = (id) => employers.find((e) => e.id === id);
export const findDesignation = (empId, desId) =>
  findEmployer(empId)?.designations.find((d) => d.id === desId);
export const findMajor = (id) => majors.find((m) => m.id === id);
