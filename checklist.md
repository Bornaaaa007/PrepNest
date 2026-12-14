# PrepNest — End-to-End Test Checklist

**Project:** PrepNest  
**Testing scope:** Day 2 and Day 3 integration  
**Purpose:** Verify that candidate data moves correctly through the frontend, backend, database, interview session, answer evaluation, and final report.

## 1. Current test evidence

These are checks already performed or results previously observed. They are not all equivalent to a complete automated E2E test.

| Area | Observed result |
|---|---|
| Backend test suite | 99 backend tests passed in the Day 2 overview. |
| Frontend build | Scratch `vite build` passed after the frontend changes. |
| Backend startup | FastAPI started successfully. |
| Session creation | `POST /session/start` returned 200. |
| Session persistence | Session creation logs showed `saved_to_db=True`. |
| Answer submission | `POST /session/{session_id}/answer` returned 200. |
| Interview completion | `POST /session/{session_id}/finish` returned 200. |
| Report retrieval | `GET /reports/{session_id}` returned 200. |
| Interview UI | A nine-question interview flow was exercised. |
| Report UI | Per-question scores, feedback, stronger answers, skipped questions, and delivery information were displayed. |
| Follow-up endpoint | `POST /questions/followups` returned 200 in observed testing, but Gemini timeouts were also observed. |
| Answer evaluation | Keyword-based scoring was found in the backend. It is not the required LLM rubric. |
| Transcript | Stub transcripts were observed because `STT_URL` was empty. |

**Important:** A successful HTTP response or frontend build does not independently prove that the complete feature works correctly.

---

## 2. Day 2 — Candidate profile and question preparation

### 2.1 CV parsing

- [ ] Upload a valid CV.
- [ ] Verify that the backend receives the uploaded file.
- [ ] Verify that extracted skills are returned.
- [ ] Verify skill confidence values.
- [ ] Verify years of experience.
- [ ] Verify extracted projects and their summaries.
- [ ] Verify technologies associated with projects.
- [ ] Verify education information.
- [ ] Verify the predicted candidate role.
- [ ] Upload an invalid or unsupported file and verify error handling.

### 2.2 GitHub integration

- [ ] Submit a GitHub username to `POST /profile/github`.
- [ ] Verify that the backend retrieves the correct GitHub profile.
- [ ] Verify that repository analysis is returned.
- [ ] Verify that project information is extracted.
- [ ] Verify that identified technologies and skills are returned.
- [ ] Verify that GitHub analysis is associated with the correct candidate.
- [ ] Test an invalid or nonexistent GitHub username.
- [ ] Test a profile with no public repositories.

### 2.3 CV and GitHub profile merging

- [ ] Parse a CV and retrieve GitHub analysis for the same candidate.
- [ ] Verify that both sources are represented in the merged profile.
- [ ] Verify that skills from both sources are retained.
- [ ] Verify that duplicate skills are handled correctly.
- [ ] Verify that project information is not incorrectly duplicated.
- [ ] Verify that missing CV or GitHub information does not break profile generation.

### 2.4 Skill-based question ranking

- [ ] Submit a candidate profile with identified skills.
- [ ] Verify that questions are selected from the question bank.
- [ ] Verify that selected questions are relevant to the candidate's skills.
- [ ] Verify that ranking returns the expected number of questions.
- [ ] Verify that questions contain their expected metadata.
- [ ] Verify that duplicate questions are not returned.
- [ ] Test a profile with no identified skills.
- [ ] Verify that the fallback question behavior works.

---

## 3. Day 3 — Interview preparation and follow-ups

### 3.1 Follow-up generation

- [ ] Submit the candidate's CV profile, GitHub profile, and ranked questions.
- [ ] Verify that the follow-up endpoint receives the correct candidate information.
- [ ] Verify that generated follow-ups relate to actual candidate projects.
- [ ] Verify that follow-ups are based on relevant ranked questions.
- [ ] Verify that generated questions do not invent projects or experience.
- [ ] Verify that no more than three follow-ups are returned.
- [ ] Verify that the frontend receives the generated questions.
- [ ] Verify that generated questions are included in the interview plan.
- [ ] Verify that generated questions appear during the interview.
- [ ] Test missing Gemini configuration.
- [ ] Test Gemini timeout or generation failure.
- [ ] Verify that failure does not crash interview creation.

### 3.2 Interview question plan

- [ ] Start a Developer interview.
- [ ] Verify that the question plan contains the expected questions.
- [ ] Verify that question IDs and sources are retained.
- [ ] Verify that questions appear in the intended order.
- [ ] Verify that CV/GitHub-generated questions are included when available.
- [ ] Verify that the first question is displayed correctly.
- [ ] Verify that the next question is displayed after submitting an answer.
- [ ] Verify that the interview does not repeat an already answered question.

---

## 4. Day 3 — Answer submission and judging

### 4.1 Answer submission

- [ ] Submit an answer to the first question.
- [ ] Verify that the correct session ID is used.
- [ ] Verify that the correct question ID is associated with the answer.
- [ ] Verify that the transcript is returned.
- [ ] Verify that speech metrics are returned.
- [ ] Verify that the answer is saved in `session_answers`.
- [ ] Verify that the session index advances.
- [ ] Submit answers to subsequent questions.
- [ ] Verify that answers remain associated with their original questions.
- [ ] Verify that skipped answers are handled correctly.
- [ ] Verify that submitting an answer after finishing the interview is rejected.
- [ ] Verify that duplicate submissions do not save the same question twice.

### 4.2 Transcript verification

- [ ] Verify that the returned transcript matches the submitted spoken answer.
- [ ] Verify that speech-to-text does not return a fixed demo transcript.
- [ ] Verify that transcript language is handled correctly.
- [ ] Verify that empty or silent audio is handled correctly.
- [ ] Verify that speech metrics correspond to the actual transcript.
- [ ] Verify that transcript and speech metrics are saved with the answer.

**Known limitation:** The previously tested backend configuration had `STT_URL` empty. In that configuration, the backend uses a stub transcript. A successful answer request does not prove real speech recognition works.

### 4.3 Answer judging

- [ ] Submit a correct technical answer.
- [ ] Submit an incorrect technical answer to the same question.
- [ ] Verify that the correct answer receives a higher score.
- [ ] Submit a partially correct answer.
- [ ] Verify that its score reflects missing key points.
- [ ] Verify that irrelevant answers receive low relevance scores.
- [ ] Verify that the score belongs to the correct question.
- [ ] Verify that feedback identifies missing or incorrect points.
- [ ] Verify that the stronger answer corresponds to the actual question.
- [ ] Verify that scores remain within the expected 1–5 range.
- [ ] Verify that evaluation results are saved in `session_answers`.

### 4.4 Required Day 3 LLM rubric

The required judging criteria are:

- [ ] Relevance — 1 to 5.
- [ ] Content correctness — 1 to 5.
- [ ] STAR structure — 1 to 5, where applicable.
- [ ] Depth — 1 to 5.
- [ ] Overall score based on the rubric.
- [ ] LLM receives the reference question as context.
- [ ] LLM receives the candidate's answer as context.
- [ ] Feedback is specific to the submitted answer.
- [ ] Better answer is relevant to the original question.
- [ ] Behavioral answers are evaluated for Situation, Task, Action, and Result.

**Known implementation gap:** The inspected `scoring.py` uses keyword-based scoring for supported bank questions. Its `structure` value is `None`; completeness is keyword coverage, not genuine depth evaluation. Unsupported questions can fall back to fixed stub scores. This does not satisfy the required LLM rubric.

---

## 5. Interview delivery

- [ ] Verify that interviewer audio is generated or retrieved for a question.
- [ ] Verify that the correct question is spoken.
- [ ] Verify that the next question's audio is available.
- [ ] Verify that speech delivery metrics are returned.
- [ ] Verify that filler words are counted.
- [ ] Verify that speaking speed is calculated.
- [ ] Verify that pauses are recorded.
- [ ] Verify that posture information is associated with the correct answer.
- [ ] Verify that missing posture data does not crash the interview.
- [ ] Verify that delivery feedback appears in the report.

---

## 6. Interview completion and report generation

### 6.1 Finish endpoint

- [ ] Complete all planned questions.
- [ ] Call `POST /session/{session_id}/finish`.
- [ ] Verify that the session status becomes finished.
- [ ] Verify that the report is generated.
- [ ] Verify that the report contains all submitted answers.
- [ ] Verify that skipped questions are represented correctly.
- [ ] Verify that the overall score is calculated from available results.
- [ ] Call finish a second time and verify that the same report is returned.
- [ ] Test finishing an interview early.

### 6.2 Report retrieval

- [ ] Call `GET /reports/{session_id}`.
- [ ] Verify that the correct report is returned.
- [ ] Verify that every answer belongs to the correct question.
- [ ] Verify that transcripts match saved answers.
- [ ] Verify that per-question scores match the answer endpoint.
- [ ] Verify that feedback and stronger answers match the evaluator output.
- [ ] Verify that delivery metrics are included when available.
- [ ] Verify that skipped questions are marked correctly.
- [ ] Verify that missing optional fields do not break report rendering.

### 6.3 Frontend report

- [ ] Verify that the report page loads after interview completion.
- [ ] Verify that the overall score is displayed.
- [ ] Verify that each question has its own score.
- [ ] Verify that relevance and content correctness are displayed correctly.
- [ ] Verify that structure and completeness are handled correctly when values are null.
- [ ] Verify that feedback is displayed under the correct question.
- [ ] Verify that the stronger answer is displayed under the correct question.
- [ ] Verify that skipped questions are identifiable.
- [ ] Verify that delivery feedback is displayed.
- [ ] Verify that posture information is displayed when available.
- [ ] Verify that the report does not display fabricated scores when the backend fails.

---

## 7. Persistence and recovery

### 7.1 Database persistence

- [ ] Verify that a new interview is inserted into `public.interview_sessions`.
- [ ] Verify that each submitted answer is inserted into `public.session_answers`.
- [ ] Verify that answer rows contain the correct `session_id`.
- [ ] Verify that answer rows contain the correct `question_index`.
- [ ] Verify that transcript and score JSON are saved.
- [ ] Verify that the final report is saved in `public.session_reports`.
- [ ] Verify that session status and finish time are updated.

### 7.2 Backend restart recovery

- [ ] Start an interview and submit at least one answer.
- [ ] Restart the backend.
- [ ] Request the existing session again.
- [ ] Verify that the session can be reconstructed from persisted data.
- [ ] Verify that previously saved answers are retained.
- [ ] Verify that the session resumes at the correct question.
- [ ] Finish the recovered session.
- [ ] Verify that the final report includes answers submitted before the restart.

### 7.3 Report history

- [ ] Finish an interview.
- [ ] Refresh the frontend.
- [ ] Verify that the report remains accessible.
- [ ] Verify that the candidate can retrieve previous reports.
- [ ] Verify that previous reports are not overwritten by a new interview.
- [ ] Verify that reports are associated with the correct user.
- [ ] Verify that the frontend retains the backend session/report identifier.
- [ ] Verify that report history works after signing out and signing back in.
- [ ] Verify that report history works from another device.

**Known issue to verify:** The frontend cloud report data was previously found not to store/link `backendId`, even though backend session and report records were persisted. Cross-device retrieval of backend reports therefore needs an explicit test.

---

## 8. Error handling and negative tests

- [ ] Start an interview while the backend is unavailable.
- [ ] Verify that the frontend shows a meaningful error.
- [ ] Verify that loading does not continue indefinitely.
- [ ] Verify that retry works after the backend becomes available.
- [ ] Submit an invalid session ID.
- [ ] Submit an answer after the session has finished.
- [ ] Request a nonexistent report.
- [ ] Test missing or invalid audio.
- [ ] Test an empty transcript.
- [ ] Test missing Gemini configuration.
- [ ] Test an external AI service timeout.
- [ ] Test missing candidate profile data.
- [ ] Verify that database errors are surfaced appropriately.
- [ ] Verify that failed requests do not create misleading reports or scores.

---

## 9. Final end-to-end acceptance test

Run one complete Developer interview with real data.

- [ ] Candidate uploads a CV.
- [ ] CV is parsed successfully.
- [ ] Candidate connects a GitHub profile.
- [ ] GitHub projects and skills are analyzed.
- [ ] CV and GitHub information are merged.
- [ ] Relevant questions are ranked.
- [ ] Follow-up questions are generated and included when available.
- [ ] Interview starts successfully.
- [ ] Interviewer audio plays.
- [ ] Candidate answers questions.
- [ ] Real speech-to-text produces the submitted answers.
- [ ] Every answer is associated with the correct question.
- [ ] Answer judging uses the required LLM rubric.
- [ ] Delivery metrics are calculated.
- [ ] Answers are persisted in the database.
- [ ] Interview finishes successfully.
- [ ] Final report is generated from saved results.
- [ ] Frontend displays the correct report.
- [ ] Refreshing the page does not lose the report.
- [ ] Previous reports remain accessible.
- [ ] Backend restart does not erase saved interview data.

## 10. Test commands

Run the backend test suite from the `backend` directory:

```powershell
pytest -v
```

Run the Day 3 flow tests:

```powershell
pytest tests/test_day3_flow.py -v
```

Run the answer judging E2E test:

```powershell
pytest tests/test_answer_judging_e2e.py -v
```

Run the frontend production build from the frontend/repository root:

```powershell
npm run build
```

## Completion criteria

The final acceptance test passes only when:

1. The interview uses real candidate data.
2. The submitted answers are actually transcribed.
3. Answers are evaluated against the correct questions.
4. The required LLM rubric is used.
5. Session answers and reports persist in the database.
6. The final report displays the saved backend results.
7. Existing reports remain accessible after refresh and backend restart.

A passing unit test, HTTP 200 response, or successful frontend build alone is not sufficient to mark the complete end-to-end flow as passed.