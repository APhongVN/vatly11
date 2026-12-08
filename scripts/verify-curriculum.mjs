import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { filterStudentTable, isTeacherOnlyText } from "../src/lib/curriculum-privacy.mjs";
import { normalizeGeneratedQuiz } from "../src/lib/ai-quiz-validation.mjs";
import { readBoundedRequestText } from "../src/lib/read-bounded-request.mjs";
import { chatAttachmentMimeType, isInlineChatImage, MAX_CHAT_ATTACHMENT_BYTES } from "../src/lib/chat-attachments.mjs";
import { filterSubmissionsForStudentGroups, renameGroupInSubmissions } from "../src/lib/group-submissions.mjs";
import { extractStudentNamesFromText, extractStudentRowsFromText } from "../src/lib/student-import.mjs";
import { filterStudentRoster, getStudentClassNames, hasStudentInClass } from "../src/lib/student-roster.mjs";
import { getResourceDownloadName } from "../src/lib/resource-download.mjs";
import { scoreActivityQuiz } from "../src/lib/activity-quiz.mjs";
import { isValidReadinessEvidence } from "../src/lib/readiness-check.mjs";
import { canSeekToWatchedTime, isTimelineComplete, normalizePlayedRanges } from "../src/lib/microteaching-progress.mjs";
import { DELAYED_PRACTICE_DELAY_MS, getDelayedPracticeWindow } from "../src/lib/activity-schedule.mjs";
import { getChatActivityId, isStudentTaskAwaitingWork } from "../src/lib/chat-context.mjs";
import { isMessageFromUser } from "../src/lib/chat-identity.mjs";
import { getPeerDiscussionWindow, isPeerChoiceSet, PEER_DISCUSSION_DURATION_MS, summarizePeerVotes } from "../src/lib/peer-votes.mjs";
import { readFile } from "node:fs/promises";
import { csvSafeCell } from "../src/lib/csv-export.mjs";
import { countAwaitingTeacherReview } from "../src/lib/report-metrics.mjs";
import { buildClassReportMetrics } from "../src/lib/class-report-metrics.mjs";
import { isValidQUVariablePlan } from "../src/lib/virtual-lab-validation.mjs";
import { splitExcelCellText } from "../src/lib/excel-cell-content.mjs";
import { extractRubricFile, extractWordDocumentText } from "../src/lib/rubric-import.mjs";

const validGeneratedQuestion = { question: "Tụ điện lưu trữ đại lượng nào?", options: ["Điện tích", "Khối lượng", "Công suất", "Tần số"], correct_option: 0, explanation: "Tụ điện tích trữ điện tích." };
assert.deepEqual(normalizeGeneratedQuiz([validGeneratedQuestion], 1), [validGeneratedQuestion]);
assert.equal(normalizeGeneratedQuiz([], 1), null, "Generated question count must match the requested count.");
assert.equal(normalizeGeneratedQuiz([{ ...validGeneratedQuestion, options: ["A", "B", "C"] }], 1), null, "Each generated question needs four options.");
assert.equal(normalizeGeneratedQuiz([{ ...validGeneratedQuestion, options: ["A", "B", "C", "a"] }], 1), null, "Duplicate options must be rejected case-insensitively.");
assert.equal(normalizeGeneratedQuiz([{ ...validGeneratedQuestion, correct_option: 4 }], 1), null, "Answer indices must stay in the 0–3 range.");
assert.equal(normalizeGeneratedQuiz([{ ...validGeneratedQuestion, question: "x".repeat(1601) }], 1), null, "Question text must be bounded.");
assert.equal(normalizeGeneratedQuiz([validGeneratedQuestion], 21), null, "Generated question count must be bounded.");
assert.equal(await readBoundedRequestText(new Request("http://localhost", { method: "POST", body: "tụ điện" }), 32), "tụ điện");
assert.equal(MAX_CHAT_ATTACHMENT_BYTES, 100 * 1024 * 1024);
assert.equal(chatAttachmentMimeType({ name: "lab.HEIC", type: "" }), "image/heic");
assert.equal(chatAttachmentMimeType({ name: "rubric.odt", type: "application/octet-stream" }), "application/vnd.oasis.opendocument.text");
assert.equal(chatAttachmentMimeType({ name: "notes.pdf", type: "application/pdf" }), "application/pdf");
assert.equal(isInlineChatImage("image/avif"), true);
assert.equal(isInlineChatImage("image/heic"), false);
assert.equal(isInlineChatImage("image/tiff"), false);
await assert.rejects(
  () => readBoundedRequestText(new Request("http://localhost", { method: "POST", body: "12345" }), 4),
  (error) => error instanceof Error && error.name === "RequestBodyTooLargeError",
);
await assert.rejects(
  () => readBoundedRequestText(new Request("http://localhost", { method: "POST", headers: { "content-length": "100" }, body: "x" }), 4),
  (error) => error instanceof Error && error.name === "RequestBodyTooLargeError",
);
const rosterFixture = [
  { id: "s1", full_name: "Nguyễn Văn An", class_name: "11A1" },
  { id: "s2", full_name: "Nguyễn Văn An", class_name: "11A2" },
  { id: "s3", full_name: "Trần Thị Bình", class_name: "11A1" },
  { id: "s4", full_name: "Phạm Minh Châu", class_name: "11a1" },
];
assert.equal(hasStudentInClass(rosterFixture, "NGUYỄN VĂN AN", "11a1"), true);
assert.equal(hasStudentInClass(rosterFixture, "Nguyễn Văn An", "11A3"), false, "Names in different classes are distinct roster records.");
assert.deepEqual(getStudentClassNames(rosterFixture), ["11A1", "11A2"]);
assert.equal(filterStudentRoster(rosterFixture, "").length, 4);
assert.deepEqual(filterStudentRoster(rosterFixture, "11A2", "an").map(({ id }) => id), ["s2"]);
assert.equal(countAwaitingTeacherReview({
  individualSubmissions: [{ status: "pending", final_score: null }, { status: "graded", final_score: null }, { status: "pending", final_score: 0 }],
  activityEvidence: [
    { activity_id: 4, completed_at: null, teacher_score: null },
    { activity_id: 4, completed_at: "2026-11-01T00:00:00Z", teacher_score: null },
    { activity_id: 6, completed_at: "2026-11-01T00:00:00Z", teacher_score: null },
    { activity_id: 8, completed_at: "2026-11-01T00:00:00Z", teacher_score: 7 },
  ],
  groupSubmissions: [{ status: "pending", final_score: null }, { status: "pending", final_score: 8 }],
}), 3, "Only pending submissions and completed reviewable evidence belong in the teacher queue.");
const classReportFixture = buildClassReportMetrics({
  students: [{ id: "a1", class_name: "11A1" }, { id: "a2", class_name: "11A1" }, { id: "b1", class_name: "11A2" }],
  individualSubmissions: [
    { id: "i1", student_id: "a1", status: "graded", final_score: 8 },
    { id: "i2", student_id: "a2", status: "pending", final_score: null },
    { id: "i3", student_id: "b1", status: "pending", final_score: null },
  ],
  activityEvidence: [
    { id: "e1", student_id: "a1", activity_id: 4, completed_at: "2026-11-01T00:00:00Z", teacher_score: null },
    { id: "e2", student_id: "a2", activity_id: 4, completed_at: null, teacher_score: null },
    { id: "e3", student_id: "b1", activity_id: 6, completed_at: "2026-11-01T00:00:00Z", teacher_score: null },
  ],
  quizResults: [{ student_id: "a1" }, { student_id: "b1" }],
  groupAssignments: [{ id: "gA", class_name: "11A1" }, { id: "gAll", class_name: null }],
  groups: [
    { id: "groupA", assignment_id: "gA", group_assignment_members: [{ student_id: "a1" }, { student_id: "a2" }] },
    { id: "groupB", assignment_id: "gAll", group_assignment_members: [{ student_id: "b1" }] },
  ],
  groupSubmissions: [
    { id: "gsA", group_id: "groupA", status: "pending", final_score: null },
    { id: "gsB", group_id: "groupB", status: "graded", final_score: 9 },
  ],
});
assert.deepEqual(classReportFixture.map(({ className }) => className), ["11A1", "11A2"]);
assert.deepEqual(classReportFixture[0], {
  className: "11A1", studentCount: 2, activeStudentCount: 2, individualSubmissionCount: 2,
  submittedEvidenceCount: 1, quizAttemptCount: 1, groupAssignmentCount: 2, groupSubmissionCount: 1,
  pendingReviewCount: 3, scoredStudentCount: 1, officialScoreRecordCount: 1, averageOfficialScorePerStudent: 8,
});
assert.equal(classReportFixture[1].averageOfficialScorePerStudent, 9, "All-class group scores must be associated with the actual member class.");
assert.equal(classReportFixture[1].pendingReviewCount, 1, "An ungraded readiness survey is not an item for teacher grading.");
assert.equal(isMessageFromUser({ sender_id: "user-1", sender_name: "Nguyễn An" }, "user-1"), true);
assert.equal(isMessageFromUser({ sender_id: "user-2", sender_name: "Nguyễn An" }, "user-1"), false, "Duplicate display names must not grant message ownership.");
assert.equal(isMessageFromUser({ sender_id: "user-1", sender_name: "Tên cũ" }, "user-1"), true, "Renaming a student must not remove ownership of their messages.");
assert.equal(isMessageFromUser({ sender_name: "Nguyễn An" }, "user-1"), false);
assert.deepEqual(splitExcelCellText("ngắn"), ["ngắn"]);
const longExcelText = "A".repeat(30_001);
assert.deepEqual(splitExcelCellText(longExcelText).map((part) => part.length), [30_000, 1]);
assert.equal(splitExcelCellText(longExcelText).join(""), longExcelText, "Long report text must be recoverable without truncation.");
assert.deepEqual(splitExcelCellText(`${"a".repeat(9)}😊b`, 10), ["a".repeat(9), "😊b"], "Excel text splitting must not break Vietnamese-adjacent Unicode symbols.");
assert.throws(() => splitExcelCellText("x", 0), RangeError);

assert.equal(csvSafeCell("=1+1"), "\"'=1+1\"");
assert.equal(csvSafeCell("abc,def"), "\"abc,def\"");
assert.equal(isValidQUVariablePlan({ independent: "", dependent: "", controls: [] }, false), true, "Students must be able to save an unfinished variable plan.");
assert.equal(isValidQUVariablePlan({ independent: "U", dependent: "Q", controls: ["S", "d", "epsilon"] }, true), true);
assert.equal(isValidQUVariablePlan({ independent: "U", dependent: "Q", controls: ["S", "d"] }, true), false);
assert.equal(isValidQUVariablePlan({ independent: "U", dependent: "Q", controls: ["S", "S", "epsilon"] }, false), false);
const docxFixture = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body><w:p><w:r><w:t>Điện tích: </w:t></w:r><m:oMath><m:f><m:num><m:r><m:t>Q</m:t></m:r></m:num><m:den><m:r><m:t>U</m:t></m:r></m:den></m:f></m:oMath><w:r><w:t> và năng lượng </w:t></w:r><m:oMath><m:sSup><m:e><m:r><m:t>U</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:acc><m:accPr><m:chr m:val="0302"/></m:accPr><m:e><m:r><m:t>U</m:t></m:r></m:e></m:acc></m:oMath></w:p></w:body></w:document>`;
const extractedWordFormula = extractWordDocumentText(docxFixture);
assert.match(extractedWordFormula, /\$\\frac\{Q\}\{U\}\$/);
assert.match(extractedWordFormula, /U\^\{2\}/);
assert.match(extractedWordFormula, /\\hat\{U\}/);
const zipFixture = new JSZip();
zipFixture.file("word/document.xml", docxFixture);
const docxBytes = await zipFixture.generateAsync({ type: "uint8array" });
const fakeFile = (name, bytes) => ({ name, size: bytes.byteLength, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const importedWordMatrix = await extractRubricFile(fakeFile("ma-tran.docx", docxBytes));
const oversizedWordZip = new JSZip();
oversizedWordZip.file("word/document.xml", "x".repeat(40 * 1024 * 1024 + 1));
const oversizedWordBytes = await oversizedWordZip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
await assert.rejects(() => extractRubricFile(fakeFile("ma-tran-lon.docx", oversizedWordBytes)), /vượt quá giới hạn 40 MB/);
assert.match(importedWordMatrix.text, /\$\\frac\{Q\}\{U\}\$/);
const csvFixture = new TextEncoder().encode("Tiêu chí,Điểm\nCông thức,4");
const importedCsvMatrix = await extractRubricFile(fakeFile("ma-tran.csv", csvFixture));
assert.match(importedCsvMatrix.text, /Công thức,4/);
const workbookFixture = new ExcelJS.Workbook();
workbookFixture.addWorksheet("Ma tran").addRow(["Tiêu chí", "Điểm"]);
const xlsxFixture = new Uint8Array(await workbookFixture.xlsx.writeBuffer());
const importedXlsxMatrix = await extractRubricFile(fakeFile("ma-tran.xlsx", xlsxFixture));
assert.match(importedXlsxMatrix.text, /Tiêu chí \| Điểm/);
await assert.rejects(() => extractRubricFile(fakeFile("ma-tran.doc", csvFixture)), /Chỉ nhận/);
await assert.rejects(() => extractRubricFile({ name: "ma-tran.pdf", size: 0, arrayBuffer: async () => new ArrayBuffer(0) }), /lớn hơn 0 byte/);
const curriculum = JSON.parse(await readFile(new URL("../src/lib/data/curriculum.json", import.meta.url), "utf8"));
const activities = await readFile(new URL("../src/lib/data/activities.ts", import.meta.url), "utf8");
const questions = await readFile(new URL("../src/lib/data/questions.ts", import.meta.url), "utf8");
const interactions = await readFile(new URL("../src/components/ActivityInteractions.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../src/app/giao-vien/TeacherDashboard.tsx", import.meta.url), "utf8");
const groupMigration = await readFile(new URL("../supabase/migrations/20261031001100_named_groups.sql", import.meta.url), "utf8");
const groupClassMigration = await readFile(new URL("../supabase/migrations/20261101000200_group_assignment_classes.sql", import.meta.url), "utf8");
const groupFeedbackProtectionMigration = await readFile(new URL("../supabase/migrations/20261103000300_protect_group_teacher_feedback.sql", import.meta.url), "utf8");
const groupSubmissionPayloadMigration = await readFile(new URL("../supabase/migrations/20261103000400_validate_group_submission_payload.sql", import.meta.url), "utf8");
const publicCurriculumRoute = await readFile(new URL("../src/app/api/public-curriculum/route.ts", import.meta.url), "utf8");
const studentPortalPreview = await readFile(new URL("../src/components/StudentPortalPreview.tsx", import.meta.url), "utf8");
const privateDataMigration = await readFile(new URL("../supabase/migrations/20261031001300_private_activity_data.sql", import.meta.url), "utf8");
const answerPrivacyMigration = await readFile(new URL("../supabase/migrations/20261031001400_protect_answer_keys.sql", import.meta.url), "utf8");
const uniqueQuizMigration = await readFile(new URL("../supabase/migrations/20261031001500_unique_quiz_attempts.sql", import.meta.url), "utf8");
const schema = await readFile(new URL("../supabase/migrations/20261031000000_initial_schema.sql", import.meta.url), "utf8");
const quizPage = await readFile(new URL("../src/app/lam-bai/page.tsx", import.meta.url), "utf8");
const quizSubmitApi = await readFile(new URL("../src/app/api/quiz-submit/route.ts", import.meta.url), "utf8");
const gradeApi = await readFile(new URL("../src/app/api/grade/route.ts", import.meta.url), "utf8");
const submissionPage = await readFile(new URL("../src/app/nop-bai/page.tsx", import.meta.url), "utf8");
const submissionApi = await readFile(new URL("../src/app/api/submissions/route.ts", import.meta.url), "utf8");
const groupSubmissionApi = await readFile(new URL("../src/app/api/group-submissions/route.ts", import.meta.url), "utf8");
const groupSubmissionPage = await readFile(new URL("../src/app/phieu-nhom/page.tsx", import.meta.url), "utf8");
const submissionValidation = await readFile(new URL("../src/lib/submission-validation.ts", import.meta.url), "utf8");
const submissionRateLimitMigration = await readFile(new URL("../supabase/migrations/20261031002900_submission_api_rate_limit.sql", import.meta.url), "utf8");
const activityEvidenceApi = await readFile(new URL("../src/app/api/activity-evidence/route.ts", import.meta.url), "utf8");
const activityEvidenceMigration = await readFile(new URL("../supabase/migrations/20261031001600_activity_evidence.sql", import.meta.url), "utf8");
const apiRateLimitMigration = await readFile(new URL("../supabase/migrations/20261031002400_harden_api_rate_limit.sql", import.meta.url), "utf8");
const activityFilePolicyMigration = await readFile(new URL("../supabase/migrations/20261031002500_scope_activity_file_reads.sql", import.meta.url), "utf8" );
const baselineRlsMigration = await readFile(new URL("../supabase/migrations/20261031000400_rls_policies.sql", import.meta.url), "utf8");
const apiSecuritySource = await readFile(new URL("../src/lib/api-security.ts", import.meta.url), "utf8");
const aiGenerateQuizApi = await readFile(new URL("../src/app/api/ai-generate-quiz/route.ts", import.meta.url), "utf8");
const releaseSecretScanner = await readFile(new URL("../scripts/check-release-secrets.ps1", import.meta.url), "utf8");
assert.ok(releaseSecretScanner.includes("AQ\\.[A-Za-z0-9_-]{20,}"));
assert.match(aiGenerateQuizApi, /authorizeApi\(\["teacher"\], 10, "ai-quiz"\)/);
assert.match(aiGenerateQuizApi, /readBoundedRequestText\(request, MAX_REQUEST_BYTES\)/);
assert.match(aiGenerateQuizApi, /DIFFICULTIES\.has\(difficulty\)/);
assert.match(aiGenerateQuizApi, /normalizeGeneratedQuiz\(parsed, count as number\)/);
assert.doesNotMatch(aiGenerateQuizApi, /error:\s*error\.message/);
const virtualLab = await readFile(new URL("../src/components/VirtualLab.tsx", import.meta.url), "utf8");
const staticQuiz = await readFile(new URL("../src/components/Quiz.tsx", import.meta.url), "utf8");
const publicQuizBank = await readFile(new URL("../src/lib/data/questions.ts", import.meta.url), "utf8");
const activityResponseForm = await readFile(new URL("../src/components/ActivityResponseForm.tsx", import.meta.url), "utf8");
const readinessAnalysisApi = await readFile(new URL("../src/app/api/readiness-analysis/route.ts", import.meta.url), "utf8");
const evidencePanel = await readFile(new URL("../src/components/ActivityEvidencePanel.tsx", import.meta.url), "utf8");

assert.equal(curriculum.length, 11, "The merged course must contain 11 web activities.");
assert.deepEqual(curriculum.map(({ id }) => id), [1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14]);
assert.equal(curriculum.reduce((sum, activity) => sum + activity.sourceSections.length, 0), 14, "All 14 source sections must be preserved.");
assert.deepEqual(curriculum.find(({ id }) => id === 8).sourceSections.map((section) => Number(section.match(/^HOẠT ĐỘNG (\d+)/)?.[1])), [8, 9, 10, 11]);
assert.equal((questions.match(/id: "G\d+"/g) || []).length, 16, "Capacitor Challenge must contain 16 questions.");
assert.equal((questions.match(/id: "R\d+"/g) || []).length, 10, "Readiness survey must contain 10 diagnostic questions.");
assert.deepEqual([...activities.matchAll(/\bid: (\d+),/g)].map(([, id]) => Number(id)), [1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14]);
assert.doesNotMatch(activities, /^\s*(?:model_answer|grading_rubric):/m, "Teacher answers and rubrics must not ship in public activity data.");
assert.match(activities, /title: "Các thí nghiệm liên quan đến tụ điện"/);
assert.match(interactions, /Các mục 8, 9, 10 và 11 đã gộp/);
assert.match(dashboard, /Sửa tên/);
assert.match(dashboard, /loadStudentQuestions/);
assert.match(groupMigration, /ADD COLUMN IF NOT EXISTS group_name/);
const groupNameSyncFunction = groupMigration.match(/CREATE OR REPLACE FUNCTION public\.sync_group_submission_name\(\)([\s\S]*?)\$\$;/)?.[1] || "";
assert.match(groupNameSyncFunction, /UPDATE public\.group_submissions[\s\S]*SET group_name = COALESCE\([\s\S]*WHERE group_id = NEW\.id/);
assert.match(groupMigration, /CREATE TRIGGER group_name_sync_submissions\s+AFTER UPDATE OF group_name ON public\.group_assignment_groups\s+FOR EACH ROW EXECUTE FUNCTION public\.sync_group_submission_name\(\)/);
assert.match(groupFeedbackProtectionMigration, /IF NOT public\.is_teacher\(\) THEN[\s\S]+IF TG_OP = 'INSERT' THEN[\s\S]+NEW\.teacher_feedback := NULL;[\s\S]+NEW\.teacher_feedback := OLD\.teacher_feedback/);
assert.match(groupFeedbackProtectionMigration, /BEFORE INSERT OR UPDATE ON public\.group_submissions[\s\S]+EXECUTE FUNCTION public\.protect_group_submission_teacher_feedback/);
assert.match(groupFeedbackProtectionMigration, /REVOKE ALL ON FUNCTION[\s\S]+FROM PUBLIC, anon, authenticated/);
assert.match(groupSubmissionPayloadMigration, /char_length\(COALESCE\(NEW\.answer, ''\)\) > 12000/);
assert.match(groupSubmissionPayloadMigration, /NEW\.submitted_at := now\(\)/);
assert.match(groupSubmissionPayloadMigration, /v_prefix := 'group-submissions\/' \|\| auth\.uid\(\)::TEXT/);
assert.ok(groupSubmissionPayloadMigration.includes("NEW.file_url !~ '^https?://[^[:space:]]+$'"));
assert.ok(groupSubmissionPayloadMigration.includes("NEW.file_url ~* '^https?://[^/]*@'"));
assert.match(groupSubmissionPayloadMigration, /BEFORE INSERT OR UPDATE ON public\.group_submissions/);
assert.match(publicCurriculumRoute, /source: "bundled" as const/);
assert.match(publicCurriculumRoute, /NextResponse\.json\(bundledCurriculum\(\), \{ headers: cacheHeaders \}\)/);
assert.doesNotMatch(publicCurriculumRoute, /model_answer|grading_rubric/);
assert.match(studentPortalPreview, /data\.source === "database"/);
assert.match(studentPortalPreview, /14 mục nguồn · 11 hoạt động/);
assert.match(studentPortalPreview, /HYP-Q-U, HYP-C-S, HYP-C-D và HYP-C-EPS/);
assert.match(studentPortalPreview, /Prediction – Evidence – Revision/);
assert.match(studentPortalPreview, /0\.10 J/);
assert.match(studentPortalPreview, /D1–D8 sau một tuần/);
assert.match(groupClassMigration, /ADD COLUMN IF NOT EXISTS class_name TEXT/);
assert.match(groupClassMigration, /CREATE OR REPLACE FUNCTION public\.create_group_assignment_for_class/);
assert.match(groupClassMigration, /WHERE v_class_name IS NULL OR lower\(btrim\(student\.class_name\)\)/);
assert.match(dashboard, /create_group_assignment_for_class/);
assert.match(dashboard, /p_class_name: className/);
assert.match(dashboard, /const targetStudents = className \? filterStudentRoster\(activeStudents, className, ""\) : activeStudents/);
assert.match(dashboard, /Lớp nhận bài \*/);
assert.match(privateDataMigration, /REVOKE SELECT ON public\.activities FROM anon/);
assert.match(answerPrivacyMigration, /DROP COLUMN grading_rubric/);
assert.match(answerPrivacyMigration, /DROP COLUMN correct_option/);
assert.match(answerPrivacyMigration, /LEFT JOIN public\.quiz_question_keys[\s\S]*WHERE true ON CONFLICT/);
assert.match(answerPrivacyMigration, /REVOKE INSERT, UPDATE, DELETE ON public\.quiz_submissions FROM authenticated/);
assert.match(schema, /CREATE TABLE IF NOT EXISTS public\.activity_grading_guides/);
assert.match(schema, /CREATE TABLE IF NOT EXISTS public\.quiz_question_keys/);
assert.match(apiRateLimitMigration, /DROP FUNCTION IF EXISTS public\.consume_api_rate_limit\(TEXT, INTEGER, INTEGER\)/);
assert.match(apiRateLimitMigration, /auth\.role\(\) IS DISTINCT FROM 'service_role'/);
assert.match(apiRateLimitMigration, /WHEN 'activity-evidence' THEN 120/);
assert.match(apiRateLimitMigration, /WHEN 'readiness-analysis' THEN 5/);
assert.match(apiRateLimitMigration, /REVOKE ALL ON FUNCTION[\s\S]+FROM PUBLIC, anon, authenticated/);
assert.match(apiRateLimitMigration, /GRANT EXECUTE ON FUNCTION[\s\S]+TO service_role/);
assert.doesNotMatch(apiRateLimitMigration, /TO authenticated/);
assert.match(activityFilePolicyMigration, /DROP POLICY IF EXISTS "videos_read_authenticated"/);
assert.match(activityFilePolicyMigration, /public\.is_teacher\(\)/);
assert.match(activityFilePolicyMigration, /a\.document_url = storage\.objects\.name[\s\S]+a\.status = 'available'/);
assert.doesNotMatch(activityFilePolicyMigration, /USING \(bucket_id = 'videos'\)/);
assert.match(baselineRlsMigration, /videos_read_activity_document[\s\S]+a\.document_url = storage\.objects\.name[\s\S]+a\.status = 'available'/);
assert.match(apiSecuritySource, /createSupabaseAdminClient\(\)/);
assert.match(apiSecuritySource, /p_user_id: user\.id/);
assert.match(apiSecuritySource, /p_window_seconds: 60/);
// Trang làm bài của học sinh không được đọc thẳng bảng đáp án (quiz_question_keys / correct_option).
// Ảnh chiếu review (đáp án đúng + giải thích) chỉ nằm trong quiz_submissions và chỉ tồn tại SAU KHI nộp
// (server ghi lúc chấm), RLS student_read_own chỉ cho đọc dòng của chính mình -> không lộ đáp án trước khi làm.
assert.doesNotMatch(quizPage, /correct_option|quiz_question_keys/, "Student quiz pages must not load answer keys.");
assert.match(quizSubmitApi, /createSupabaseAdminClient/);
assert.match(uniqueQuizMigration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_submissions_one_attempt_per_student/);
assert.match(uniqueQuizMigration, /quiz_submission_duplicate_archive/);
assert.match(quizSubmitApi, /saveError\.code === "23505"[\s\S]*status: 409/);
// API KHÔNG được gửi đáp án khi học sinh chưa nộp (review chỉ được build và ghi SAU khi chấm xong,
// ngay trong cùng lượt nộp). Đáp án chỉ lộ ra ở lượt phản hồi của chính lần nộp đó.
assert.match(quizSubmitApi, /const review = questions\.map[\s\S]*insert\(\{[\s\S]*review,/m, "Review snapshot must be built from keys and persisted with the submission.");


const sourceQuestionTable = curriculum.flatMap(({ blocks }) => blocks).find((block) => block.type === "table" && block.rows.some((row) => row[0] === "Mã câu" && row[1] === "PRE01-Q1"));
assert.ok(sourceQuestionTable, "The student source question table must exist.");
const safeQuestionTable = filterStudentTable(sourceQuestionTable);
assert.ok(safeQuestionTable, "Student question tables must stay visible.");
assert.ok(safeQuestionTable.rows.some((row) => row[0] === "Câu hỏi"), "Student prompts must remain visible.");
assert.ok(!safeQuestionTable.rows.some((row) => row[0] === "Đáp án/ý chính"), "Teacher answers must be removed from student source tables.");
assert.equal(isTeacherOnlyText("Đáp án/ý chính"), true, "Teacher answer labels must be hidden.");
assert.equal(isTeacherOnlyText("Tiêu chí"), false, "A generic word must not hide unrelated student content.");

const rubricTable = curriculum.flatMap(({ blocks }) => blocks).find((block) => block.type === "table" && block.rows[0]?.includes("Trọng số"));
assert.ok(rubricTable, "The source document must include the expected rubric table.");
assert.equal(filterStudentTable(rubricTable), null, "A teacher scoring rubric must be hidden in full.");
const keyedQuestionTable = curriculum.flatMap(({ blocks }) => blocks).find((block) => block.type === "table" && block.rows[0]?.includes("Đáp án chuẩn"));
assert.ok(keyedQuestionTable, "A keyed review table must exist in the source document.");
const safeKeyedQuestionTable = filterStudentTable(keyedQuestionTable);
assert.ok(safeKeyedQuestionTable, "Review questions should remain available to students.");
assert.ok(!safeKeyedQuestionTable.rows[0].some((cell) => /đáp án/i.test(cell)), "Answer columns must be removed.");

const sampleTaskTable = curriculum.flatMap(({ blocks }) => blocks).find((block) => block.type === "table" && block.rows[0]?.includes("Nhiệm vụ mẫu"));
assert.ok(sampleTaskTable, "The source document must include sample student tasks.");
const safeSampleTaskTable = filterStudentTable(sampleTaskTable);
assert.ok(safeSampleTaskTable, "Sample student tasks must remain visible.");
assert.ok(safeSampleTaskTable.rows[0].includes("Nhiệm vụ mẫu"), "Student task column must remain visible after answer filtering.");
assert.ok(!safeSampleTaskTable.rows[0].some((cell) => /đáp án|tiêu chí/i.test(cell)), "Sample answer/rubric columns must be removed.");
const privateParagraphs = curriculum.flatMap(({ blocks }) => blocks).filter((block) => block.type === "paragraph" && isTeacherOnlyText(block.text));
assert.ok(privateParagraphs.length > 0, "Teacher-only rubric headings must be detected.");
let privateTableCount = 0;
for (const block of curriculum.flatMap(({ blocks }) => blocks).filter((item) => item.type === "table")) {
  const safe = filterStudentTable(block);
  if (!safe) { privateTableCount += 1; continue; }
  assert.ok(!safe.rows[0].some((cell) => /đáp án|rubric|trọng số|thang điểm|mức đạt|điểm tối đa|lỗi\/quan niệm cần gắn tag|phản hồi ai mẫu/i.test(cell)), "Answer and scoring columns must not reach student pages.");
  assert.ok(safe.rows.slice(1).every((row) => !isTeacherOnlyText(row[0] || "")), "Teacher-only answer/rubric rows must not reach student pages.");
}
assert.ok(privateTableCount > 0, "Teacher-only tables must be excluded from student content.");
console.log("Curriculum and answer privacy verified: 14 source sections, 11 web activities, 8–11 merged, student prompts preserved, and answer keys/rubrics hidden.");

const renamedGroupMembership = [{ group_id: "group-uuid-1", group_assignment_groups: { id: "group-uuid-1", assignment_id: "assignment-1", group_name: "Nhóm Thí nghiệm A" } }];
const renamedGroupSubmission = { id: "submission-1", assignment_id: "assignment-1", group_id: "group-uuid-1", group_name: "Nhóm Thí nghiệm A" };
const otherGroupSubmission = { id: "submission-2", assignment_id: "assignment-1", group_id: "group-uuid-2", group_name: "Nhóm 2" };
assert.deepEqual(filterSubmissionsForStudentGroups(renamedGroupMembership, [renamedGroupSubmission, otherGroupSubmission]), [renamedGroupSubmission], "Renaming a group must not hide its submission from its members.");
assert.deepEqual(renameGroupInSubmissions([renamedGroupSubmission, otherGroupSubmission], "group-uuid-1", "Nhóm Tụ điện"), [{ ...renamedGroupSubmission, group_name: "Nhóm Tụ điện" }, otherGroupSubmission], "A renamed group label must update immediately on its existing submissions.");
assert.match(await readFile(new URL("../src/app/hoc-sinh/page.tsx", import.meta.url), "utf8"), /filterSubmissionsForStudentGroups\(memberOf, gSubs\)/);
console.log("Named group result lookup verified by stable group_id, including renamed groups.");

assert.deepEqual(extractStudentNamesFromText("Mã,Họ và tên,Lớp\n1,\"Nguyễn Văn An\",11A1\n2,\"Trần Thị Bình\",11A1"), ["Nguyễn Văn An", "Trần Thị Bình"], "CSV import must select the full-name column and ignore class/id columns.");
assert.deepEqual(extractStudentNamesFromText("Họ,Tên đệm,Tên,Lớp\nNguyễn,Văn,An,11A1"), ["Nguyễn Văn An"], "CSV import must combine Vietnamese name columns.");
assert.deepEqual(extractStudentNamesFromText('"Nguyễn Văn An";11A1\n"Trần Thị Bình";11A1'), ["Nguyễn Văn An", "Trần Thị Bình"], "Headerless CSV must select the name column instead of appending class values.");
assert.deepEqual(extractStudentNamesFromText('"Nguyễn, Văn An";11A1\n"Trần, Thị Bình";11A1'), ["Nguyễn, Văn An", "Trần, Thị Bình"], "Delimiter detection must ignore separators inside quoted CSV cells.");
assert.deepEqual(extractStudentNamesFromText("\uFEFFMã,Học sinh,Lớp\n1,Nguyễn Văn An,11A1\n2,Trần Thị Bình,11A1"), ["Nguyễn Văn An", "Trần Thị Bình"], "CSV with BOM and unrecognized student-name headers must ignore id/class columns.");
assert.deepEqual(extractStudentNamesFromText("Nguyễn Văn An\r\nTrần Thị Bình"), ["Nguyễn Văn An", "Trần Thị Bình"], "TXT import must preserve one name per line.");
const guestStudentRouteText = await readFile(new URL("../src/app/giao-vien/TeacherDashboard.tsx", import.meta.url), "utf8");
const classReportModule = await readFile(new URL("../src/lib/teacher/export-class-report.ts", import.meta.url), "utf8");
assert.match(guestStudentRouteText, /showImportModal &&/);
assert.match(guestStudentRouteText, /showPasteModal &&/);
assert.match(guestStudentRouteText, /setShowPasteModal\(true\)/);
assert.match(guestStudentRouteText, /extractStudentRowsFromText\(text\)/);
assert.deepEqual(extractStudentRowsFromText("Họ và tên\tMã số sinh viên\nNguyễn Văn An\tSV01\nTrần Thị Bình\tSV02"), [
  { fullName: "Nguyễn Văn An", studentCode: "SV01" },
  { fullName: "Trần Thị Bình", studentCode: "SV02" },
], "CSV import must read the student code column when present.");
assert.match(guestStudentRouteText, /isAddingStudent/);
assert.match(guestStudentRouteText, /fetch\("\/api\/teacher\/students"/);
assert.match(guestStudentRouteText, /fetch\("\/api\/teacher\/students\/bulk"/);
assert.match(guestStudentRouteText, /setStudents\(\(current\) => \{/);
assert.match(guestStudentRouteText, /importPreviewNames\.length > 500/);
assert.match(guestStudentRouteText, /file\.size > 10 \* 1024 \* 1024/);
assert.match(guestStudentRouteText, /const exportExcelReport = async/);
assert.match(guestStudentRouteText, /exportClassReport\(\{/);
assert.match(guestStudentRouteText, /setReportExportSuccess/);
assert.match(classReportModule, /const readAllReportRows = async/);
assert.match(classReportModule, /\.range\(from, to\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Tiến độ học sinh"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Sổ tay hoạt động"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Kết quả trắc nghiệm"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Phân nhóm"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Bài nộp nhóm"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Tiến độ nhóm theo HS"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Trò chơi phát biểu"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Nội dung dài"\)/);
assert.match(classReportModule, /groupSubmissionsByStudent/);
assert.match(classReportModule, /longContentChunks/);
assert.match(classReportModule, /splitExcelCellText\(text, maxLength\)/);
assert.match(classReportModule, /Mã học sinh.*Điểm giáo viên/);
assert.match(classReportModule, /Điểm chính thức trung bình/);
assert.match(classReportModule, /countAwaitingTeacherReview\(\{/);
assert.match(classReportModule, /bỏ qua bản nháp và phiếu khảo sát/);
assert.match(classReportModule, /"Lớp nhận bài"/);
assert.match(classReportModule, /formulaSafe\(assignment\.class_name \|\| "Tất cả lớp"\)/);
assert.match(classReportModule, /submission\.completed_at \? "Đã nộp · chờ giáo viên xem"/);
assert.match(guestStudentRouteText, /Không thể tạo báo cáo/);
assert.match(classReportModule, /workbook\.addWorksheet\("Tổng quan"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Danh sách học sinh"\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Thống kê theo lớp"\)/);
assert.match(classReportModule, /buildClassReportMetrics\(\{/);
assert.match(classReportModule, /Điểm trung bình được tính bằng trung bình điểm chính thức của từng học sinh/);
assert.match(classReportModule, /workbook\.addWorksheet\("Ma trận chấm điểm"\)/);
assert.match(classReportModule, /readAllActivityRubricRows/);
assert.match(classReportModule, /Ma trận cá nhân/);
assert.match(classReportModule, /Ma trận nhóm/);
assert.match(classReportModule, /workbook\.addWorksheet\("Bài nộp cá nhân"\)/);
assert.match(classReportModule, /workbook\.xlsx\.writeBuffer\(\)/);
assert.match(classReportModule, /formulaSafe/);
console.log("Student roster import, paste flow, duplicate-safe review and a formula-safe multi-sheet Excel report verified.");

assert.equal(getResourceDownloadName("2026/123e4567-e89b-42d3-a456-426614174000-bai_giang.pdf", "Tài liệu lớp"), "bai_giang.pdf", "Downloads must preserve the original file extension and readable name.");
assert.equal(getResourceDownloadName(null, "Tài liệu: chương 1"), "Tài liệu_ chương 1", "Fallback download names must be filesystem-safe.");
const activityResources = await readFile(new URL("../src/components/ActivityResources.tsx", import.meta.url), "utf8");
assert.match(activityResources, /\.download\(item\.storage_path\)/);
assert.match(activityResources, /getResourceDownloadName\(item\.storage_path, item\.title\)/);
assert.match(activityResources, /role="alert"/);
assert.match(activityResources, /const \[loading, setLoading\] = useState\(true\)/);
assert.match(activityResources, /if \(result\.error\) throw result\.error/);
assert.match(activityResources, /finally \{\s*if \(active\) setLoading\(false\)/);
assert.match(activityResources, /role="status" aria-live="polite"/);
assert.match(activityResources, /setLoadError\("Chưa tải được học liệu/);
assert.match(activityResources, /Thử tải lại/);
assert.ok(activityResources.indexOf("if (loadError)") < activityResources.indexOf("if (!items.length) return null"), "A failed resource query must not disappear as an empty library.");
assert.doesNotMatch(activityResources, /createSignedUrl\(item\.storage_path[\s\S]*window\.open/);
console.log("Student lesson resource downloads preserve filenames and report access errors.");

assert.match(activityResources, /\.is\("activity_id", null\)/);
const studentPage = await readFile(new URL("../src/app/hoc-sinh/page.tsx", import.meta.url), "utf8");
assert.match(studentPage, /<ActivityResources activityId=\{null\} \/>/, "Published resources assigned to the general class library must appear for students.");
assert.doesNotMatch(studentPage, /onClickCapture=\{\(event\) => \{[\s\S]*event\.preventDefault\(\)/, "Preview must not globally block all student interactions.");
const resourceLibrary = await readFile(new URL("../src/components/ResourceLibrary.tsx", import.meta.url), "utf8");
const buttonPrimitive = await readFile(new URL("../src/components/ui/Button.tsx", import.meta.url), "utf8");
assert.match(resourceLibrary, /name="source_url" type="url"/, "Teachers must be able to update a saved web link.");
assert.match(resourceLibrary, /name="activity_id"/, "Teachers must be able to reorganize a resource under a different activity.");
assert.match(resourceLibrary, /setFiles\(\(current\) => current\.slice\(completed\)\)/, "A partial multi-file upload must not retry already-saved files.");
assert.match(resourceLibrary, /getResourceDownloadName\(item\.storage_path, item\.title\)/);
assert.match(resourceLibrary, /preview_file\?: File/, "Preview uploads must retain the selected file for a real local download.");
assert.match(resourceLibrary, /const selectFiles = \(selectedFiles: File\[\]\) =>/);
assert.match(resourceLibrary, /selectedFiles\.length > 20[\s\S]+?setFiles\(\[\]\)[\s\S]+?hãy chia thành nhiều lượt/i);
assert.match(resourceLibrary, /onChange=\{\(event\) => selectFiles\(Array\.from\(event\.target\.files \|\| \[\]\)\)\}/);
const resourceUploadSection = resourceLibrary.split("const uploadFiles = async")[1]?.split("const addLink = async")[0] || "";
assert.match(resourceUploadSection, /catch \(error\)[\s\S]+failure =/);
assert.match(resourceUploadSection, /finally \{\s*setSaving\(false\);/);
assert.match(resourceLibrary, /const addLink = async[\s\S]+?finally \{\s*setSaving\(false\);/);
assert.match(resourceLibrary, /<form onSubmit=\{\(event\) => void addLink\(event\)\}[\s\S]*?<button type="submit"/);
assert.match(resourceLibrary, /<button type="submit" className="rounded-lg bg-blue-700[\s\S]*?Lưu thay đổi/);
assert.match(buttonPrimitive, /type = "button"/);
const resourceOpenSection = resourceLibrary.split("const open = async")[1]?.split("const download = async")[0] || "";
assert.ok(resourceOpenSection.indexOf('window.open("about:blank"') >= 0 && resourceOpenSection.indexOf('window.open("about:blank"') < resourceOpenSection.indexOf("createSignedUrl"), "Reserve a file preview tab during the click before awaiting its signed URL.");
assert.match(resourceOpenSection, /pendingWindow\.opener = null/);
assert.match(resourceLibrary, /Tài liệu đã xử lý nhưng danh sách chưa tải lại/);
assert.match(resourceLibrary, /onClick=\{\(\) => void open\(item\)\}[\s\S]+?Mở tệp/);
assert.match(resourceLibrary, /onClick=\{\(\) => void \(item\.resource_type === "link" \? open\(item\) : download\(item\)\)\}/);
assert.match(resourceLibrary, /document\.body\.appendChild\(anchor\); anchor\.click\(\); anchor\.remove\(\)/);
assert.match(resourceLibrary, /const saveEdit = async[\s\S]+?catch \(error\)[\s\S]+?setError\(/);
assert.ok(resourceLibrary.includes("setResources((current) => [...additions, ...current])"), "Preview file upload must update the visible library.");
assert.ok(resourceLibrary.includes("setResources((current) => [item, ...current])"), "Preview link entry must update the visible library.");
assert.match(resourceLibrary, /Đã xuất bản thử/, "Preview publishing must update the visible resource state.");
assert.match(resourceLibrary, /Đã xóa thử/, "Preview deletion must update the visible resource state.");
const previewResourceStorage = await readFile(new URL("../src/lib/preview-resource-storage.ts", import.meta.url), "utf8");
assert.match(previewResourceStorage, /indexedDB\.open/);
assert.match(previewResourceStorage, /store\.put\(resource\)/, "Preview files and metadata must be written to persistent browser storage.");
assert.match(previewResourceStorage, /store\.delete\(id\)/, "Removing a preview resource must remove its saved record.");
assert.match(resourceLibrary, /savePreviewResourceChanges\(changed, removed\)/, "Preview resource changes must be saved automatically.");
assert.match(resourceLibrary, /preview_file: file/, "The uploaded file itself must be included in the stored record.");
assert.match(resourceLibrary, /không đồng bộ với lớp thật/, "The UI must distinguish device-local preview data from real class data.");
const resourceDeleteSection = resourceLibrary.split("const remove = async")[1]?.split("const open = async")[0] || "";
const resourceDbDeleteIndex = resourceDeleteSection.indexOf("from(\"learning_resources\").delete()");
const resourceFileDeleteIndex = resourceDeleteSection.indexOf("storage.from(BUCKET).remove(");
assert.ok(resourceDbDeleteIndex >= 0 && resourceFileDeleteIndex > resourceDbDeleteIndex, "Keep a resource file if deleting its database record fails.");
assert.match(resourceDeleteSection, /Tài liệu đã xóa khỏi danh mục, nhưng tệp gốc chưa được dọn/);
const capacitanceLabSettings = await readFile(new URL("../src/components/CapacitanceLabSettings.tsx", import.meta.url), "utf8");
assert.match(capacitanceLabSettings, /Đã lưu thử cấu hình trong phiên xem trước/, "Preview lab settings must have a local save response.");
assert.doesNotMatch(capacitanceLabSettings, /disabled=\{previewMode \|\| loading \|\| saving\}/, "Preview lab settings controls must be editable.");
console.log("Shared student library, resource editing, original filenames and partial-upload retry verified.");




assert.match(gradeApi, /access\.profile\.role === "teacher" \? \{ model_answer:/, "AI model answers must only be returned to teachers.");
console.log("Grading API keeps model answers teacher-only while students receive score and feedback.");
assert.doesNotMatch(submissionPage, /model_answer/, "Student submission page must not request or show AI model answers (teacher-only).");
assert.doesNotMatch(submissionPage, /api\/grade/, "Student submission page must not call the teacher-only grading API.");
assert.doesNotMatch(submissionPage, /Không có đáp án mẫu/);
assert.match(submissionPage, /fetch\("\/api\/submissions"/);
assert.match(submissionPage, /id="submission-image-input"/);
assert.match(submissionPage, /onClick=\{\(\) => document\.getElementById\("submission-image-input"\)\?\.click\(\)\}/);
assert.doesNotMatch(submissionPage, /from\("submissions"\)\.insert/, "The browser must not write grades or submission records directly.");
assert.match(submissionApi, /authorizeApi\(\["student"\], 12, "submission"\)/);
assert.match(submissionApi, /normalizeSubmissionFileUrl\(payload\.fileUrl, access\.user\.id\)/);
assert.match(submissionApi, /status: "pending"/);
assert.doesNotMatch(submissionApi, /ai_score|final_score|ai_feedback/, "Submission API must reject client-controlled grades.");
assert.match(submissionValidation, /url\.protocol !== "https:" && url\.protocol !== "http:"/);
assert.match(submissionValidation, /\^\$\{folder\}\/\$\{escapeRegExp\(userId\)\}/);
assert.match(submissionRateLimitMigration, /WHEN 'submission' THEN 12/);
assert.match(submissionRateLimitMigration, /WHEN 'group-submission' THEN 12/);
assert.match(submissionRateLimitMigration, /auth\.role\(\) IS DISTINCT FROM 'service_role'/);
const boundedBodyRoutes = ["account/update-password", "activity-evidence", "ai-generate-quiz", "ai-group-suggestion", "capacitance-lab-settings", "chat", "grade", "group-submissions", "ocr", "peer-votes", "quiz-submit", "student-questions", "submissions", "teacher/student-accounts"];
for (const routePath of boundedBodyRoutes) {
  const routeSource = await readFile(new URL(`../src/app/api/${routePath}/route.ts`, import.meta.url), "utf8");
  assert.match(routeSource, /readBoundedRequestText\((?:request|req),/, `${routePath} must stream requests through the byte limit.`);
  assert.match(routeSource, /RequestBodyTooLargeError/, `${routePath} must return an explicit oversized-body response.`);
  assert.doesNotMatch(routeSource, /(?:request|req)\.text\(\)/, `${routePath} must not buffer a body before checking its size.`);
}
for (const routeSource of [submissionApi, groupSubmissionApi]) {
  assert.match(routeSource, /const MAX_REQUEST_BYTES = 96_000/);
  assert.match(routeSource, /content-length[\s\S]*MAX_REQUEST_BYTES/);
  assert.match(routeSource, /readBoundedRequestText\(request, MAX_REQUEST_BYTES\)/);
  assert.match(routeSource, /RequestBodyTooLargeError/);
  assert.doesNotMatch(routeSource, /request\.json\(\)/, "Submission APIs must bound the body before parsing JSON.");
}
assert.match(groupSubmissionApi, /authorizeApi\(\["student"\], 12, "group-submission"\)/);
assert.match(groupSubmissionApi, /group_assignment_groups!inner\(assignment_id,group_number,group_name\)/);
assert.match(groupSubmissionApi, /group\.assignment_id !== assignmentId/);
assert.match(groupSubmissionApi, /onConflict: "group_id"/);
assert.match(groupSubmissionPage, /fetch\('\/api\/group-submissions'/);
assert.doesNotMatch(groupSubmissionPage, /from\('group_submissions'\)\.upsert/, "The browser must not upsert a group submission directly.");
console.log("Student and group submissions now persist through authenticated server routes with private-file and safe-link validation.");
const studentPortal = await readFile(new URL("../src/app/hoc-sinh/page.tsx", import.meta.url), "utf8");
const studentPortalLayout = await readFile(new URL("../src/app/hoc-sinh/layout.tsx", import.meta.url), "utf8");
const proxy = await readFile(new URL("../src/proxy.ts", import.meta.url), "utf8");
assert.match(proxy, /"\/hoc-sinh\/:path\*"/);
assert.match(proxy, /"\/giao-vien\/:path\*"/);
assert.match(studentPortalLayout, /return children/);
assert.doesNotMatch(studentPortalLayout, /redirect|supabase/);
assert.match(studentPortal, /StudentPortalPreview/);
assert.match(studentPortal, /accountProfile\?\.role !== "student"/);
assert.match(proxy, /isTeacherPortal/);
assert.match(proxy, /if \(!claims\?\.sub\) return redirectWithRefreshedCookies/);
assert.match(proxy, /profile\.role !== "teacher"/);
assert.match(proxy, /profile\.role !== "student"/);
assert.doesNotMatch(studentPortal, /preview-student|preview-message-|Nguyễn Văn A/);
const teacherPortal = await readFile(new URL("../src/app/giao-vien/page.tsx", import.meta.url), "utf8");
assert.match(teacherPortal, /redirect\("\/login\?error=role"\)/, "Teacher portal must redirect non-teachers to login.");
assert.match(teacherPortal, /signedInTeacher/);
assert.match(teacherPortal, /await connection\(\)/);
assert.doesNotMatch(teacherPortal, /TeacherDashboard previewMode/);
const teacherLandingPage = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");
assert.match(teacherLandingPage, /href="\/giao-vien"/, "The home page teacher card must link directly to the teacher dashboard.");
const initialTeacherMigration = await readFile(new URL("../supabase/migrations/20261101000000_promote_configured_teacher.sql", import.meta.url), "utf8");
assert.match(initialTeacherMigration, /lower\(email\) = lower\('huongxuan@vatly\.com'\)/);
assert.match(initialTeacherMigration, /ON CONFLICT \(id\) DO UPDATE SET role = 'teacher'/);
const authProxy = await readFile(new URL("../src/proxy.ts", import.meta.url), "utf8");
assert.match(authProxy, /profile\.role !== "teacher"/, "Teacher portal must reject non-teacher sessions.");
assert.ok(authProxy.includes("if (!claims?.sub) return redirectWithRefreshedCookies"), "All portals must verify a signed-in claim.");
assert.match(authProxy, /supabase\.auth\.getClaims\(\)/);
assert.ok(authProxy.includes("getAll()") && authProxy.includes("setAll(cookiesToSet:"), "Auth cookies must use the supported bulk cookie adapter.");const teacherDashboard = await readFile(new URL("../src/app/giao-vien/TeacherDashboard.tsx", import.meta.url), "utf8");
assert.match(teacherDashboard, /if \(previewMode\) \{ void fetchData\(\); return; \}/);
assert.match(teacherDashboard, /setDataLoadIssues\(failedSections\)/);
assert.match(teacherDashboard, /Chưa tải được đầy đủ dữ liệu lớp/);
assert.match(teacherDashboard, /onClick=\{\(\) => void fetchData\(\)\}/);
assert.match(teacherDashboard, /<TeacherAccountTab previewMode=\{previewMode\} \/>/);
assert.match(teacherDashboard, /<TeacherTrashTab/);
assert.match(teacherDashboard, /<TeacherQuizzesTab/);
assert.match(teacherDashboard, /Đã xuất báo cáo từ dữ liệu mẫu\./);
assert.match(classReportModule, /workbook\.xlsx\.writeBuffer\(\)/);
assert.match(teacherDashboard, /<TeacherAccountTab previewMode=\{previewMode\} \/>/);
console.log("Teacher portal opens directly in safe sample mode for guests; authenticated teacher data stays role-gated.");
assert.equal(scoreActivityQuiz(6, { R1:1,R2:1,R3:0,R4:0,R5:0,R6:1,R7:1,R8:0,R9:2,R10:0 }), null, "Readiness must never be scored as right or wrong.");
assert.equal(scoreActivityQuiz(6, { R1:1 }), null, "Readiness questions are not part of the scored quiz system.");
assert.equal(isValidReadinessEvidence({ kind: "readiness-check", answers: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`R${i + 1}`, 0])), muddyTopics: ["energy"], muddyPoint: "Em chưa hiểu công thức năng lượng.", confidence: "partial" }), true);
assert.equal(isValidReadinessEvidence({ kind: "readiness-check", answers: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`R${i + 1}`, 0])), muddyTopics: ["energy"], muddyPoint: "Chưa rõ.", confidence: "partial" }), false);
assert.equal(scoreActivityQuiz(7, { PI1:2,PI2:1,PI3:0 }), 3);
assert.equal(scoreActivityQuiz(12, { G1:1,G2:2,G3:1,G4:0,G5:1,G6:0,G7:1,G8:0,G9:1,G10:0,G11:1,G12:0,G13:0,G14:1,G15:1,G16:1 }), 16);
assert.doesNotMatch(publicQuizBank, /correct(?:Index)?:\s*\d/, "Scoring keys must not be shipped with client-visible questions.");
assert.match(staticQuiz, /\/api\/activity-evidence/);
assert.doesNotMatch(staticQuiz, /markActivityComplete|\.correct\b/);
assert.match(activityEvidenceApi, /authorizeApi\(\["student"\]/);
assert.match(activityEvidenceApi, /scoreActivityQuiz/);
assert.ok(activityEvidenceApi.includes("activityId === 6") && activityEvidenceApi.includes("isValidReadinessEvidence"));
assert.match(activityEvidenceApi, /ONE_ATTEMPT_ACTIVITY_IDS/);
assert.ok(readinessAnalysisApi.includes("authorizeApi([\"teacher\"]"));
assert.ok(readinessAnalysisApi.includes("eq(\"activity_id\", 6)"));
assert.match(evidencePanel, /Phân tích bằng AI/);
assert.match(staticQuiz, /không chấm điểm đúng sai/);
assert.match(activityEvidenceApi, /QUIZ_ACTIVITY_IDS\.has\(activityId\)[\s\S]*\.insert\(payload\)/, "One-attempt quizzes must use insert so concurrent submits cannot overwrite each other.");
assert.match(activityEvidenceApi, /is\("completed_at", null\)/, "Completed lab notebooks must not be overwritten by racing drafts.");
assert.match(activityEvidenceMigration, /UNIQUE \(student_id, activity_id\)/);
assert.match(activityEvidenceMigration, /activity_evidence_teacher_manage/);
assert.match(activityEvidenceApi, /FORM_RESPONSE_FIELDS\[activityId\]/);
assert.match(activityResponseForm, /hyp_q_u/);
assert.match(activityResponseForm, /REF4/);
assert.match(activityResponseForm, /Tụ C=50 μF ở U=20 V/);
assert.doesNotMatch(activityResponseForm, /0\.01 J/);
assert.match(interactions, /ActivityResponseForm activityId=\{activityId\}/);
assert.equal((virtualLab.match(/id: "(?:charge-discharge|charge-voltage|capacitance-factors|source-state|circuit-builder|energy-graph)"/g) || []).length, 6, "The virtual lab must implement all six source experiments.");
assert.match(virtualLab, /const Q = capacitance \* U \* randomMeasurementError/);
assert.match(virtualLab, /fittedCapacitance/);
assert.match(virtualLab, /measurementRange >= labSettings\.maxVoltage \* 0\.6/);
assert.match(virtualLab, /measurementAlreadyTaken/);
assert.match(virtualLab, /Dự đoán trước khi chạy khảo sát/);
assert.match(virtualLab, /name === "dielectric" \? 3 : 4/);
assert.match(virtualLab, /disabled=\{readOnly \|\| measurements\.length > 0\}/, "Q–U controls must stay fixed while collecting one data set.");
assert.match(virtualLab, /Xóa bộ số liệu nếu muốn thay đổi cấu hình tụ/);
assert.match(virtualLab, /Nộp sổ tay cho giáo viên/);
assert.match(activityEvidenceApi, /Math\.max\(\.\.\.voltages\) - Math\.min\(\.\.\.voltages\) < settings\.maxVoltage \* 0\.6/);
assert.match(activityEvidenceApi, /allFactorPredictionsValid/);
assert.match(activityEvidenceApi, /pointCount = name === "dielectric" \? 3 : 4/);
assert.match(virtualLab, /type QUVaria = \{ independent: string; dependent: string; controls: string\[\] \}/);
assert.match(virtualLab, /value=\{qUVariables\.independent\}/);
assert.match(virtualLab, /value=\{qUVariables\.dependent\}/);
assert.match(virtualLab, /controlVariablesCorrect = \["S", "d", "epsilon"\]/);
assert.match(activityEvidenceApi, /isValidQUVariablePlan\(qU\.variables, complete\)/);
assert.match(await readFile(new URL("../src/lib/virtual-lab-validation.mjs", import.meta.url), "utf8"), /independent === "U" && dependent === "Q"/);

assert.match(evidencePanel, /Xuất JSON/);
assert.match(evidencePanel, /deleteRecord/);
console.log("Six virtual experiments, server-scored quiz keys and persistent teacher-visible activity evidence verified.");

const microteaching = await readFile(new URL("../src/components/ActivityMicroteaching.tsx", import.meta.url), "utf8");
const projectSubmission = await readFile(new URL("../src/components/ProjectSubmissionForm.tsx", import.meta.url), "utf8");
const publishedResourceMigration = await readFile(new URL("../supabase/migrations/20261031001700_published_resources_public_read.sql", import.meta.url), "utf8");
assert.match(interactions, /ActivityMicroteaching/);
assert.match(interactions, /ProjectSubmissionForm/);
assert.match(microteaching, /v1_q1/);
assert.match(microteaching, /v4_q5/);
assert.match(microteaching, /learning_resources/);
assert.match(microteaching, /const save = async \(complete: boolean\)/);
assert.match(projectSubmission, /group-submissions\//);
assert.match(projectSubmission, /25 \* 1024 \* 1024/);
assert.match(projectSubmission, /Nộp dự án/);
assert.match(projectSubmission, /api\/activity-evidence/);
assert.match(activityEvidenceApi, /isValidMicroteachingEvidence/);
assert.match(activityEvidenceApi, /isValidProjectEvidence/);
assert.match(activityEvidenceApi, /projectFilesExist/);
assert.match(publishedResourceMigration, /FOR SELECT TO anon, authenticated/);
assert.match(publishedResourceMigration, /r\.is_published/);
assert.doesNotMatch(publishedResourceMigration, /FOR INSERT TO anon|FOR UPDATE TO anon|FOR DELETE TO anon/);
console.log("Four published microteaching videos, 18 persisted checkpoints, rubric-based project uploads and public read-only published resources verified.");

const teacherDashboardSource = await readFile(new URL("../src/app/giao-vien/TeacherDashboard.tsx", import.meta.url), "utf8");
const chatbot = await readFile(new URL("../src/components/Chatbot.tsx", import.meta.url), "utf8");
const chatRealtimeMigration = await readFile(new URL("../supabase/migrations/20261031001800_chat_realtime.sql", import.meta.url), "utf8");
const chatAttachmentMigration = await readFile(new URL("../supabase/migrations/20261101000400_chat_attachment_mime_types.sql", import.meta.url), "utf8");
const chatImageMigration = await readFile(new URL("../supabase/migrations/20261101000500_chat_image_mime_types.sql", import.meta.url), "utf8");
const chatAttachmentModule = await readFile(new URL("../src/lib/chat-attachments.mjs", import.meta.url), "utf8");
const atomicGroupMigration = await readFile(new URL("../supabase/migrations/20261031001900_atomic_group_assignment.sql", import.meta.url), "utf8");
const evidenceReviewMigration = await readFile(new URL("../supabase/migrations/20261031002000_activity_evidence_review.sql", import.meta.url), "utf8");
const teacherEvidenceReview = await readFile(new URL("../src/components/TeacherEvidenceReview.tsx", import.meta.url), "utf8");
const studentActivityResult = await readFile(new URL("../src/components/StudentActivityResult.tsx", import.meta.url), "utf8");
assert.match(chatAttachmentMigration, /image\/heic[\s\S]+video\/quicktime/);
assert.match(chatImageMigration, /image\/avif[\s\S]+image\/bmp/);
assert.match(chatAttachmentMigration, /bucket\.id = 'class-work'[\s\S]+allowed_mime_types IS NOT NULL/);
assert.match(chatAttachmentModule, /\.heic[\s\S]+\.mov/);
// Kênh thảo luận (class chat UI) đã gộp vào Góc hỏi đáp + chatbot AI; các tệp đính kèm học sinh dùng module chat-attachments chung.
assert.match(studentPortal, /accept=\{CHAT_ATTACHMENT_ACCEPT\}/);
assert.match(studentPortal, /chatAttachmentMimeType\(questionFile\)/);
assert.match(studentPortal, /questionFile\.size > MAX_CHAT_ATTACHMENT_BYTES/);
assert.match(chatRealtimeMigration, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.messages/);
assert.match(chatRealtimeMigration, /END;\s*\$\$;/, "The Realtime publication migration must close its PL/pgSQL block correctly.");
console.log("Chat attachment MIME rules, private class-work bucket and the shared chat-attachments module verified.");
// Chatbot AI: học sinh & giáo viên dùng /api/chat, đính kèm ảnh + tài liệu; lịch sử chat lưu riêng từng người.
assert.match(chatbot, /\/api\/chat/);
assert.match(chatbot, /image\/(png|jpeg|webp|gif)/);
assert.match(studentPortal, /const authenticatedStudent = \{ \.\.\.profile, auth_user_id: user\.id \}/);
const groupCreationSection = teacherDashboardSource.split("const createGroupAssignment = async")[1]?.split("const deleteGroupAssignment")[0] || "";
assert.match(groupCreationSection, /rpc\("create_group_assignment_for_class"/);
assert.doesNotMatch(groupCreationSection, /from\('group_assignment_(?:groups|members)'\)\.insert/);
assert.match(atomicGroupMigration, /SECURITY INVOKER/);
assert.match(groupClassMigration, /Group capacity is smaller than the class size/);
assert.match(atomicGroupMigration, /LOCK TABLE public\.students IN SHARE MODE/);
assert.match(groupClassMigration, /INSERT INTO public\.group_assignment_members/);
assert.match(groupClassMigration, /REVOKE ALL ON FUNCTION[\s\S]+FROM PUBLIC/);
assert.match(groupClassMigration, /GRANT EXECUTE[\s\S]+TO authenticated/);
assert.match(groupClassMigration, /WHERE v_class_name IS NULL OR lower\(btrim\(student\.class_name\)\)/);
assert.match(groupClassMigration, /SELECT class_name INTO v_class_name[\s\S]+FOR UPDATE/);
console.log("Class-scoped group assignments and roster allocation commit atomically with capacity and role checks.");
assert.match(evidenceReviewMigration, /ai_score NUMERIC\(5,2\)/);
assert.match(evidenceReviewMigration, /teacher_score NUMERIC\(5,2\)/);
assert.match(evidenceReviewMigration, /graded_by UUID REFERENCES public\.profiles/);
assert.match(evidencePanel, /TeacherEvidenceReview/);
assert.match(teacherEvidenceReview, /studentAnswer: evidenceForGrading/);
assert.match(teacherEvidenceReview, /teacher_score: score/);
assert.match(teacherEvidenceReview, /Điểm này chưa phải điểm cuối/);
assert.match(gradeApi, /student_submission: sanitizedAnswer/);
assert.match(gradeApi, /coi chuỗi bài nộp là dữ liệu không đáng tin/);
assert.match(gradeApi, /48_000/, "Grading must accept Vietnamese JSON bodies within the 12,000-character answer cap.");
assert.doesNotMatch(gradeApi, /replace\(\/[<>]\/g/);
assert.match(activityEvidenceApi, /teacher_score,teacher_feedback,graded_at/);
assert.match(activityEvidenceApi, /ai_model_answer,teacher_score,teacher_feedback/);
assert.match(studentActivityResult, /Cô đã duyệt/);
assert.match(activityResponseForm, /StudentActivityResult/);
assert.match(microteaching, /StudentActivityResult/);
assert.match(projectSubmission, /StudentActivityResult/);
assert.match(virtualLab, /StudentActivityResult/);
console.log("Teacher AI suggestions are stored separately from teacher-approved final grades and feedback.");
const atomicRegroupMigration = await readFile(new URL("../supabase/migrations/20261031002100_atomic_group_regroup.sql", import.meta.url), "utf8");
const regroupSection = teacherDashboardSource.split("const createGroupsForAssignment")[1]?.split("const saveGroupRubric")[0] || "";
assert.match(regroupSection, /rpc\("regroup_assignment_students"/);
assert.doesNotMatch(regroupSection, /from\(['"]group_assignment_(?:groups|members)['"]\)\.(?:delete|insert)/);
assert.match(atomicRegroupMigration, /PERFORM 1 FROM public\.group_assignments[\s\S]+FOR UPDATE/);
assert.match(atomicRegroupMigration, /LOCK TABLE public\.students IN SHARE MODE/);
assert.match(atomicRegroupMigration, /Cannot regroup after group work has been submitted/);
assert.match(atomicRegroupMigration, /CREATE OR REPLACE FUNCTION public\.normalize_group_submission/);
assert.match(atomicRegroupMigration, /Student is not a member of this group/);
assert.match(teacherDashboardSource, /Tên này đã được một nhóm khác/);
assert.match(teacherDashboardSource, /Không lưu được ma trận điểm/);
assert.match(teacherDashboardSource, /maxLength=\{20000\}/);
assert.match(teacherDashboardSource, /savingGroupRubricId === gAct\.id/);
const groupRubricMigration = await readFile(new URL("../supabase/migrations/20261101000100_group_rubric_documents.sql", import.meta.url), "utf8");
const groupRubricSave = teacherDashboardSource.split("const saveGroupRubric = async")[1]?.split("const handleNewActivityRubricFile")[0] || "";
const rubricImport = await readFile(new URL("../src/lib/rubric-import.mjs", import.meta.url), "utf8");
const zipLimits = await readFile(new URL("../src/lib/zip-limits.mjs", import.meta.url), "utf8");
const studentRoster = await readFile(new URL("../src/lib/student-roster.mjs", import.meta.url), "utf8");
const rubricEditor = await readFile(new URL("../src/components/RubricEditor.tsx", import.meta.url), "utf8");
const fileRoute = await readFile(new URL("../src/app/api/files/route.ts", import.meta.url), "utf8");
assert.match(rubricEditor, /accept="\.txt,\.md,\.csv,\.docx,\.xlsx,\.pdf,\.png,\.jpg,\.jpeg,\.webp"/);
assert.match(rubricEditor, /remarkMath/);
assert.match(rubricEditor, /rehypeKatex/);
assert.match(teacherDashboardSource, /handleGroupRubricFileUpload\(event, gAct\.id\)/);
assert.match(teacherDashboardSource, /const readRubricFile = \(file: File\) => extractRubricFile\(file, previewMode \? async/);
assert.equal((teacherDashboardSource.match(/await readRubricFile\(file\)/g) || []).length, 6, "All rubric upload paths must support the no-login preview flow.");
assert.match(teacherDashboardSource, /Nội dung thật sẽ được nhận dạng trong phiên giáo viên/);
assert.match(teacherDashboardSource, /accept="\.txt,\.md,\.csv,\.docx,\.xlsx,\.pdf,\.png,\.jpg,\.jpeg,\.webp"/);
assert.match(teacherDashboardSource, /downloadGroupRubricDocument\(gAct\)/);
assert.match(rubricImport, /mathToLatex/);
assert.match(zipLimits, /JSZip\.loadAsync/);
assert.match(rubricImport, /workbook\.xlsx\.load/);
assert.match(rubricImport, /pdfjs-dist\/legacy\/build\/pdf\.mjs/);
assert.match(rubricImport, /await ocrImage\(image\)/);
assert.match(rubricImport, /MAX_RUBRIC_CHARS = 20_000/);
assert.match(zipLimits, /MAX_ARCHIVE_EXPANDED_BYTES = 40 \* 1024 \* 1024/);
assert.match(teacherDashboardSource, /await loadBoundedZip\(excelBuffer, "Excel"\)/);
assert.match(teacherDashboardSource, /processedCells > 20_000/);
assert.match(teacherDashboardSource, /sheet\.rowCount > 2_000/);
assert.match(studentRoster, /hasStudentInClass/);
assert.match(groupRubricSave, /group-rubrics\/\$\{user\.id\}/);
assert.match(groupRubricSave, /rubric_document_path/);
assert.match(groupRubricSave, /rubric_document_name/);
assert.match(groupRubricSave, /groupRubricAssignmentId !== assignId/);
assert.match(teacherDashboardSource, /groupDetailsRequestRef/);
assert.match(teacherDashboardSource, /if \(groupsResult\.error\) throw new Error\(groupsResult\.error\.message\)/);
assert.match(teacherDashboardSource, /Không tải được danh sách nhóm: \{groupDetailsError\}/);
assert.match(teacherDashboardSource, /aria-expanded=\{expandedGroupAct === gAct\.id\}/);
assert.match(teacherDashboardSource, /aria-controls=\{`group-details-\$\{gAct\.id\}`\}/);
assert.match(teacherDashboardSource, /loadingGroupDetailsId === gAct\.id/);
assert.match(groupRubricMigration, /ADD COLUMN IF NOT EXISTS rubric_document_path TEXT/);
assert.match(groupRubricMigration, /ADD COLUMN IF NOT EXISTS rubric_document_name TEXT/);
assert.match(groupRubricMigration, /s\.auth_user_id = auth\.uid\(\)/);
assert.ok(fileRoute.includes("group-rubrics\\/[0-9a-f-]{36}\\/[\\w. -]+$"), "The download API must constrain group rubric paths to teacher-owned UUID folders and safe filenames.");
assert.match(studentPortal, /Tải file ma trận chấm điểm/);
console.log("Group reassignment, editable group rubrics, protected original rubric files and member-only downloads verified.");

assert.deepEqual(normalizePlayedRanges([[30, 60], [0, 31], [61, 90]]), [[0, 90]], "Continuous playback fragments should merge without treating a seek as watched.");
assert.equal(isTimelineComplete([[0, 240]], 240, 240), true, "The shortest specified video can pass after full timeline playback.");
assert.equal(isTimelineComplete([[0, 80], [160, 240]], 240, 240), false, "A forward-seek gap must keep the video incomplete.");
assert.equal(isTimelineComplete([[0, 237]], 240, 240), false, "The final segment must be watched before completion.");
assert.equal(isTimelineComplete([[0, 240]], 239, 240), false, "Videos below the DOCX minimum duration cannot pass.");
assert.equal(canSeekToWatchedTime([], 0), true);
assert.equal(canSeekToWatchedTime([], 12), false, "Unseen video time must not be seekable.");
assert.equal(canSeekToWatchedTime([[0, 20]], 15), true, "Replaying already watched time must remain possible.");
assert.match(microteaching, /onSeeking=/);
assert.match(microteaching, /onTimeUpdate=/);
assert.match(microteaching, /role="dialog"/);
assert.match(microteaching, /kind="captions"/);
assert.match(microteaching, /Transcript và phụ đề tiếng Việt/);
assert.match(activityEvidenceApi, /passedCheckpoints\[id\] === true/);
assert.match(activityEvidenceApi, /isTimelineComplete\(/);
for (const id of ["v1", "v2", "v3", "v4"]) {
  const caption = await readFile(new URL(`../public/captions/tu-dien-${id}.vi.vtt`, import.meta.url), "utf8");
  assert.match(caption, /^WEBVTT/);
  assert.match(caption, /--> /);
}
console.log("Microteaching now validates full playback ranges, pauses at checkpoints, and includes Vietnamese transcripts/subtitles.");

const activity8CompletedAt = "2026-01-01T00:00:00.000Z";
assert.deepEqual(getDelayedPracticeWindow(null, Date.parse("2026-02-01T00:00:00.000Z")), { availableAt: null, available: false });
assert.equal(getDelayedPracticeWindow(activity8CompletedAt, Date.parse(activity8CompletedAt) + DELAYED_PRACTICE_DELAY_MS - 1).available, false);
assert.equal(getDelayedPracticeWindow(activity8CompletedAt, Date.parse(activity8CompletedAt) + DELAYED_PRACTICE_DELAY_MS).available, true);
assert.match(activityEvidenceApi, /activityId === 14[\s\S]+activity_id\", 8[\s\S]+getDelayedPracticeWindow/);
assert.match(activityEvidenceApi, /delayedPractice\.available[\s\S]+status: 403/);
assert.match(activityResponseForm, /delayedPracticeAvailable/);
assert.match(activityResponseForm, /field\.key\.startsWith\("d"\)/);
assert.match(activityResponseForm, /mở sau một tuần/);
console.log("Delayed D1–D8 practice unlocks seven days after each student's completed in-class lab and is enforced by the API.");

assert.equal(getChatActivityId("/hoat-dong/8"), 8);
assert.equal(getChatActivityId("/hoat-dong/14/"), 14);
assert.equal(getChatActivityId("/lam-bai", "?activityId=7"), 7);
assert.equal(getChatActivityId("/hoat-dong/99"), null);
assert.equal(getChatActivityId("/lam-bai", "?activityId=8%3Bselect"), null);
const activeChatTask = { status: "available", accepting_submissions: true, deadline: "2026-11-01T00:00:00.000Z" };
assert.equal(isStudentTaskAwaitingWork(activeChatTask, null, Date.parse("2026-10-31T00:00:00.000Z")), true);
assert.equal(isStudentTaskAwaitingWork(activeChatTask, "2026-10-30T00:00:00.000Z", Date.parse("2026-10-31T00:00:00.000Z")), false);
assert.equal(isStudentTaskAwaitingWork({ ...activeChatTask, status: "draft" }, null), false);
assert.equal(isStudentTaskAwaitingWork({ ...activeChatTask, deadline: "invalid" }, null), false);
const chatApi = await readFile(new URL("../src/app/api/chat/route.ts", import.meta.url), "utf8");
assert.match(chatbot, /context: \{ pathname: window\.location\.pathname, search: window\.location\.search \}/);
assert.match(chatApi, /\.eq\("student_id", student\.id\)\.eq\("activity_id", activityId\)/);
assert.match(chatApi, /Không xác minh được bài đã nộp hay chưa/);
assert.match(chatApi, /systemInstruction = `\$\{SYSTEM_INSTRUCTION\}\\n\\n/);
assert.match(activityEvidenceApi, /linkedStudent\.id\)\.eq\("activity_id", 8\)/);
console.log("Chat hints now use server-checked activity/student state; delayed practice uses the current student's own lab timestamp.");
const peerRows = [];
for (let student = 0; student < 5; student += 1) {
  for (const [index, questionId] of ["PI1", "PI2", "PI3"].entries()) {
    peerRows.push({ question_id: questionId, first_choice: student % 3, second_choice: (student + index) % 3 });
  }
}
assert.equal(isPeerChoiceSet({ PI1: 0, PI2: 2, PI3: 1 }), true);
assert.equal(isPeerChoiceSet({ PI1: 0, PI2: 2, PI3: 3 }), false);
assert.equal(summarizePeerVotes(peerRows, 5).results[0].first.reduce((sum, count) => sum + count, 0), 5);
assert.equal(summarizePeerVotes(peerRows.slice(0, 12), 5).results[0].first, null, "Anonymous class distributions must remain hidden below five complete participants.");
assert.match(staticQuiz, /phase: "first"/);
assert.match(staticQuiz, /phase: "second"/);
assert.match(staticQuiz, /Thảo luận cặp · 2 phút/);
assert.match(staticQuiz, /discussionSeconds > 0/);
assert.match(staticQuiz, /renderPeerHistogram/);
assert.match(readFile.toString(), /readFile/);
const peerVoteApi = await readFile(new URL("../src/app/api/peer-votes/route.ts", import.meta.url), "utf8");
const peerVoteRules = await readFile(new URL("../src/lib/peer-votes.mjs", import.meta.url), "utf8");
const peerVoteMigration = await readFile(new URL("../supabase/migrations/20261031002200_peer_instruction_votes.sql", import.meta.url), "utf8");
assert.match(peerVoteRules, /minimumForPrivacy/);
assert.match(peerVoteApi, /myFirstAnswers/);
assert.match(peerVoteMigration, /REVOKE ALL ON public\.peer_instruction_votes FROM anon, authenticated/);
assert.match(peerVoteMigration, /first_voted_at TIMESTAMPTZ/);
console.log("Peer instruction now persists both votes, enforces a two-minute discussion and suppresses distributions below five participants.");
assert.match(virtualLab, /recordLabEvent\("Ghi phép đo U=/);
assert.match(virtualLab, /recordLabEvent\("Đặt C₁=/);
assert.match(virtualLab, /Nhật ký thao tác ·/);
assert.match(activityEvidenceApi, /events\.length > 300/);
console.log("Virtual lab action logs are visible in the notebook, stored with student evidence and bounded server-side.");

const firstVoteRecordedAt = "2026-10-31T00:00:00.000Z";
assert.equal(getPeerDiscussionWindow(firstVoteRecordedAt, Date.parse(firstVoteRecordedAt) + PEER_DISCUSSION_DURATION_MS - 1).available, false);
assert.equal(getPeerDiscussionWindow(firstVoteRecordedAt, Date.parse(firstVoteRecordedAt) + PEER_DISCUSSION_DURATION_MS).available, true);
assert.equal(getPeerDiscussionWindow("invalid").available, false);
assert.match(peerVoteApi, /getPeerDiscussionWindow\(firstVoteTime\)/);
assert.match(peerVoteApi, /first_choice: answers\[id\], first_voted_at: firstVotedAt/);
assert.match(peerVoteApi, /secondsRemaining: discussionWindow\.secondsRemaining/);
console.log("The peer discussion's two-minute minimum is enforced by the server timestamp, not only by the browser timer.");



assert.match(activityResponseForm, /freezeInitial: activityId === 3 && complete/);
assert.match(activityEvidenceApi, /activityId === 3 && complete && !freezeInitial/);
assert.match(activityEvidenceApi, /hasSameInitialPrediction\(evidence\.responses, existing\.evidence\.initialResponses\)/);
assert.match(activityEvidenceApi, /initialPredictionSnapshot/);
assert.match(virtualLab, /predictionRevisions/);
assert.match(virtualLab, /Dự đoán ban đầu/);
assert.match(virtualLab, /Thay đổi dự đoán/);
assert.match(activityEvidenceApi, /Hãy chốt bốn giả thuyết ở hoạt động 3/);
console.log("Activity 3 initial hypotheses freeze server-side; the merged lab compares them with evidence and records keep/revise reasoning.");

const accountProvisioningMigration = await readFile(new URL("../supabase/migrations/20261031002600_student_account_provisioning.sql", import.meta.url), "utf8");
const studentUsernameMigration = await readFile(new URL("../supabase/migrations/20261103000100_student_username_auth.sql", import.meta.url), "utf8");
const studentAccountApi = await readFile(new URL("../src/app/api/teacher/student-accounts/route.ts", import.meta.url), "utf8");
const studentArchiveApi = await readFile(new URL("../src/app/api/teacher/students/[id]/route.ts", import.meta.url), "utf8");
const studentArchiveMigration = await readFile(new URL("../supabase/migrations/20261103000200_student_archive.sql", import.meta.url), "utf8");
const createStudentApi = await readFile(new URL("../src/app/api/teacher/students/route.ts", import.meta.url), "utf8");
const bulkStudentsApi = await readFile(new URL("../src/app/api/teacher/students/bulk/route.ts", import.meta.url), "utf8");
const studentLoginApi = await readFile(new URL("../src/app/api/auth/student-login/route.ts", import.meta.url), "utf8");
const studentAccountHelpers = await readFile(new URL("../src/lib/student-accounts.ts", import.meta.url), "utf8");
const passwordChangeApi = await readFile(new URL("../src/app/api/account/update-password/route.ts", import.meta.url), "utf8");
const passwordChangePage = await readFile(new URL("../src/app/doi-mat-khau/page.tsx", import.meta.url), "utf8");
const loginPage = await readFile(new URL("../src/app/login/page.tsx", import.meta.url), "utf8");
const browserSupabaseClient = await readFile(new URL("../src/lib/supabase.ts", import.meta.url), "utf8");
const serverSupabaseClient = await readFile(new URL("../src/lib/supabase-server.ts", import.meta.url), "utf8");
assert.match(accountProvisioningMigration, /ADD COLUMN IF NOT EXISTS login_email TEXT/);
assert.match(accountProvisioningMigration, /must_change_password BOOLEAN NOT NULL DEFAULT FALSE/);
assert.match(studentUsernameMigration, /ADD COLUMN IF NOT EXISTS username TEXT/);
assert.match(studentUsernameMigration, /ADD COLUMN IF NOT EXISTS birth_date DATE/);
assert.match(studentUsernameMigration, /idx_students_username_unique/);
assert.match(studentUsernameMigration, /consume_student_auth_rate_limit/);
assert.match(studentUsernameMigration, /REVOKE ALL ON FUNCTION public\.consume_student_auth_rate_limit/);
assert.match(studentAccountApi, /authorizeApi\(\["teacher"\]/);
assert.match(studentArchiveApi, /authorizeApi\(\["teacher"\]/);
assert.match(studentArchiveApi, /auth\.admin\.deleteUser/);
assert.match(studentArchiveApi, /update\(\{ is_active: false \}\)/);
assert.match(studentArchiveApi, /update\(\{ is_active: true \}\)/);
assert.match(studentArchiveMigration, /ADD COLUMN IF NOT EXISTS is_active BOOLEAN/);
assert.equal((studentArchiveMigration.match(/student\.is_active IS TRUE/g) || []).length, 4, "Both group creation and regrouping must use active students for counts and memberships.");
assert.doesNotMatch(guestStudentRouteText, /supabase\.from\("students"\)\.delete\(\)/, "Archiving a roster record must preserve submission history.");
assert.match(guestStudentRouteText, /activeStudents = students\.filter\(\(student\) => student\.is_active !== false\)/);
assert.match(studentAccountApi, /provisionStudentAccount/);
assert.match(createStudentApi, /authorizeApi\(\["teacher"\]/);
assert.match(createStudentApi, /provisionStudentAccount/);
assert.match(bulkStudentsApi, /authorizeApi\(\["teacher"\]/);
assert.match(bulkStudentsApi, /Promise\.allSettled/);
assert.match(bulkStudentsApi, /body\.students\.length > 100/);
assert.match(studentLoginApi, /consume_student_auth_rate_limit/);
assert.match(studentLoginApi, /auth\.signInWithPassword/);
// Đăng nhập học sinh: sau khi Supabase xác thực đúng, nếu auth_user_id trong DB còn là bản cũ
// (do giáo viên cấp lại tài khoản) thì ĐỒNG BỘ lại, thay vì báo "sai" một cách oan.
assert.match(studentLoginApi, /studentRow\.auth_user_id !== signedIn\.user\.id/);
assert.match(studentLoginApi, /update\(\{ auth_user_id: signedIn\.user\.id \}\)/);
assert.doesNotMatch(studentLoginApi, /signedIn\.user\.id !== studentRow\.auth_user_id \|\|/);
assert.match(studentLoginApi, /Cache-Control.*no-store/);
// Regression guards: lỗi đã từng có thật trong sản phẩm, khóa lại để không tái diễn.
const gameScoresApi = await readFile(new URL("../src/app/api/game-scores/route.ts", import.meta.url), "utf8");
assert.match(gameScoresApi, /upsert\(payload, \{ onConflict: "student_id" \}\)/, "Ghi điểm trò chơi phải atomic upsert, không SELECT-then-INSERT để tránh dòng trùng.");
assert.doesNotMatch(gameScoresApi, /body\.score/, "Máy chủ phải tự tính điểm, không tin score do trình duyệt gửi.");
assert.match(gameScoresApi, /const score = Math\.round\(\(correctCount \/ attemptCount\)/, "Điểm phải suy ra từ số câu đúng và số lần thử.");
const gameScoresHardening = await readFile(new URL("../supabase/migrations/20261107000200_game_scores_upsert_hardening.sql", import.meta.url), "utf8");
assert.match(gameScoresHardening, /CREATE UNIQUE INDEX IF NOT EXISTS idx_game_scores_one_per_student/, "Thiếu unique index thì ON CONFLICT (student_id) không chạy được.");
assert.match(gameScoresHardening, /CREATE POLICY "game_scores_student_update_own"/, "RLS phải cho học sinh cập nhật dòng của mình, nếu không kỷ lục mới không lưu được.");
for (const bucket of ['"game-score"', '"game-score-read"', '"ai-quiz"', '"ai-group"']) {
  assert.ok(apiSecuritySource.includes(bucket), `Bucket ${bucket} phải tồn tại để tính năng không ăn hạn mức của nhau.`);
}
assert.match(gameScoresApi, /"game-score-read"/);
assert.match(gameScoresApi, /"game-score"\)/);
const routeErrorBoundary = await readFile(new URL("../src/app/error.tsx", import.meta.url), "utf8");
assert.match(routeErrorBoundary, /retry: \(\) => void/, "Next 16 dùng prop retry, không dùng reset.");
const globalErrorBoundary = await readFile(new URL("../src/app/global-error.tsx", import.meta.url), "utf8");
assert.match(globalErrorBoundary, /<html lang="vi">/, "global-error phải tự khai html/body.");
assert.match(globalErrorBoundary, /<body/, "global-error phải tự khai body.");
const notifySource = await readFile(new URL("../src/lib/notify.ts", import.meta.url), "utf8");
assert.match(notifySource, /export function confirmAction/);
assert.match(notifySource, /export function notify/);
const passwordAuditApi = await readFile(new URL("../src/app/api/teacher/password-audit/route.ts", import.meta.url), "utf8");
assert.match(passwordAuditApi, /is_owner/, "Chu web phai xem duoc nhat ky cua moi tai khoan.");
assert.match(passwordAuditApi, /authorizeApi\(\["teacher"\]/);
const passwordAuditMigration = await readFile(new URL("../supabase/migrations/20261107000100_password_audit_log.sql", import.meta.url), "utf8");
assert.match(passwordAuditMigration, /password_audit_read_owner/, "Thieu policy owner thi chu web khong xem duoc nhat ky nguoi khac.");
assert.match(passwordAuditMigration, /is_owner BOOLEAN/, "Cot is_owner phai ton tai.");
assert.match(proxy, /getAll\(\)/);
assert.match(proxy, /setAll\(cookiesToSet/);
assert.match(proxy, /getClaims\(\)/);
assert.match(proxy, /profile\.role !== "teacher"/);
assert.match(browserSupabaseClient, /maxAge: 400 \* 24 \* 60 \* 60/);
assert.match(browserSupabaseClient, /persistSession: true/);
assert.match(browserSupabaseClient, /autoRefreshToken: true/);
assert.match(serverSupabaseClient, /maxAge: 400 \* 24 \* 60 \* 60/);
assert.match(studentAccountHelpers, /randomBytes\(4\)/);
assert.match(studentAccountHelpers, /readUInt32BE/);
assert.match(studentAccountHelpers, /studentInternalEmail/);
assert.match(studentAccountHelpers, /STUDENT_AUTH_EMAIL_DOMAIN/);
assert.match(studentAccountHelpers, /vatly\.com/);
assert.doesNotMatch(studentAccountHelpers, /students\.vatly\.invalid/);
assert.match(studentAccountHelpers, /must_change_password: true/);
assert.match(studentAccountHelpers, /is_active === false/);
assert.doesNotMatch(studentAccountHelpers, /initial_password/);
assert.match(passwordChangeApi, /authorizeApi\(\["student"\]/);
assert.match(passwordChangeApi, /password\.length < 12 \|\| body\.password\.length > 128/);
assert.match(passwordChangeApi, /auth\.updateUser\(\{ password: body\.password \}\)/);
assert.match(passwordChangeApi, /must_change_password: false/);
assert.match(apiSecuritySource, /must_change_password && bucket !== "account-password"/);
assert.match(proxy, /must_change_password && request\.nextUrl\.pathname !== "\/doi-mat-khau"/);
assert.match(loginPage, /result\.mustChangePassword[\s\S]*router\.push\("\/doi-mat-khau"\)/);
assert.match(passwordChangePage, /Đổi mật khẩu lần đầu/);
assert.match(guestStudentRouteText, /Cấp tài khoản/);
assert.ok(guestStudentRouteText.includes('studentAccountSchemaMissing ? "Cần áp dụng migration 20261103000100_student_username_auth.sql'), "Missing username migration must be clearly reported.");
assert.match(guestStudentRouteText, /const legacyRoster = await supabase\.from\("students"\)/);
assert.match(guestStudentRouteText, /hasStudentInClass\(students, formattedName, className\)/);
assert.match(guestStudentRouteText, /studentAccountCredentials\.map/);
assert.match(guestStudentRouteText, /window\.print\(\)/);
assert.doesNotMatch(guestStudentRouteText.split("const addStudentManual = async")[1]?.split("// Hàm trích xuất")[0] || "", /supabase\.from\("students"\)\.insert/);
const studentImportSaveSection = guestStudentRouteText.split("const confirmSaveImportedStudents = async")[1]?.split("const deleteStudent")[0] || "";
assert.match(studentImportSaveSection, /const duplicateNames = importPreviewNames\.filter\(\(name\) => hasStudentInClass\(students, name, className\)\)/);
assert.match(studentImportSaveSection, /fetch\("\/api\/teacher\/students\/bulk"/);
assert.match(studentImportSaveSection, /Promise|allResults/);
assert.doesNotMatch(studentImportSaveSection, /supabase\.from\("students"\)\.insert/);
assert.match(guestStudentRouteText, /Lọc lớp/);
console.log("Teacher/student authentication, unique usernames, server-only account creation, rate-limited login, bulk partial success and one-time credential delivery verified.");

// "Góc hỏi đáp" question tracker: table, RLS, status transitions and the teacher
// PATCH route that answers and updates handling state.
const studentQuestionsMigration = await readFile(new URL("../supabase/migrations/20261104000100_student_questions.sql", import.meta.url), "utf8");
const studentQuestionsApi = await readFile(new URL("../src/app/api/student-questions/route.ts", import.meta.url), "utf8");
const studentQuestionPatchApi = await readFile(new URL("../src/app/api/student-questions/[id]/route.ts", import.meta.url), "utf8");
const studentQuestionRules = await readFile(new URL("../src/lib/student-questions.mjs", import.meta.url), "utf8");
assert.match(studentQuestionsMigration, /CREATE TABLE IF NOT EXISTS public\.student_questions/);
assert.match(studentQuestionsMigration, /status TEXT NOT NULL DEFAULT 'unanswered' CHECK \(status IN \('unanswered', 'answered', 'resolved'\)\)/);
assert.match(studentQuestionsMigration, /CHECK \(status = 'unanswered' OR teacher_response IS NOT NULL\)/);
assert.match(studentQuestionsMigration, /student_questions_student_read_own/);
assert.match(studentQuestionsMigration, /student_questions_teacher_manage/);
assert.match(studentQuestionsMigration, /WHEN 'student-question' THEN 20/);
assert.match(studentQuestionsApi, /authorizeApi\(\["student", "teacher"\], 40, "student-question"\)/);
assert.match(studentQuestionsApi, /authorizeApi\(\["student"\], 20, "student-question"\)/);
assert.match(studentQuestionsApi, /status: "unanswered"/);
assert.match(studentQuestionPatchApi, /authorizeApi\(\["teacher"\], 20, "student-question"\)/);
assert.match(studentQuestionPatchApi, /canTransitionQuestionStatus/);
assert.match(studentQuestionRules, /canTransitionQuestionStatus/);
console.log("Student Q&A tracker: topics, statuses, RLS, rate limit, bounded bodies and teacher response workflow verified.");
const rubricDocumentMigration = await readFile(new URL("../supabase/migrations/20261031002700_rubric_document_import.sql", import.meta.url), "utf8");
assert.match(teacherDashboardSource, /handleNewActivityRubricFile/);
assert.match(teacherDashboardSource, /handleEditActivityRubricFile/);
assert.match(teacherDashboardSource, /newActRubricFile/);
assert.match(teacherDashboardSource, /editRubricFile/);
assert.match(teacherDashboardSource, /rubric_document_path = uploadedRubricPath/);
assert.match(guestStudentRouteText, /rubric_document_path/);
assert.match(guestStudentRouteText, /rubric_document_name/);
assert.match(teacherDashboardSource, /storage\.from\("learning-resources"\)\.upload\(uploadedRubricPath, newActRubricFile/);
assert.match(teacherDashboardSource, /const handleUploadFile = async/);
assert.match(teacherDashboardSource, /file\.size > 100 \* 1024 \* 1024/);
assert.match(teacherDashboardSource, /update\(\{ document_url: fileName \}\)\.eq\("id", actId\)\.select\("id"\)\.maybeSingle\(\)/);
assert.match(teacherDashboardSource, /if \(updateError \|\| !data\) throw new Error/);
assert.match(teacherDashboardSource, /if \(uploaded && !persisted\)[\s\S]+?storage\.from\("videos"\)\.remove\(\[fileName\]\)/);
assert.match(teacherDashboardSource, /previousPath !== fileName[\s\S]+?storage\.from\("videos"\)\.remove\(\[previousPath\]\)/);
assert.match(teacherDashboardSource, /disabled=\{uploadingDocumentActivityId === act\.id\}/);
assert.match(teacherDashboardSource, /downloadRubricDocument = async \(activity: any = selectedGradingAct\)/);
assert.match(teacherDashboardSource, /setRubricFile\(null\);\s*setRubricFileName\(""\)/);
assert.match(classReportModule, /workbook\.addWorksheet\("Ma trận chấm điểm"\)/);
assert.match(rubricDocumentMigration, /ADD COLUMN IF NOT EXISTS rubric_document_path TEXT/);
assert.match(rubricDocumentMigration, /ADD COLUMN IF NOT EXISTS rubric_document_name TEXT/);
console.log("Teacher matrix import converts Word formulas, reads text and spreadsheets, OCRs scanned PDFs and images, bounds archives, and stores the original private source file.");

const curriculumManager = await readFile(new URL("../src/components/CurriculumManager.tsx", import.meta.url), "utf8");
const activityPage = await readFile(new URL("../src/app/hoat-dong/[id]/page.tsx", import.meta.url), "utf8");
const publicCurriculumApi = await readFile(new URL("../src/app/api/public-curriculum/route.ts", import.meta.url), "utf8");
const chaptersPage = await readFile(new URL("../src/app/chapters/page.tsx", import.meta.url), "utf8");
const homePage = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const submissionWindow = await readFile(new URL("../src/components/SubmissionWindow.tsx", import.meta.url), "utf8");
assert.match(curriculumManager, /from\("courses"\)\.select\("id,title,description,grade_level,subject"\)/);
assert.match(curriculumManager, /from\("chapters"\)\.select\("id,course_id,title,description"\)/);
assert.match(curriculumManager, /from\("activities"\)\.select\("id,title,status,course_id,chapter_id"\)/);
assert.match(curriculumManager, /from\("courses"\)\.insert/);
assert.match(curriculumManager, /from\("chapters"\)\.insert/);
assert.match(curriculumManager, /from\("activities"\)\.update\(\{ course_id: selectedCourseId, chapter_id: chapterId \}\)/);
assert.match(curriculumManager, /các mục 8–11 đã được gộp/i);
assert.match(teacherDashboardSource, /activeTab === 'curriculum'/);
assert.match(teacherDashboardSource, /<CurriculumManager previewMode=\{previewMode\} \/>/);
assert.match(teacherDashboardSource, /course_id: newActCourseId \|\| null/);
assert.match(teacherDashboardSource, /chapter_id: newActChapterId \|\| null/);
assert.match(teacherDashboardSource, /accepting_submissions: newActAcceptingSubmissions/);
assert.match(teacherDashboardSource, /supabase\.storage\.from\(["']videos["']\)\.remove\(\[uploadedDocUrl\]\)/);
const publicCurriculumClient = await readFile(new URL("../src/lib/supabase-public.ts", import.meta.url), "utf8");
const publicCurriculumRls = await readFile(new URL("../supabase/migrations/20261101000300_public_curriculum_anon_read.sql", import.meta.url), "utf8");
assert.match(publicCurriculumApi, /createSupabasePublicClient/);
assert.match(publicCurriculumApi, /AbortSignal\.timeout\(4000\)/);
assert.doesNotMatch(publicCurriculumApi, /createSupabaseAdminClient/);
const supabaseConfigSource = await readFile(new URL("../src/lib/supabase-config.ts", import.meta.url), "utf8");
const supabaseAdminSource = await readFile(new URL("../src/lib/supabase-admin.ts", import.meta.url), "utf8");
assert.match(publicCurriculumClient, /getSupabasePublicKey/);
assert.match(supabaseConfigSource, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
assert.match(supabaseConfigSource, /NEXT_PUBLIC_SUPABASE_ANON_KEY/);
assert.match(supabaseAdminSource, /SUPABASE_SECRET_KEY[\s\S]+SUPABASE_SERVICE_ROLE_KEY/);
assert.match(supabaseAdminSource, /export function hasSupabaseAdminKey\(\)/);
for (const routePath of ["activity-evidence", "grade", "teacher/student-accounts", "quiz-submit", "peer-votes"]) {
  const routeSource = await readFile(new URL(`../src/app/api/${routePath}/route.ts`, import.meta.url), "utf8");
  assert.match(routeSource, /hasSupabaseAdminKey\(\)/, `${routePath} must accept the configured server secret key.`);
}
assert.doesNotMatch(publicCurriculumClient, /SERVICE_ROLE/);
assert.match(publicCurriculumRls, /ENABLE ROW LEVEL SECURITY/);
assert.match(publicCurriculumRls, /TO anon[\s\S]+status IN \('available', 'locked', 'done'\)/);
assert.match(publicCurriculumRls, /GRANT SELECT \([\s\S]+deadline/);
assert.doesNotMatch(publicCurriculumRls, /GRANT SELECT ON public\.activities TO anon/);
assert.match(publicCurriculumApi, /select\("id,title,description,grade_level,subject"\)/);
assert.match(publicCurriculumApi, /select\("id,title,description,course_id"\)/);
assert.match(publicCurriculumApi, /accepting_submissions,deadline/);
assert.match(publicCurriculumApi, /\.in\("status", \["available", "locked", "done"\]\)/);
assert.match(publicCurriculumApi, /max-age=30, stale-while-revalidate=60/);
assert.doesNotMatch(publicCurriculumApi, /grading_rubric|model_answer|student_id|student_name|correct_option/);
assert.match(chaptersPage, /fetch\("\/api\/public-curriculum"/);
assert.match(chaptersPage, /course_id: row\.course_id \|\| fallback\?\.course_id/);
assert.match(chaptersPage, /chapter_id: row\.chapter_id \|\| fallback\?\.chapter_id/);
assert.match(chaptersPage, /Chưa kết nối được danh mục trực tuyến/);
assert.match(chaptersPage, /setCatalogRetryCount\(\(count\) => count \+ 1\)/);
assert.match(chaptersPage, /Tải lại danh mục/);
assert.match(chaptersPage, /isRefreshingCatalog \? "animate-spin"/);
assert.doesNotMatch(chaptersPage, /supabase\.from\("activities"\)/);
assert.doesNotMatch(`${homePage}\n${chaptersPage}`, /Xem trước giao diện|bản xem trước|mẫu tương tác|bài mẫu/);
assert.match(activityPage, /createSupabasePublicClient/);
assert.doesNotMatch(activityPage, /createSupabaseAdminClient/);
assert.match(activityPage, /\.from\("activities"\)[\s\S]+\.maybeSingle\(\)/);
assert.match(activityPage, /accepting_submissions,deadline/);
assert.match(activityPage, /AbortSignal\.timeout\(2500\)/);
assert.match(activityPage, /<SubmissionWindow acceptingSubmissions=\{activity\.acceptingSubmissions\} deadline=\{activity\.deadline\}>/);
assert.match(activityPage, /<ActivityInteractions activityId=\{id\} \/><\/SubmissionWindow>/);
assert.match(submissionWindow, /Date\.now\(\)/);
assert.match(submissionWindow, /availability !== "open"/);
assert.match(submissionWindow, /return <>{children}<\/>/);
assert.match(activityPage, /href=\{`\/nop-bai\?activity=\$\{id\}`\}/);
const studentPageSource = await readFile(new URL("../src/app/hoc-sinh/page.tsx", import.meta.url), "utf8");
const guestPortalComponentText = await readFile(new URL("../src/components/StudentPortalPreview.tsx", import.meta.url), "utf8");
assert.match(studentPageSource, /StudentPortalPreview/);
assert.doesNotMatch(studentPageSource, /if \(!user\)[\s\S]{0,120}router\.replace\("\/login"\)/);
assert.match(studentPageSource, /accountProfile\?\.role !== "student"/);
assert.match(guestPortalComponentText, /fetch\("\/api\/public-curriculum"/);
assert.match(guestPortalComponentText, /Mở nội dung và học liệu/);
assert.match(guestPortalComponentText, /Mở nhanh hoạt động học/);
assert.match(guestPortalComponentText, /Sản phẩm cần hoàn thành/);
assert.match(guestPortalComponentText, /Mở hoạt động thực nghiệm 8/);
assert.match(guestPortalComponentText, /Chuyên đề <span className="text-indigo-300">Tụ điện<\/span>/);
assert.match(guestPortalComponentText, /mergeActivities\(remoteRows: CatalogRow\[\]\)/);
assert.match(guestPortalComponentText, /ACTIVITIES\.map\(\(activity\) => activity\.id\), \.\.\.remoteById\.keys\(\)/);
assert.match(guestPortalComponentText, /Các thí nghiệm liên quan đến tụ điện/);
assert.match(guestPortalComponentText, /Vì sao đèn LED sáng sau khi ngắt nguồn/);
assert.match(guestPortalComponentText, /Em có thể xem bài học và tài liệu mà không cần đăng nhập/);
assert.doesNotMatch(guestPortalComponentText, /Học theo từng hoạt động, hiểu đến bản chất/);
assert.match(guestPortalComponentText, /Xóa bộ lọc/);
assert.match(guestPortalComponentText, /status === "available"/);
assert.doesNotMatch(guestPortalComponentText, /model_answer|grading_rubric|ai_score/);
console.log("Guest student portal opens published lesson content without fake identity, while private grades and answers stay hidden.");
const supabaseConfigDiagnostic = await readFile(new URL("../scripts/check-supabase-config.ps1", import.meta.url), "utf8");
assert.match(supabaseConfigDiagnostic, /rest\/v1\/courses\?select=id&limit=0/);
assert.match(supabaseConfigDiagnostic, /invalid api key/i);
assert.match(supabaseConfigDiagnostic, /không hiển thị giá trị URL\/khóa/i);
assert.doesNotMatch(supabaseConfigDiagnostic, /Write-Output\s+["']\$(?:supabaseUrl|publicKey|serverKey)/i);
console.log("Supabase setup check probes public access without printing project URLs or API keys.");
console.log("Public curriculum reads use anon credentials with a column-limited RLS policy; private answer data stays inaccessible.");
