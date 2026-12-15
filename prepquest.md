# PrepQuest contract

Lamiya, Tasnia and Borna all build against this. Anything that changes it goes through a pull request and a message in the group chat first, the same rule as `backend/app/schemas.py`.

PrepQuest is a practice section with links to LeetCode and Codeforces problems in Easy, Medium and Hard. Users tick the ones they have solved. It has its own router, table and page, and never touches the interview flow.

## What a problem looks like

| Field | Type | Example | Rule |
|---|---|---|---|
| id | string | `lc-two-sum`, `cf-4A` | Stable and unique. `lc-` plus the LeetCode slug, or `cf-` plus contest and index. Ticks are saved against this id, so it never changes. |
| title | string | Two Sum | The problem's public title only |
| url | string | https://leetcode.com/problems/two-sum/ | Plain URL to the original problem page. Host must be leetcode.com or codeforces.com |
| platform | string | LeetCode | LeetCode or Codeforces |
| difficulty | string | easy | easy, medium or hard |
| topics | list of strings | ["arrays", "hashing"] | From the fixed topic list below |
| suggested_roles | list of strings | ["Developer", "AI/ML"] | Same values as the Role enum: Developer, IT, Data Analyst, AI/ML, Product Manager |
| companies | list of strings | ["Google"] | Only when a public source names the company. Can be empty |
| source | string | NeetCode 150 | Where the "frequently asked" claim comes from |

**Topic list:** arrays, strings, hashing, two-pointers, sliding-window, stack, linked-list, trees, graphs, binary-search, sorting, greedy, dynamic-programming, math, sql.

**CSV format** (`backend/app/data/prepquest_problems.csv`): columns are `id,title,url,platform,difficulty,topics,suggested_roles,companies,source`. List fields (topics, suggested_roles, companies) use `|` as the separator, for example `arrays|hashing`. The API turns them into JSON lists.

## Links only

The app shows the title as a normal link that opens the original page in a new tab. Nothing is embedded or fetched, and no problem text, examples or solutions are stored. The problems belong to LeetCode and Codeforces. The user solves the problem on that site and comes back to tick it.

## Sections and roles

The page is split into Easy, Medium and Hard (about 30 problems each). Role is a filter on top, using `suggested_roles`, not a separate section. Most problems suit Developer and AI/ML. SQL problems also suit Data Analyst.

## Endpoints

The backend only allows GET and POST (CORS in `backend/app/main.py`), so ticking uses POST, not PUT.

| Endpoint | Auth | Input | Returns | Owner |
|---|---|---|---|---|
| GET /prepquest/problems | None | Query, all optional: `difficulty`, `topic`, `role` | `{ count, topics, problems: [problem, ...] }` | Borna |
| GET /prepquest/progress | `Authorization: Bearer <Supabase access token>` | Nothing else | `{ solved: [{ problem_id, solved_at }], counts: { easy: { solved, total }, medium: {...}, hard: {...} } }` | Borna, on Lamiya's table and helpers |
| POST /prepquest/progress | Same | JSON `{ problem_id, solved }` (true ticks, false unticks) | Same shape as GET /prepquest/progress | Borna, on Lamiya's table and helpers |
| GET /prepquest/recommend | None | Query `report_id` | `{ problems: [problem + reason], ... }`, up to 5 | Borna |

Errors use the API's one error format: 401 when the token is missing or expired, 404 for an unknown `problem_id`, 503 when Supabase is not configured. The frontend treats any of these as "keep ticks on this device".

### Example responses

`GET /prepquest/problems?difficulty=easy&role=Developer`

```json
{
  "count": 30,
  "topics": ["arrays", "hashing", "strings", "stack", "..."],
  "problems": [
    {
      "id": "lc-two-sum",
      "title": "Two Sum",
      "url": "https://leetcode.com/problems/two-sum/",
      "platform": "LeetCode",
      "difficulty": "easy",
      "topics": ["arrays", "hashing"],
      "suggested_roles": ["Developer", "AI/ML"],
      "companies": [],
      "source": "NeetCode 150"
    }
  ]
}
```

`POST /prepquest/progress` with `{"problem_id": "lc-two-sum", "solved": true}`, then `GET /prepquest/progress`:

```json
{
  "solved": [{"problem_id": "lc-two-sum", "solved_at": "2026-12-14T09:12:00Z"}],
  "counts": {
    "easy":   {"solved": 1, "total": 30},
    "medium": {"solved": 0, "total": 30},
    "hard":   {"solved": 0, "total": 30}
  }
}
```

`GET /prepquest/recommend?report_id=...` (the "Practice next" card)

Answers scoring under 3 of 5 are weak areas. Each one's question skill maps to PrepQuest topics (for example "Linked lists" to `linked-list`, "Joins" to `sql`), weakest answer first, and the picks go round the weak topics so each gets a problem. Junior reports start with Easy, mid with Medium, senior with Medium then Hard. When no weak answer maps to a topic, `based_on` is `"role"` and the picks are the role's basics (SQL for Data Analyst, arrays and hashing for Developer and AI/ML).

```json
{
  "report_id": "rep_123",
  "role": "Developer",
  "based_on": "weak_answers",
  "weak_topics": ["linked-list", "sql"],
  "problems": [
    {"id": "lc-reverse-linked-list", "title": "Reverse Linked List", "...": "...", "reason": "You scored 1.5 of 5 on a Linked lists question."}
  ]
}
```

## The progress table

Same pattern as the other tables: `user_id` points at `public.profiles (id)`, which is the Supabase auth user id, and row level security uses `auth.uid()`. One row means "solved"; unticking deletes the row.

```sql
-- supabase/migrations/20261214000000_prepquest_progress.sql
create table if not exists public.prepquest_progress (
  user_id     uuid        not null references public.profiles (id) on delete cascade,
  problem_id  text        not null check (char_length(problem_id) between 1 and 80),
  solved_at   timestamptz not null default now(),
  primary key (user_id, problem_id)
);

alter table public.prepquest_progress enable row level security;

create policy "own prepquest: read"   on public.prepquest_progress
  for select to authenticated using (user_id = auth.uid());
create policy "own prepquest: add"    on public.prepquest_progress
  for insert to authenticated with check (user_id = auth.uid());
create policy "own prepquest: delete" on public.prepquest_progress
  for delete to authenticated using (user_id = auth.uid());
```

## Who to ask

| Question about | Ask |
|---|---|
| The problem list, ids, the endpoints, the "Practice next" card | Borna (Member 3) |
| The progress table, the login token, 401 and 503 errors, merging | Lamiya (Member 1) |
