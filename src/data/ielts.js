// Demo IELTS content (original practice material, not real IELTS papers). Add more tests by pushing to these arrays.
// Question types: 'mcq' (options + answer index), 'tfng' (answer: 'true'|'false'|'ng'), 'fill' (accepted answers list).

export const listening = [{
  id: 'L1',
  title: { en: 'Sports centre membership', bn: 'স্পোর্টস সেন্টারের সদস্যপদ' },
  minutes: 10,
  // If public/audio/ielts-L1.mp3 exists it is played; otherwise the browser reads the script.
  audio: '/audio/ielts-L1.mp3',
  script: [
    ['A', 'Good morning, Riverside Community Centre, how can I help?'],
    ['B', "Hi, I'd like to join the swimming club."],
    ['A', 'Of course. Membership costs forty-five pounds per month for adults, or thirty pounds for students.'],
    ['B', "I'm a student, so thirty pounds. My name is Maria Costa. That's C, O, S, T, A."],
    ['A', 'Thank you. The swimming sessions run on Tuesday and Thursday evenings, from half past six until eight. There is also a Saturday morning session at nine.'],
    ['B', 'Tuesday and Saturday would suit me best. Do I need to bring anything?'],
    ['A', 'Just a swimming cap and a towel. Lockers need a one pound coin, which you get back afterwards.'],
    ['B', 'Great. And where is the centre exactly?'],
    ['A', 'On Mill Road, next to the post office. The bus is number fourteen, and the stop is outside the library.'],
    ['B', 'Perfect, thank you very much.'],
  ],
  questions: [
    { id: 'l1', type: 'mcq', text: 'What is the monthly fee for a student?', options: ['£45', '£30', '£35', '£25'], answer: 1 },
    { id: 'l2', type: 'fill', text: "The caller's surname is ______.", answers: ['costa'] },
    { id: 'l3', type: 'mcq', text: 'Which evenings do the swimming sessions run?', options: ['Monday and Friday', 'Tuesday and Thursday', 'Wednesday and Thursday', 'Tuesday and Friday'], answer: 1 },
    { id: 'l4', type: 'fill', text: 'The Saturday session starts at ______ a.m. (number)', answers: ['9', 'nine', '9am', '9:00', '9.00', '9 am'] },
    { id: 'l5', type: 'mcq', text: 'Which days will the caller attend?', options: ['Tuesday and Saturday', 'Thursday and Saturday', 'Tuesday and Thursday', 'Saturday only'], answer: 0 },
    { id: 'l6', type: 'mcq', text: 'What must members bring?', options: ['A towel and goggles', 'A swimming cap and a towel', 'A towel and a lock', 'Only a swimming cap'], answer: 1 },
    { id: 'l7', type: 'fill', text: 'A locker needs a ______ pound coin. (number)', answers: ['1', 'one', '£1', 'one pound', '1 pound'] },
    { id: 'l8', type: 'mcq', text: 'The centre is next to the…', options: ['library', 'bus station', 'post office', 'school'], answer: 2 },
    { id: 'l9', type: 'fill', text: 'Bus number ______ stops outside the library. (number)', answers: ['14', 'fourteen'] },
  ],
}];

export const reading = [{
  id: 'R1',
  title: { en: 'The return of the urban beehive', bn: 'শহরের মৌচাকের প্রত্যাবর্তন' },
  minutes: 20,
  passage: [
    'Over the past decade, beekeeping has moved from the countryside to the rooftops of major cities. In several European capitals, hotels, offices and even opera houses now host hives, and the honey they produce is sold in small batches to local shops.',
    'Supporters argue that cities can be surprisingly good places for bees. Gardens, parks and street trees offer a wide range of flowers across the year, whereas modern farmland often provides a single crop that blooms for only a few weeks. Urban temperatures are also slightly higher, which allows colonies to start foraging earlier in spring.',
    'However, some ecologists have raised concerns. Honeybees are managed animals, and a rapid rise in their numbers may leave less food for wild pollinators such as bumblebees and hoverflies. A survey of one large city found that in areas with the densest hives, wild bees visited fewer flowers than in quieter districts. The researchers did not claim that hives caused the decline, but they recommended that planners consider how many colonies each neighbourhood can support.',
    'Experts suggest that the best way to help pollinators is not to add more hives but to plant more flowers. Even a small balcony of native plants can provide food for dozens of species. Some cities have started to offer free seed packets to residents for this purpose.',
  ],
  questions: [
    { id: 'r1', type: 'tfng', text: 'Rooftop beekeeping has become more common during the last ten years.', answer: 'true' },
    { id: 'r2', type: 'tfng', text: 'Honey from city hives is mainly exported to other countries.', answer: 'false' },
    { id: 'r3', type: 'tfng', text: 'Colonies in cities can begin foraging earlier in spring.', answer: 'true' },
    { id: 'r4', type: 'tfng', text: 'The researchers proved that hives cause a fall in wild bee visits.', answer: 'false' },
    { id: 'r5', type: 'tfng', text: 'Free seed packets have reduced the number of hives in cities.', answer: 'ng' },
    { id: 'r6', type: 'mcq', text: 'Why do supporters say cities suit bees?', options: ['Farmland has no flowers', 'Flowers are available through much of the year', 'There are fewer predators', 'The air is cleaner'], answer: 1 },
    { id: 'r7', type: 'mcq', text: 'What did the survey find?', options: ['Honeybees avoided dense areas', 'Wild bees visited fewer flowers where hives were densest', 'Hoverflies increased in number', 'Planners ignored hives'], answer: 1 },
    { id: 'r8', type: 'mcq', text: "What is the experts' main suggestion?", options: ['Remove all hives', 'Add more hives', 'Plant more flowers', 'Import wild bees'], answer: 2 },
    { id: 'r9', type: 'fill', text: 'Wild pollinators include bumblebees and ______. (one word)', answers: ['hoverflies'] },
    { id: 'r10', type: 'fill', text: 'Even a small ______ of native plants can feed dozens of species. (one word)', answers: ['balcony'] },
  ],
}];

export const writing = {
  task1: [{
    id: 'W1a', minWords: 150,
    prompt: 'The table shows the average monthly spending (in pounds) of a university student in 2010 and 2020. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    table: { head: ['Category', '2010', '2020'], rows: [['Rent', 180, 240], ['Food', 120, 140], ['Transport', 40, 55], ['Entertainment', 60, 35], ['Books', 50, 20]] },
    keys: ['rent', 'food', 'transport', 'entertainment', 'books', 'increase', 'decrease', 'compared', '2010', '2020'],
  }],
  task2: [
    { id: 'W2a', minWords: 250, prompt: 'Some people think university education should be free for everyone. Others believe students should pay for it. Discuss both views and give your own opinion.', keys: ['university', 'free', 'pay', 'education', 'government', 'students', 'opinion', 'cost', 'society'] },
    { id: 'W2b', minWords: 250, prompt: 'More and more people now work from home. What are the advantages and disadvantages of this trend?', keys: ['home', 'work', 'advantage', 'disadvantage', 'office', 'time', 'employees', 'productivity', 'isolation'] },
  ],
};

export const speaking = {
  part1: ["Let's talk about your hometown. Where is it?", 'Do you like living there? Why?', 'What do you usually do in your free time?', 'Do you prefer to study in the morning or at night?'],
  part2: { cue: 'Describe a teacher who influenced you.', points: ['who the teacher was', 'what subject they taught', 'how they helped you', 'and explain why you remember them'] },
  part3: ['How has technology changed the role of teachers?', 'Do you think students learn better in groups or alone?', 'What qualities make a good teacher?'],
};

export const SECTIONS = ['listening', 'reading', 'writing', 'speaking'];

/** Raw score out of 40 to an estimated band (approximation of the public conversion table). */
export function rawToBand(correct, total) {
  const raw = Math.round((correct / Math.max(total, 1)) * 40);
  const table = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]];
  const hit = table.find(([min]) => raw >= min);
  return { raw, band: hit ? hit[1] : 2 };
}
export const roundBand = (n) => Math.round(n * 2) / 2;
