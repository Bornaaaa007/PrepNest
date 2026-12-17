import { supabase } from '../lib/supabase';

export async function loadCodeProblems() {
  if (!supabase) throw new Error('Supabase is not set up. Add the keys to .env.local and restart npm run dev.');
  const { data, error } = await supabase.from('code_problems').select('*').order('title');
  if (error) throw new Error(error.message);
  if (!data.length) throw new Error('The code_problems table is empty. Import the CSV in Supabase.');
  return data.map((p) => ({ ...p, title: { en: p.title, bn: p.title } }));
}

// ---------- Solved problems (one row per user, problem and language) ----------
async function signedIn() {
  const { data } = supabase ? await supabase.auth.getSession() : { data: {} };
  return data.session?.user ?? null;
}

export async function loadSolved() {
  if (!(await signedIn())) throw new Error('Solved problems are saved only for accounts signed in through Supabase.');
  const { data, error } = await supabase.from('code_solved').select('problem_id, language, code, solved_at').order('solved_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function saveSolved(problemId, language, code) {
  const user = await signedIn();
  if (!user) throw new Error('Not saved: you are not signed in through Supabase.');
  const row = { user_id: user.id, problem_id: problemId, language, code, solved_at: new Date().toISOString() };
  const { error } = await supabase.from('code_solved').upsert(row, { onConflict: 'user_id,problem_id,language' });
  if (error) throw new Error(`Not saved: ${error.message}`);
  return row;
}