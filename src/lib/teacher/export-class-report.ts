/**
 * Xuất báo cáo Excel đầy đủ của lớp.
 *
 * Toàn bộ phần dựng workbook (14 sheet, định dạng, ma trận điểm, tách nội dung
 * dài) được tách khỏi TeacherDashboard để dashboard chỉ còn lo điều hướng và
 * trạng thái. Hàm này tự đọc dữ liệu theo trang (không cắt theo giới hạn màn
 * hình), nên báo cáo luôn đủ dù lớp đông.
 */
import ExcelJS from "exceljs";
import { supabase } from "@/lib/supabase";
import { countAwaitingTeacherReview } from "@/lib/report-metrics.mjs";
import { buildClassReportMetrics } from "@/lib/class-report-metrics.mjs";
import { splitExcelCellText } from "@/lib/excel-cell-content.mjs";
import { sortVietnameseNames } from "@/lib/vietnameseName";

export type ClassReportInput = {
  previewMode: boolean;
  students: any[];
  activities: any[];
  submissions: any[];
  groupAssignments: any[];
  groupSubmissions: any[];
  reportClassFilter: string;
};

export type ClassReportResult = { fileName: string; sheetCount: number; rowCount: number };

const readAllReportRows = async <T,>(
  loadPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  label: string,
) => {
  const pageSize = 500;
  const maxRows = 50_000;
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await loadPage(from, from + pageSize - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    const page = data || [];
    rows.push(...page);
    if (rows.length > maxRows) throw new Error(`${label} có hơn ${maxRows.toLocaleString("vi-VN")} dòng; hãy lọc dữ liệu rồi xuất từng đợt.`);
    if (page.length < pageSize) break;
  }
  return rows;
};

const readAllActivityRubricRows = async () => {
  try {
    return await readAllReportRows((from, to) => supabase.from("activity_grading_guides").select("activity_id,grading_rubric,rubric_document_name").order("activity_id").range(from, to), "Ma trận chấm cá nhân");
  } catch (error) {
    const message = error instanceof Error ? error.message.toLocaleLowerCase() : "";
    if (!message.includes("rubric_document_name") && !message.includes("schema cache")) throw error;
    return readAllReportRows((from, to) => supabase.from("activity_grading_guides").select("activity_id,grading_rubric").order("activity_id").range(from, to), "Ma trận chấm cá nhân");
  }
};

export async function exportClassReport(input: ClassReportInput): Promise<ClassReportResult> {
  const { previewMode, students, activities, submissions, groupAssignments, groupSubmissions, reportClassFilter } = input;
  let reportStudents: any[] = students;
  let reportActivities: any[] = activities;
  let reportGradingGuides: any[] = [];
  let reportSubmissions: any[] = submissions;
  let reportEvidence: any[] = [];
  let reportQuizResults: any[] = [];
  let reportGroupAssignments: any[] = groupAssignments;
  let reportGroups: any[] = [];
  let reportGroupSubmissions: any[] = groupSubmissions;
  let reportGameScores: any[] = [];

  if (!previewMode) {
    [reportStudents, reportActivities, reportGradingGuides, reportSubmissions, reportEvidence, reportQuizResults, reportGroupAssignments, reportGroups, reportGroupSubmissions, reportGameScores] = await Promise.all([
      readAllReportRows((from, to) => supabase.from("students").select("*").order("id").range(from, to), "Danh sách học sinh"),
      readAllReportRows((from, to) => supabase.from("activities").select("*").order("id").range(from, to), "Danh sách bài học"),
      readAllActivityRubricRows(),
      readAllReportRows((from, to) => supabase.from("submissions").select("*").order("id").range(from, to), "Bài nộp cá nhân"),
      readAllReportRows((from, to) => supabase.from("activity_evidence").select("id,student_id,activity_id,evidence,score,score_max,completed_at,created_at,updated_at,ai_score,ai_feedback,ai_strengths,ai_weaknesses,teacher_score,teacher_feedback,graded_at,students(full_name,class_name)").order("id").range(from, to), "Sổ tay hoạt động"),
      readAllReportRows((from, to) => supabase.from("quiz_submissions").select("id,quiz_id,student_id,score,created_at,time_spent_seconds,students(full_name,class_name),quizzes(title,activity_id)").order("id").range(from, to), "Kết quả trắc nghiệm"),
      readAllReportRows((from, to) => supabase.from("group_assignments").select("*").order("id").range(from, to), "Bài tập nhóm"),
      readAllReportRows((from, to) => supabase.from("group_assignment_groups").select("id,assignment_id,group_number,group_name,group_assignment_members(id,student_id,students(full_name,class_name))").order("id").range(from, to), "Phân nhóm"),
      readAllReportRows((from, to) => supabase.from("group_submissions").select("*").order("id").range(from, to), "Bài nộp nhóm"),
      readAllReportRows((from, to) => supabase.from("game_scores").select("id,student_id,group_id,correct_count,attempt_count,score,completed_at,updated_at").order("id").range(from, to), "Điểm trò chơi phát biểu"),
    ]);
  }

  // Đề xuất bổ sung: lọc báo cáo theo lớp nếu giáo viên chọn.
  if (reportClassFilter) {
    const wanted = reportClassFilter.normalize("NFC").trim().toLocaleLowerCase("vi");
    reportStudents = reportStudents.filter((student: any) => String(student.class_name ?? "").normalize("NFC").trim().toLocaleLowerCase("vi") === wanted);
    const allowedStudentIds = new Set(reportStudents.map((student: any) => String(student.id)));
    reportSubmissions = reportSubmissions.filter((row: any) => allowedStudentIds.has(String(row.student_id)));
    reportEvidence = reportEvidence.filter((row: any) => allowedStudentIds.has(String(row.student_id)));
    reportQuizResults = reportQuizResults.filter((row: any) => allowedStudentIds.has(String(row.student_id)));
    reportGroups = reportGroups.filter((group: any) => (group.group_assignment_members || []).some((member: any) => allowedStudentIds.has(String(member.student_id))));
    const allowedGroupIds = new Set(reportGroups.map((group: any) => String(group.id)));
    reportGroupSubmissions = reportGroupSubmissions.filter((row: any) => allowedGroupIds.has(String(row.group_id)));
  }

  const workbook = new ExcelJS.Workbook();
  const generatedAt = new Date();
  workbook.creator = "Vật lí";
  workbook.created = generatedAt;
  workbook.modified = generatedAt;

  const navy = "17365D";
  const blue = "2563EB";
  const paleBlue = "DBEAFE";
  const paleGreen = "DCFCE7";
  const paleAmber = "FEF3C7";
  const paleRose = "FEE2E2";
  const white = "FFFFFF";
  const longContentChunks: Array<{ source: string; recordId: string; field: string; part: number; total: number; content: string }> = [];
  const formulaSafe = (value: unknown) => {
    if (typeof value !== "string") return value ?? "";
    return /^[=+\-@]/.test(value) ? `'${value}` : value;
  };
  const cellText = (value: unknown, source: string, recordId: unknown, field: string, maxLength = 30_000) => {
    const text = typeof value === "string" ? value : value && typeof value === "object" ? JSON.stringify(value) || String(value) : String(value ?? "");
    if (text.length <= maxLength) return formulaSafe(text);
    const parts = splitExcelCellText(text, maxLength);
    const id = String(recordId ?? "");
    parts.forEach((content, index) => longContentChunks.push({ source, recordId: id, field, part: index + 1, total: parts.length, content }));
    return formulaSafe(`Nội dung dài: sheet "Nội dung dài" · ${source} · ${id} · ${field} (${parts.length} phần)`);
  };
  const activityById = new Map(reportActivities.map((activity: any) => [String(activity.id), activity]));
  const studentById = new Map(reportStudents.map((student: any) => [String(student.id), student]));
  const groupAssignmentById = new Map(reportGroupAssignments.map((assignment: any) => [String(assignment.id), assignment]));
  const activityTitle = (activityId: number) => activityById.get(String(activityId))?.title || `Hoạt động ${activityId}`;
  const scoreText = (score: unknown) => score === null || score === undefined || score === "" ? null : Number.isFinite(Number(score)) ? Number(score) : null;
  const aiScoreText = (score: unknown) => {
    const value = scoreText(score);
    return value === -1 ? null : value;
  };
  const approvedScore = (submission: any) => scoreText(submission.final_score);
  const reviewStatus = (submission: any, officialScore = submission.final_score) => scoreText(officialScore) !== null ? "Đã duyệt điểm giáo viên" : aiScoreText(submission.ai_score) !== null ? "Có gợi ý AI · chờ giáo viên duyệt" : submission.status === "pending" ? "Chờ giáo viên xem" : submission.completed_at ? "Đã nộp · chờ giáo viên xem" : submission.evidence !== undefined ? "Đang lưu tiến độ" : String(submission.status || "Chưa rõ");
  const classNameOf = (student: any) => student.class_name || "Chưa xếp lớp";
  const byKey = <T,>(rows: T[], keyOf: (row: T) => unknown) => {
    const result = new Map<string, T[]>();
    rows.forEach((row) => {
      const key = keyOf(row);
      if (key === null || key === undefined) return;
      const normalized = String(key);
      const values = result.get(normalized) || [];
      values.push(row);
      result.set(normalized, values);
    });
    return result;
  };
  const submissionsByStudent = byKey(reportSubmissions, (record: any) => record.student_id);
  const evidenceByStudent = byKey(reportEvidence, (record: any) => record.student_id);
  const quizResultsByStudent = byKey(reportQuizResults, (record: any) => record.student_id);
  const submissionsByActivity = byKey(reportSubmissions, (record: any) => record.activity_id);
  const evidenceByActivity = byKey(reportEvidence, (record: any) => record.activity_id);
  const groupSubmissionsByAssignment = byKey(reportGroupSubmissions, (record: any) => record.assignment_id);
  const quizzesByActivity = byKey(reportQuizResults, (record: any) => {
    const quiz = Array.isArray(record.quizzes) ? record.quizzes[0] : record.quizzes;
    return quiz?.activity_id;
  });
  const groupCounts = new Map<string, number>();
  const groupsByAssignment = new Map<string, any[]>();
  const groupsById = new Map<string, any>();
  const groupSubmissionsByGroup = byKey(reportGroupSubmissions, (record: any) => record.group_id);
  reportGroups.forEach((group: any) => {
    const list = groupsByAssignment.get(group.assignment_id) || [];
    list.push(group);
    groupsByAssignment.set(group.assignment_id, list);
    groupsById.set(group.id, group);
  });
  groupsByAssignment.forEach((groups, assignmentId) => groupCounts.set(String(assignmentId), groups.length));
  const groupSubmissionsByStudent = new Map<string, any[]>();
  reportGroups.forEach((group: any) => {
    const members = Array.isArray(group.group_assignment_members) ? group.group_assignment_members : [];
    const submissionsForGroup = groupSubmissionsByGroup.get(String(group.id)) || [];
    members.forEach((member: any) => {
      const key = String(member.student_id);
      const existing = groupSubmissionsByStudent.get(key) || [];
      existing.push(...submissionsForGroup);
      groupSubmissionsByStudent.set(key, existing);
    });
  });

  const styleSheet = (sheet: ExcelJS.Worksheet, title: string, subtitle: string, headers: string[], widths: number[]) => {
    sheet.views = [{ state: "frozen", ySplit: 4 }];
    sheet.properties.defaultRowHeight = 19;
    sheet.mergeCells(1, 1, 1, headers.length);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = title;
    titleCell.font = { name: "Aptos", size: 16, bold: true, color: { argb: white } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: navy } };
    titleCell.alignment = { horizontal: "left", vertical: "middle" };
    sheet.getRow(1).height = 28;
    sheet.mergeCells(2, 1, 2, headers.length);
    const subtitleCell = sheet.getCell(2, 1);
    subtitleCell.value = subtitle;
    subtitleCell.font = { name: "Aptos", size: 10, italic: true, color: { argb: "475569" } };
    subtitleCell.alignment = { vertical: "middle" };
    sheet.getRow(2).height = 22;
    sheet.getRow(4).values = headers;
    sheet.getRow(4).height = 24;
    sheet.getRow(4).eachCell((cell) => {
      cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: white } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: blue } };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = { bottom: { style: "thin", color: { argb: white } } };
    });
    widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
  };
  const styleDataRows = (sheet: ExcelJS.Worksheet, scoreColumns: number[] = [], dateColumns: number[] = []) => {
    const finalRow = sheet.rowCount;
    if (finalRow >= 5) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: finalRow, column: Math.max(1, sheet.columnCount) } };
    for (let rowNumber = 5; rowNumber <= finalRow; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      row.eachCell((cell, columnNumber) => {
        cell.font = { name: "Aptos", size: 10, color: { argb: "0F172A" } };
        cell.alignment = { vertical: "top", wrapText: columnNumber > 7 };
        cell.border = { bottom: { style: "hair", color: { argb: "CBD5E1" } } };
        if (rowNumber % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F8FAFC" } };
      });
      scoreColumns.forEach((column) => {
        const score = scoreText(row.getCell(column).value);
        if (score === null) return;
        const cell = row.getCell(column);
        cell.numFmt = "0.0";
        cell.alignment = { horizontal: "center", vertical: "top" };
        cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: score >= 8 ? "166534" : score >= 5 ? "92400E" : "B91C1C" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: score >= 8 ? paleGreen : score >= 5 ? paleAmber : paleRose } };
      });
      dateColumns.forEach((column) => {
        const cell = row.getCell(column);
        if (cell.value instanceof Date) cell.numFmt = "dd/mm/yyyy hh:mm";
      });
    }
  };

  const officialScores = [
    ...reportSubmissions.map((submission: any) => submission.final_score),
    ...reportEvidence.map((record: any) => record.teacher_score),
    ...reportGroupSubmissions.map((submission: any) => submission.final_score),
  ].map(scoreText).filter((score): score is number => score !== null);
  const average = officialScores.length ? officialScores.reduce((total, score) => total + score, 0) / officialScores.length : null;
  const aiSuggestionCount = [reportSubmissions, reportEvidence, reportGroupSubmissions].flat().filter((record: any) => aiScoreText(record.ai_score) !== null).length;
  const awaitingTeacherReview = countAwaitingTeacherReview({
    individualSubmissions: reportSubmissions,
    activityEvidence: reportEvidence,
    groupSubmissions: reportGroupSubmissions,
  });
  const summary = workbook.addWorksheet("Tổng quan");
  styleSheet(summary, "Báo cáo lớp học Vật lí", `Thời điểm xuất: ${generatedAt.toLocaleString("vi-VN")} · Đã tải toàn bộ các bảng theo từng trang dữ liệu`, ["Chỉ số", "Giá trị", "Ghi chú"], [34, 18, 68]);
  summary.addRows([
    ["Tổng số học sinh", reportStudents.length, "Danh sách hồ sơ lớp, không cắt theo giới hạn màn hình"],
    ["Bài học", reportActivities.length, "Toàn bộ hoạt động hiện có trong cơ sở dữ liệu"],
    ["Bài nộp cá nhân", reportSubmissions.length, "Bảng bài nộp tự luận / đính kèm"],
    ["Hồ sơ hoạt động", reportEvidence.length, "Sổ tay, thí nghiệm, phiếu trả lời và bằng chứng"],
    ["Kết quả trắc nghiệm", reportQuizResults.length, "Các bài trắc nghiệm do giáo viên tạo"],
    ["Bài tập nhóm", reportGroupAssignments.length, "Nhiệm vụ nhóm đã giao"],
    ["Bài nộp nhóm", reportGroupSubmissions.length, "Tổng kết bài nộp theo nhóm"],
    ["Bản ghi có điểm GV duyệt", officialScores.length, "Chỉ tính điểm chính thức do giáo viên chốt"],
    ["Điểm chính thức trung bình", average, average === null ? "Chưa có điểm giáo viên duyệt" : "Trung bình trên thang điểm 10; không trộn điểm AI"],
    ["Bản ghi chờ giáo viên duyệt", awaitingTeacherReview, "Bài cá nhân/nhóm đang chờ và hồ sơ hoạt động đã nộp; bỏ qua bản nháp và phiếu khảo sát"],
    ["Bản ghi có gợi ý AI", aiSuggestionCount, "Điểm AI là gợi ý, không tính vào điểm chính thức"],
    ["Phạm vi xuất", "Đầy đủ", "Mỗi bảng được tải theo trang; báo lỗi nếu một bảng vượt 50.000 dòng"],
  ]);
  summary.getCell("B13").numFmt = "0.0";
  summary.mergeCells(19, 1, 19, 3);
  summary.getCell("A19").value = "Phân bố điểm giáo viên đã duyệt";
  summary.getCell("A19").font = { name: "Aptos", size: 11, bold: true, color: { argb: navy } };
  summary.getRow(20).values = ["Mức điểm", "Số bài", "Tỷ lệ"];
  summary.getRow(20).eachCell((cell: ExcelJS.Cell) => { cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: white } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: blue } }; cell.alignment = { horizontal: "center" }; });
  const bands = [["Từ 8,0 đến 10", 8, 10], ["Từ 6,5 đến dưới 8,0", 6.5, 8], ["Từ 5,0 đến dưới 6,5", 5, 6.5], ["Dưới 5,0", -Infinity, 5]];
  bands.forEach(([label, min, max]) => {
    const count = officialScores.filter((score) => score >= Number(min) && score < Number(max)).length;
    summary.addRow([label, count, officialScores.length ? count / officialScores.length : null]);
  });
  for (let row = 21; row <= 24; row += 1) { summary.getCell(row, 3).numFmt = "0.0%"; }
  for (const rowNumber of [...Array.from({ length: 12 }, (_, index) => index + 5), 21, 22, 23, 24]) {
    const row = summary.getRow(rowNumber);
    row.eachCell((cell) => {
      cell.font = { name: "Aptos", size: 10, color: { argb: "0F172A" } };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.border = { bottom: { style: "hair", color: { argb: "CBD5E1" } } };
      if (rowNumber % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F8FAFC" } };
    });
  }

  const roster = workbook.addWorksheet("Danh sách học sinh");
  styleSheet(roster, "Danh sách học sinh", "Tình trạng tài khoản, tiến độ cá nhân và bài nhóm được ghép theo mã hồ sơ thành viên.", ["STT", "Mã học sinh", "Họ và tên", "Lớp", "Tên đăng nhập", "Tài khoản", "Bài nộp cá nhân", "Bài nộp nhóm", "Hồ sơ hoạt động", "Lượt trắc nghiệm", "Điểm GV TB (cá nhân + nhóm)", "AI gần nhất", "Hoạt động gần nhất"], [8, 38, 28, 16, 30, 16, 16, 15, 17, 15, 24, 15, 21]);
  reportStudents.forEach((student: any, index: number) => {
    const studentSubmissions = submissionsByStudent.get(String(student.id)) || [];
    const studentEvidence = evidenceByStudent.get(String(student.id)) || [];
    const studentQuizzes = quizResultsByStudent.get(String(student.id)) || [];
    const studentGroupSubmissions = groupSubmissionsByStudent.get(String(student.id)) || [];
    const official = [...studentSubmissions.map((record: any) => record.final_score), ...studentEvidence.map((record: any) => record.teacher_score), ...studentGroupSubmissions.map((record: any) => record.final_score)].map(scoreText).filter((score): score is number => score !== null);
    const aiSuggestions = [...studentSubmissions, ...studentEvidence, ...studentGroupSubmissions].filter((record: any) => aiScoreText(record.ai_score) !== null).sort((a: any, b: any) => new Date(b.updated_at || b.submitted_at || 0).getTime() - new Date(a.updated_at || a.submitted_at || 0).getTime());
    const latestDates = [...studentSubmissions.map((record: any) => record.submitted_at), ...studentEvidence.map((record: any) => record.updated_at), ...studentQuizzes.map((record: any) => record.created_at), ...studentGroupSubmissions.map((record: any) => record.submitted_at)].filter(Boolean).map((date) => new Date(date as string).getTime()).filter(Number.isFinite);
    const lastActivity = latestDates.length ? new Date(Math.max(...latestDates)) : null;
    roster.addRow([index + 1, formulaSafe(student.id), formulaSafe(student.full_name), formulaSafe(classNameOf(student)), formulaSafe(student.username || ""), student.auth_user_id ? "Đã cấp" : "Chưa cấp", studentSubmissions.length, studentGroupSubmissions.length, studentEvidence.length, studentQuizzes.length, official.length ? official.reduce((sum, score) => sum + score, 0) / official.length : null, aiSuggestions.length ? aiScoreText(aiSuggestions[0].ai_score) : null, lastActivity]);
  });
  styleDataRows(roster, [11, 12], [13]);

  const classMetrics = buildClassReportMetrics({
    students: reportStudents,
    individualSubmissions: reportSubmissions,
    activityEvidence: reportEvidence,
    quizResults: reportQuizResults,
    groupAssignments: reportGroupAssignments,
    groups: reportGroups,
    groupSubmissions: reportGroupSubmissions,
  });
  const classSheet = workbook.addWorksheet("Thống kê theo lớp");
  styleSheet(classSheet, "Thống kê kết quả theo lớp", "Điểm trung bình được tính bằng trung bình điểm chính thức của từng học sinh, sau đó lấy trung bình các học sinh đã có điểm; mỗi em có trọng số như nhau.", ["Lớp", "Sĩ số", "HS có hoạt động", "Tỷ lệ hoạt động", "Bài nộp cá nhân", "Hồ sơ hoạt động đã nộp", "Lượt trắc nghiệm", "Bài nhóm áp dụng", "Bài nộp nhóm", "Bản ghi chờ duyệt", "HS có điểm GV", "Bản ghi điểm GV", "Điểm GV TB / HS"], [20, 12, 16, 16, 18, 23, 17, 18, 16, 19, 17, 19, 20]);
  classMetrics.forEach((row) => classSheet.addRow([
    formulaSafe(row.className), row.studentCount, row.activeStudentCount,
    row.studentCount ? row.activeStudentCount / row.studentCount : null,
    row.individualSubmissionCount, row.submittedEvidenceCount, row.quizAttemptCount,
    row.groupAssignmentCount, row.groupSubmissionCount, row.pendingReviewCount,
    row.scoredStudentCount, row.officialScoreRecordCount, row.averageOfficialScorePerStudent,
  ]));
  styleDataRows(classSheet, [13]);
  for (let rowNumber = 5; rowNumber <= classSheet.rowCount; rowNumber += 1) classSheet.getCell(rowNumber, 4).numFmt = "0.0%";

  const activitySheet = workbook.addWorksheet("Bài học");
  styleSheet(activitySheet, "Bài học và tiến độ", "Tổng hợp trạng thái mở bài và các bản ghi cá nhân theo từng hoạt động; điểm trung bình chỉ gồm điểm giáo viên.", ["Mã", "Tên bài học", "Giai đoạn", "Loại", "Thời lượng", "Trạng thái", "Hạn nộp", "Nhận bài", "Bài nộp", "Hồ sơ hoạt động", "Trắc nghiệm", "Điểm GV TB"], [10, 42, 15, 16, 18, 15, 21, 13, 14, 17, 13, 14]);
  reportActivities.forEach((activity: any) => {
    const activitySubmissions = submissionsByActivity.get(String(activity.id)) || [];
    const activityEvidence = evidenceByActivity.get(String(activity.id)) || [];
    const activityQuizResults = quizzesByActivity.get(String(activity.id)) || [];
    const finalScores = [...activitySubmissions.map((record: any) => record.final_score), ...activityEvidence.map((record: any) => record.teacher_score)].map(scoreText).filter((score): score is number => score !== null);
    activitySheet.addRow([activity.id, formulaSafe(activity.title), formulaSafe(activity.phase || ""), formulaSafe(activity.type || ""), formulaSafe(activity.duration || ""), activity.status === "available" ? "Đang mở" : formulaSafe(activity.status || "Khóa"), activity.deadline ? new Date(activity.deadline) : null, activity.accepting_submissions === false ? "Đã đóng" : "Đang nhận", activitySubmissions.length, activityEvidence.length, activityQuizResults.length, finalScores.length ? finalScores.reduce((sum, score) => sum + score, 0) / finalScores.length : null]);
  });
  styleDataRows(activitySheet, [12], [7]);

  const gradingGuideByActivity = new Map(reportGradingGuides.map((guide: any) => [String(guide.activity_id), guide]));
  const rubricSheet = workbook.addWorksheet("Ma trận chấm điểm");
  styleSheet(rubricSheet, "Ma trận chấm điểm cá nhân và nhóm", "Nội dung ma trận đã lưu trong hệ thống; công thức được giữ nguyên dạng văn bản để cô có thể sửa và đối chiếu với file gốc.", ["Loại nhiệm vụ", "Mã", "Tên bài / nhiệm vụ", "Nội dung ma trận", "File gốc", "Tình trạng"], [18, 18, 40, 86, 36, 20]);
  reportActivities.forEach((activity: any) => {
    const guide: any = gradingGuideByActivity.get(String(activity.id));
    const rubric = guide?.grading_rubric || "";
    rubricSheet.addRow([
      "Cá nhân",
      formulaSafe(activity.id),
      formulaSafe(activity.title || `Hoạt động ${activity.id}`),
      rubric ? cellText(rubric, "Ma trận chấm điểm", activity.id, "Ma trận cá nhân") : "Chưa nhập ma trận",
      formulaSafe(guide?.rubric_document_name || ""),
      rubric ? "Đã có ma trận" : "Chưa nhập",
    ]);
  });
  reportGroupAssignments.forEach((assignment: any) => {
    const rubric = assignment.rubric || "";
    rubricSheet.addRow([
      "Nhóm",
      formulaSafe(assignment.id),
      formulaSafe(assignment.title || "Bài tập nhóm"),
      rubric ? cellText(rubric, "Ma trận chấm điểm", assignment.id, "Ma trận nhóm") : "Chưa nhập ma trận",
      formulaSafe(assignment.rubric_document_name || ""),
      rubric ? "Đã có ma trận" : "Chưa nhập",
    ]);
  });
  styleDataRows(rubricSheet);

  // Mục bổ sung: Bảng điểm tổng hợp theo từng học sinh × hoạt động.
  // Chưa làm = 0; đã làm nhưng chưa chấm để trống điểm (kèm trạng thái).
  const scoreByStudentActivity = new Map<string, { submitted: boolean; score: number | null }>();
  const recordScore = (studentId: unknown, activityId: unknown, score: number | null, done: boolean) => {
    if (!studentId || activityId === null || activityId === undefined) return;
    const key = `${String(studentId)}:${String(activityId)}`;
    const existing = scoreByStudentActivity.get(key) || { submitted: false, score: null };
    if (done) existing.submitted = true;
    if (score !== null) existing.score = score;
    scoreByStudentActivity.set(key, existing);
  };
  reportSubmissions.forEach((record: any) => recordScore(record.student_id, record.activity_id, scoreText(record.final_score), Boolean(record.submitted_at)));
  reportEvidence.forEach((record: any) => recordScore(record.student_id, record.activity_id, scoreText(record.teacher_score), Boolean(record.completed_at)));
  reportQuizResults.forEach((record: any) => {
    const quiz = Array.isArray(record.quizzes) ? record.quizzes[0] : record.quizzes;
    recordScore(record.student_id, quiz?.activity_id, scoreText(record.score), true);
  });

  const gradeSheet = workbook.addWorksheet("Bảng điểm tổng hợp");
  const gradeActivities = reportActivities.slice().sort((a: any, b: any) => Number(a.id) - Number(b.id));
  const gradeHeaders = ["STT", "Họ và tên", "Lớp", "Mã SV", ...gradeActivities.map((activity: any) => `${activity.id}. ${activity.title || ""}`.slice(0, 40)), "Tổng điểm", "Điểm TB", "Số bài đã làm", "Số bài chưa làm"];
  styleSheet(gradeSheet, "Bảng điểm tổng hợp theo học sinh", "Ô trống = chưa làm (tính 0 điểm). Điểm trong ngoặc là bài đã làm nhưng chưa chấm.", gradeHeaders, [6, 26, 12, 14, ...gradeActivities.map(() => 16), 12, 12, 14, 14]);
  const gradeStudents = reportStudents.slice().sort(sortVietnameseNames);
  gradeStudents.forEach((student: any, index: number) => {
    let total = 0;
    let graded = 0;
    let done = 0;
    const activityCells = gradeActivities.map((activity: any) => {
      const entry = scoreByStudentActivity.get(`${String(student.id)}:${String(activity.id)}`);
      if (entry?.score !== null && entry?.score !== undefined) { done += 1; graded += 1; total += entry.score; return entry.score; }
      if (entry?.submitted) { done += 1; return "Đã nộp"; }
      return 0;
    });
    const notDone = gradeActivities.length - done;
    const avg = graded ? Math.round((total / graded) * 100) / 100 : 0;
    gradeSheet.addRow([index + 1, formulaSafe(student.full_name || ""), formulaSafe(student.class_name || ""), formulaSafe(student.student_code || ""), ...activityCells, Math.round(total * 100) / 100, avg, done, notDone]);
  });
  styleDataRows(gradeSheet, [...gradeActivities.map((_a: any, i: number) => 5 + i), 5 + gradeActivities.length, 6 + gradeActivities.length], []);

  const progressByPair = new Map<string, any>();
  const addProgressRecord = (studentId: unknown, activityId: unknown, kind: "submission" | "evidence" | "quiz", record: any) => {
    if (!studentId || activityId === null || activityId === undefined) return;
    const key = `${String(studentId)}:${String(activityId)}`;
    const progress = progressByPair.get(key) || { studentId: String(studentId), activityId: String(activityId), submissions: 0, evidence: 0, quizzes: 0, officialScores: [], quizScores: [], aiScores: [], latest: 0 };
    progress[kind === "submission" ? "submissions" : kind === "evidence" ? "evidence" : "quizzes"] += 1;
    const official = kind === "evidence" ? record.teacher_score : kind === "quiz" ? null : record.final_score;
    const officialScore = scoreText(official);
    if (officialScore !== null) progress.officialScores.push(officialScore);
    const quizScore = kind === "quiz" ? scoreText(record.score) : null;
    if (quizScore !== null) progress.quizScores.push(quizScore);
    const aiScore = aiScoreText(record.ai_score);
    if (aiScore !== null) progress.aiScores.push(aiScore);
    const occurredAt = new Date(record.updated_at || record.submitted_at || record.completed_at || record.created_at || 0).getTime();
    if (Number.isFinite(occurredAt)) progress.latest = Math.max(progress.latest, occurredAt);
    progressByPair.set(key, progress);
  };
  reportSubmissions.forEach((record: any) => addProgressRecord(record.student_id, record.activity_id, "submission", record));
  reportEvidence.forEach((record: any) => addProgressRecord(record.student_id, record.activity_id, "evidence", record));
  reportQuizResults.forEach((record: any) => {
    const quiz = Array.isArray(record.quizzes) ? record.quizzes[0] : record.quizzes;
    addProgressRecord(record.student_id, quiz?.activity_id, "quiz", record);
  });
  const progressSheet = workbook.addWorksheet("Tiến độ học sinh");
  styleSheet(progressSheet, "Tiến độ học sinh theo bài", "Chỉ liệt kê cặp học sinh và bài có phát sinh dữ liệu; bài chưa có lượt làm vẫn được thống kê trong sheet Bài học.", ["Mã học sinh", "Học sinh", "Lớp", "Mã bài", "Tên bài", "Bài nộp", "Hồ sơ hoạt động", "Lượt trắc nghiệm", "Điểm GV TB", "Điểm quiz TB", "AI TB (tham khảo)", "Hoạt động gần nhất"], [38, 28, 16, 10, 42, 12, 17, 15, 14, 15, 17, 21]);
  [...progressByPair.values()].sort((a, b) => (studentById.get(a.studentId)?.full_name || "").localeCompare(studentById.get(b.studentId)?.full_name || "", "vi") || a.activityId.localeCompare(b.activityId, "vi", { numeric: true })).forEach((progress) => {
    const student: any = studentById.get(progress.studentId) || {};
    const officialAvg = progress.officialScores.length ? progress.officialScores.reduce((sum: number, score: number) => sum + score, 0) / progress.officialScores.length : null;
    const quizAvg = progress.quizScores.length ? progress.quizScores.reduce((sum: number, score: number) => sum + score, 0) / progress.quizScores.length : null;
    const aiAvg = progress.aiScores.length ? progress.aiScores.reduce((sum: number, score: number) => sum + score, 0) / progress.aiScores.length : null;
    progressSheet.addRow([formulaSafe(progress.studentId), formulaSafe(student.full_name || "Hồ sơ đã xóa"), formulaSafe(classNameOf(student)), Number(progress.activityId), formulaSafe(activityTitle(Number(progress.activityId))), progress.submissions, progress.evidence, progress.quizzes, officialAvg, quizAvg, aiAvg, progress.latest ? new Date(progress.latest) : null]);
  });
  styleDataRows(progressSheet, [9, 10, 11], [12]);

  const submissionSheet = workbook.addWorksheet("Bài nộp cá nhân");
  styleSheet(submissionSheet, "Bài nộp và chấm điểm", "Điểm giáo viên là điểm chính thức; điểm AI chỉ là gợi ý. Học sinh được ghép bằng mã hồ sơ, không ghép theo tên.", ["Mã bài nộp", "Mã học sinh", "Học sinh", "Lớp", "Mã bài", "Tên bài", "Điểm giáo viên", "Gợi ý AI", "Trạng thái", "Thời điểm nộp", "Bài làm", "Nhận xét AI", "Nhận xét GV", "Tệp / liên kết"], [38, 38, 26, 15, 10, 36, 16, 14, 30, 21, 52, 46, 46, 42]);
  reportSubmissions.forEach((submission: any) => {
    const student: any = studentById.get(String(submission.student_id)) || {};
    submissionSheet.addRow([formulaSafe(submission.id), formulaSafe(submission.student_id || ""), formulaSafe(student.full_name || submission.student_name), formulaSafe(classNameOf(student)), submission.activity_id, formulaSafe(activityTitle(submission.activity_id)), approvedScore(submission), aiScoreText(submission.ai_score), reviewStatus(submission), submission.submitted_at ? new Date(submission.submitted_at) : null, cellText(submission.answer_text || submission.answer || "", "Bài nộp cá nhân", submission.id, "Bài làm"), cellText(submission.ai_feedback || "", "Bài nộp cá nhân", submission.id, "Nhận xét AI"), cellText(submission.teacher_feedback || "", "Bài nộp cá nhân", submission.id, "Nhận xét giáo viên"), cellText(submission.file_url || "", "Bài nộp cá nhân", submission.id, "Tệp / liên kết")]);
  });
  styleDataRows(submissionSheet, [7, 8], [10]);

  const evidenceSheet = workbook.addWorksheet("Sổ tay hoạt động");
  styleSheet(evidenceSheet, "Hồ sơ hoạt động và thí nghiệm", "Nội dung evidence được giữ dưới dạng JSON để bảo toàn cấu trúc; điểm AI và điểm giáo viên nằm ở cột riêng.", ["Mã hồ sơ", "Mã học sinh", "Học sinh", "Lớp", "Mã bài", "Tên bài", "Hoàn thành lúc", "Điểm tự đánh giá", "Thang điểm", "Điểm AI", "Điểm giáo viên", "Trạng thái", "Nội dung / bằng chứng", "Nhận xét AI", "Nhận xét GV"], [38, 38, 26, 15, 10, 36, 21, 16, 13, 13, 16, 30, 54, 42, 42]);
  reportEvidence.forEach((record: any) => {
    const student: any = studentById.get(String(record.student_id)) || {};
    evidenceSheet.addRow([formulaSafe(record.id), formulaSafe(record.student_id), formulaSafe(student.full_name || "Hồ sơ đã xóa"), formulaSafe(classNameOf(student)), record.activity_id, formulaSafe(activityTitle(record.activity_id)), record.completed_at ? new Date(record.completed_at) : null, scoreText(record.score), scoreText(record.score_max), aiScoreText(record.ai_score), scoreText(record.teacher_score), reviewStatus(record, record.teacher_score), cellText(record.evidence, "Sổ tay hoạt động", record.id, "Nội dung / bằng chứng"), cellText(record.ai_feedback || "", "Sổ tay hoạt động", record.id, "Nhận xét AI"), cellText(record.teacher_feedback || "", "Sổ tay hoạt động", record.id, "Nhận xét giáo viên")]);
  });
  styleDataRows(evidenceSheet, [8, 9, 10, 11], [7]);

  const quizSheet = workbook.addWorksheet("Kết quả trắc nghiệm");
  styleSheet(quizSheet, "Kết quả trắc nghiệm", "Kết quả trắc nghiệm đã lưu; điểm là kết quả của bài quiz, không trộn vào điểm giáo viên ở báo cáo tổng quan.", ["Mã lượt làm", "Mã học sinh", "Học sinh", "Lớp", "Mã quiz", "Tên quiz", "Mã bài", "Tên bài", "Điểm quiz", "Thời gian làm", "Thời điểm làm"], [38, 38, 26, 15, 12, 38, 10, 38, 14, 16, 21]);
  reportQuizResults.forEach((record: any) => {
    const student: any = studentById.get(String(record.student_id)) || {};
    const quiz = Array.isArray(record.quizzes) ? record.quizzes[0] : record.quizzes;
    const timeSpent = Number(record.time_spent_seconds);
    const timeText = Number.isFinite(timeSpent) && timeSpent > 0 ? `${Math.floor(timeSpent / 60)} phút ${timeSpent % 60} giây` : "Chưa ghi";
    quizSheet.addRow([formulaSafe(record.id), formulaSafe(record.student_id), formulaSafe(student.full_name || "Hồ sơ đã xóa"), formulaSafe(classNameOf(student)), record.quiz_id, formulaSafe(quiz?.title || `Quiz ${record.quiz_id}`), quiz?.activity_id ?? null, quiz?.activity_id ? formulaSafe(activityTitle(quiz.activity_id)) : "Chưa gắn bài", scoreText(record.score), timeText, record.created_at ? new Date(record.created_at) : null]);
  });
  styleDataRows(quizSheet, [9], [11]);

  // Điểm trò chơi "Truy tìm phát biểu sai" (game_scores) — trước đây điểm này
  // không xuất hiện trong báo cáo nên giáo viên không đối chiếu được.
  const gameSheet = workbook.addWorksheet("Trò chơi phát biểu");
  styleSheet(gameSheet, "Trò chơi “Truy tìm phát biểu sai”", "Điểm do máy chủ ghi khi học sinh bấm “Kiểm tra”; mỗi học sinh giữ kết quả tốt nhất.", ["Mã bản ghi", "Mã học sinh", "Học sinh", "Lớp", "Câu đúng", "Số lần thử", "Điểm", "Hoàn thành lúc", "Cập nhật lúc"], [38, 38, 26, 15, 14, 14, 12, 21, 21]);
  reportGameScores.forEach((row: any) => {
    const student: any = studentById.get(String(row.student_id)) || {};
    gameSheet.addRow([
      formulaSafe(row.id),
      formulaSafe(row.student_id || ""),
      formulaSafe(student.full_name || "Hồ sơ đã xóa"),
      formulaSafe(classNameOf(student)),
      row.correct_count ?? null,
      row.attempt_count ?? null,
      scoreText(row.score),
      row.completed_at ? new Date(row.completed_at) : null,
      row.updated_at ? new Date(row.updated_at) : null,
    ]);
  });
  styleDataRows(gameSheet, [7], [8, 9]);


  const groupSheet = workbook.addWorksheet("Bài tập nhóm");
  styleSheet(groupSheet, "Bài tập nhóm", "Danh sách nhiệm vụ nhóm, lớp nhận bài, số nhóm, bài nộp và ma trận chấm.", ["Mã bài nhóm", "Tên bài tập nhóm", "Lớp nhận bài", "Hạn nộp", "Số nhóm", "Số bài nộp", "Điểm GV TB", "Trạng thái", "Mô tả", "Rubric", "Tên tệp rubric", "Đường dẫn tệp rubric"], [38, 32, 20, 21, 12, 14, 14, 15, 48, 48, 30, 52]);
  reportGroupAssignments.forEach((assignment: any) => {
    const assignmentSubmissions = groupSubmissionsByAssignment.get(String(assignment.id)) || [];
    const assignmentScores = assignmentSubmissions.map((submission: any) => submission.final_score).map(scoreText).filter((score): score is number => score !== null);
    groupSheet.addRow([formulaSafe(assignment.id), formulaSafe(assignment.title), formulaSafe(assignment.class_name || "Tất cả lớp"), assignment.deadline ? new Date(assignment.deadline) : null, groupCounts.get(String(assignment.id)) || 0, assignmentSubmissions.length, assignmentScores.length ? assignmentScores.reduce((sum, score) => sum + score, 0) / assignmentScores.length : null, assignmentSubmissions.length ? "Có bài nộp" : "Chưa nộp", cellText(assignment.description || "", "Bài tập nhóm", assignment.id, "Mô tả"), cellText(assignment.rubric || "", "Bài tập nhóm", assignment.id, "Rubric"), formulaSafe(assignment.rubric_document_name || ""), formulaSafe(assignment.rubric_document_path || "")]);
  });
  styleDataRows(groupSheet, [7], [4]);

  const groupsSheet = workbook.addWorksheet("Phân nhóm");
  styleSheet(groupsSheet, "Danh sách nhóm và thành viên", "Mỗi thành viên có một dòng; nhóm trống thành viên vẫn xuất hiện để giáo viên rà soát.", ["Mã bài nhóm", "Bài tập", "Mã nhóm", "Số nhóm", "Tên nhóm", "Mã học sinh", "Học sinh", "Lớp", "Số thành viên"], [38, 32, 38, 12, 28, 38, 28, 16, 14]);
  reportGroups.forEach((group: any) => {
    const assignment: any = groupAssignmentById.get(String(group.assignment_id));
    const members = Array.isArray(group.group_assignment_members) ? group.group_assignment_members : [];
    if (!members.length) groupsSheet.addRow([formulaSafe(group.assignment_id), formulaSafe(assignment?.title || "Bài tập đã xóa"), formulaSafe(group.id), group.group_number, formulaSafe(group.group_name || ""), "", "Chưa phân học sinh", "", 0]);
    members.forEach((member: any) => {
      const student = Array.isArray(member.students) ? member.students[0] : member.students;
      groupsSheet.addRow([formulaSafe(group.assignment_id), formulaSafe(assignment?.title || "Bài tập đã xóa"), formulaSafe(group.id), group.group_number, formulaSafe(group.group_name || ""), formulaSafe(member.student_id), formulaSafe(student?.full_name || "Hồ sơ đã xóa"), formulaSafe(classNameOf(student || {})), members.length]);
    });
  });
  styleDataRows(groupsSheet);

  const groupSubmissionSheet = workbook.addWorksheet("Bài nộp nhóm");
  styleSheet(groupSubmissionSheet, "Bài nộp nhóm và chấm điểm", "Điểm tổng kết chỉ dùng điểm giáo viên; điểm gợi ý AI được lưu riêng.", ["Mã bài nộp", "Mã nhiệm vụ", "Tên nhiệm vụ", "Mã nhóm", "Tên nhóm", "Điểm giáo viên", "Gợi ý AI", "Trạng thái", "Thời điểm nộp", "Bài làm", "Nhận xét AI", "Nhận xét GV", "Tệp / liên kết"], [38, 38, 32, 38, 28, 16, 14, 30, 21, 52, 44, 44, 42]);
  reportGroupSubmissions.forEach((submission: any) => {
    const group: any = groupsById.get(String(submission.group_id));
    const assignment: any = groupAssignmentById.get(String(submission.assignment_id));
    groupSubmissionSheet.addRow([formulaSafe(submission.id), formulaSafe(submission.assignment_id), formulaSafe(assignment?.title || "Bài tập đã xóa"), formulaSafe(submission.group_id || ""), formulaSafe(group?.group_name || submission.group_name || ""), approvedScore(submission), aiScoreText(submission.ai_score), reviewStatus(submission), submission.submitted_at ? new Date(submission.submitted_at) : null, cellText(submission.answer || "", "Bài nộp nhóm", submission.id, "Bài làm"), cellText(submission.ai_feedback || "", "Bài nộp nhóm", submission.id, "Nhận xét AI"), cellText(submission.teacher_feedback || "", "Bài nộp nhóm", submission.id, "Nhận xét giáo viên"), cellText(submission.file_url || "", "Bài nộp nhóm", submission.id, "Tệp / liên kết")]);
  });
  styleDataRows(groupSubmissionSheet, [6, 7], [9]);

  const groupProgressSheet = workbook.addWorksheet("Tiến độ nhóm theo HS");
  styleSheet(groupProgressSheet, "Tiến độ nhóm theo học sinh", "Mỗi bài nộp nhóm được gắn với từng thành viên qua group_id và student_id; không suy đoán người nộp từ tên.", ["Mã bài nộp", "Mã nhiệm vụ", "Tên nhiệm vụ", "Mã nhóm", "Tên nhóm", "Mã học sinh", "Học sinh", "Lớp", "Điểm giáo viên", "Gợi ý AI", "Trạng thái", "Thời điểm nộp", "Tệp / liên kết"], [38, 38, 32, 38, 28, 38, 28, 16, 16, 14, 30, 21, 42]);
  reportGroupSubmissions.forEach((submission: any) => {
    const group: any = groupsById.get(String(submission.group_id));
    const assignment: any = groupAssignmentById.get(String(submission.assignment_id));
    const members = Array.isArray(group?.group_assignment_members) ? group.group_assignment_members : [];
    if (members.length === 0) {
      groupProgressSheet.addRow([formulaSafe(submission.id), formulaSafe(submission.assignment_id), formulaSafe(assignment?.title || "Bài tập đã xóa"), formulaSafe(submission.group_id || ""), formulaSafe(group?.group_name || submission.group_name || ""), "", "Chưa gắn học sinh", "", approvedScore(submission), aiScoreText(submission.ai_score), reviewStatus(submission), submission.submitted_at ? new Date(submission.submitted_at) : null, cellText(submission.file_url || "", "Bài nộp nhóm", submission.id, "Tệp / liên kết")]);
    }
    members.forEach((member: any) => {
      const student: any = studentById.get(String(member.student_id)) || {};
      groupProgressSheet.addRow([formulaSafe(submission.id), formulaSafe(submission.assignment_id), formulaSafe(assignment?.title || "Bài tập đã xóa"), formulaSafe(submission.group_id || ""), formulaSafe(group?.group_name || submission.group_name || ""), formulaSafe(member.student_id), formulaSafe(student.full_name || "Hồ sơ đã xóa"), formulaSafe(classNameOf(student)), approvedScore(submission), aiScoreText(submission.ai_score), reviewStatus(submission), submission.submitted_at ? new Date(submission.submitted_at) : null, cellText(submission.file_url || "", "Bài nộp nhóm", submission.id, "Tệp / liên kết")]);
    });
  });
  styleDataRows(groupProgressSheet, [9, 10], [12]);

  summary.getCell("A17").value = "Phần nội dung dài";
  summary.getCell("B17").value = longContentChunks.length;
  summary.getCell("C17").value = longContentChunks.length ? "Nội dung vượt giới hạn ô Excel được tách nguyên văn trong sheet Nội dung dài." : "Không có ô nào vượt giới hạn hiển thị.";
  summary.getRow(17).eachCell((cell) => {
    cell.font = { name: "Aptos", size: 10, color: { argb: "0F172A" } };
    cell.alignment = { vertical: "top", wrapText: true };
    cell.border = { bottom: { style: "hair", color: { argb: "CBD5E1" } } };
  });

  if (longContentChunks.length) {
    const longTextSheet = workbook.addWorksheet("Nội dung dài");
    styleSheet(longTextSheet, "Nội dung dài được tách nguyên văn", "Các phần ghép theo Mã bản ghi + Trường + Phần; thứ tự tăng dần để khôi phục nguyên văn.", ["Sheet nguồn", "Mã bản ghi", "Trường", "Phần", "Tổng phần", "Nội dung nguyên văn"], [24, 38, 26, 12, 14, 100]);
    longContentChunks.forEach((chunk) => longTextSheet.addRow([formulaSafe(chunk.source), formulaSafe(chunk.recordId), formulaSafe(chunk.field), chunk.part, chunk.total, formulaSafe(chunk.content)]));
    styleDataRows(longTextSheet);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer as ArrayBufferLike);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  const anchorName = `bao-cao-lop-vatly11-${generatedAt.toISOString().slice(0, 10)}.xlsx`; anchor.download = anchorName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { fileName: anchorName, sheetCount: workbook.worksheets.length, rowCount: workbook.worksheets.reduce((total, sheet) => total + sheet.rowCount, 0) };
}
