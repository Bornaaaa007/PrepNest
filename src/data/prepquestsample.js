// Sample problems for building the PrepQuest page before the backend list is live.
// Same shape as GET /prepquest/problems. Titles and links only, no problem text.
export const SAMPLE_PROBLEMS = [
  { id: 'lc-two-sum', title: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/', platform: 'LeetCode',
    difficulty: 'easy', topics: ['arrays', 'hashing'], suggested_roles: ['Developer', 'AI/ML'], companies: [], source: 'sample' },
  { id: 'cf-4A', title: 'Watermelon', url: 'https://codeforces.com/problemset/problem/4/A', platform: 'Codeforces',
    difficulty: 'easy', topics: ['math'], suggested_roles: ['Developer'], companies: [], source: 'sample' },
  { id: 'lc-longest-substring-without-repeating-characters', title: 'Longest Substring Without Repeating Characters',
    url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', platform: 'LeetCode',
    difficulty: 'medium', topics: ['strings', 'sliding-window'], suggested_roles: ['Developer'], companies: [], source: 'sample' },
  { id: 'lc-number-of-islands', title: 'Number of Islands', url: 'https://leetcode.com/problems/number-of-islands/',
    platform: 'LeetCode', difficulty: 'medium', topics: ['graphs'], suggested_roles: ['Developer', 'AI/ML'], companies: [], source: 'sample' },
  { id: 'lc-merge-k-sorted-lists', title: 'Merge k Sorted Lists', url: 'https://leetcode.com/problems/merge-k-sorted-lists/',
    platform: 'LeetCode', difficulty: 'hard', topics: ['linked-list', 'sorting'], suggested_roles: ['Developer'], companies: [], source: 'sample' },
  { id: 'lc-trapping-rain-water', title: 'Trapping Rain Water', url: 'https://leetcode.com/problems/trapping-rain-water/',
    platform: 'LeetCode', difficulty: 'hard', topics: ['arrays', 'two-pointers'], suggested_roles: ['Developer'], companies: [], source: 'sample' },
];