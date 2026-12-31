"use client";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ExcelJS from "exceljs";
import { notify, confirmAction } from "@/lib/notify";
import { renameGroupInSubmissions } from "@/lib/group-submissions.mjs";
import { exportClassReport } from "@/lib/teacher/export-class-report";
import {
  LogOut, Home, Video, Users, FileText, Bot, Upload, Archive, RotateCcw,
  Send, Calendar, Download, CheckCircle, Trash2, ArrowLeft, Search,
  Save, X, Plus, Clock, Layers, BookOpen, Shuffle, RefreshCw, Camera,
  Sparkles, CheckSquare, Square, Merge, AlertTriangle, ExternalLink,
  ChevronRight, LayoutDashboard, PlusCircle, BarChart3, TrendingUp,
  BrainCircuit, Award, Lightbulb, AlertCircle, FileSpreadsheet, ClipboardList, FolderOpen, Menu, HelpCircle, UploadCloud, Pencil, Undo, KeyRound
} from "lucide-react";
import { QUESTION_TOPICS, QUESTION_STATUS_IDS } from "@/lib/student-questions.mjs";
import TeacherHome from "@/components/TeacherHome";
import TeacherQuickGradingBoard from "@/components/teacher/TeacherQuickGradingBoard";
import CurriculumManager from "@/components/CurriculumManager";
import ResourceLibrary from "@/components/ResourceLibrary";
import ActivityEvidencePanel from "@/components/ActivityEvidencePanel";
import CapacitanceLabSettings from "@/components/CapacitanceLabSettings";
import RubricEditor from "@/components/RubricEditor";
import MathText from "@/components/MathText";
import QuizQuestionEditor from "@/components/QuizQuestionEditor";
import TeacherSidebar from "@/components/teacher/TeacherSidebar";
import ClassCatalog, { type ClassItem } from "@/components/teacher/ClassCatalog";
import StudentProgressChart from "@/components/teacher/StudentProgressChart";
import TeacherRegradeTab from "@/components/teacher/TeacherRegradeTab";
import TeacherOcrTab from "@/components/teacher/TeacherOcrTab";
import TeacherCreateActivityTab from "@/components/teacher/TeacherCreateActivityTab";
import TeacherAnalyticsTab from "@/components/teacher/TeacherAnalyticsTab";
import ScoreHeatmap from "@/components/teacher/ScoreHeatmap";
import TeacherQuestionsTab from "@/components/teacher/TeacherQuestionsTab";
import TeacherGradingTab from "@/components/teacher/TeacherGradingTab";
import TeacherAccountTab from "@/components/teacher/TeacherAccountTab";
import TeacherAccountsManager from "@/components/teacher/TeacherAccountsManager";
import TeacherTrashTab from "@/components/teacher/TeacherTrashTab";
import TeacherQuizzesTab from "@/components/teacher/TeacherQuizzesTab";
import QuestionCard from "@/components/TeacherQuestionCard";
import { formatVietnameseName, getFirstName, sortVietnameseNames, isHeaderOrInvalidCell, containsDigit, hasInvalidNameCharacters } from "@/lib/vietnameseName";
import { ACTIVITIES } from "@/lib/data/activities";
import { extractStudentNamesFromText, extractStudentRowsFromText } from "@/lib/student-import.mjs";
import { filterStudentRoster, getStudentClassNames, hasStudentInClass } from "@/lib/student-roster.mjs";
import { extractRubricFile } from "@/lib/rubric-import.mjs";
import { loadBoundedZip } from "@/lib/zip-limits.mjs";

const privateFileHref = (value: string) => value.startsWith("http") ? value : `/api/files?bucket=${value.startsWith("chat/") || value.startsWith("submissions/") || value.startsWith("group-submissions/") || value.startsWith("group-rubrics/") ? "class-work" : "videos"}&path=${encodeURIComponent(value)}`;
const rubricUploadMimeType = (file: File) => {
  const extension = file.name.split(".").pop()?.toLocaleLowerCase() || "";
  const allowed: Record<string, string> = {
    txt: "text/plain", md: "text/plain", csv: "text/csv", pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  };
  return allowed[extension] || "application/octet-stream";
};
const isMissingStudentSchemaField = (error: { code?: string } | null) => error?.code === "42703" || error?.code === "PGRST204";

const loadTeacherStudentRoster = async () => {
  const completeRoster = await supabase.from("students")
    .select("id,full_name,class_name,auth_user_id,login_email,username,birth_date,is_active,student_code,password_changed,last_seen_at").order("full_name").limit(1000);
  if (!completeRoster.error) {
    return { ...completeRoster, accountFieldsReady: true, accountSchemaMissing: false, archiveSchemaMissing: false };
  }
  if (!isMissingStudentSchemaField(completeRoster.error)) {
    return { ...completeRoster, accountFieldsReady: false, accountSchemaMissing: false, archiveSchemaMissing: false };
  }

  const accountRoster = await supabase.from("students")
    .select("id,full_name,class_name,auth_user_id,login_email,username,birth_date").order("full_name").limit(1000);
  if (!accountRoster.error) {
    return {
      ...accountRoster,
      data: (accountRoster.data || []).map((student) => ({ ...student, is_active: true, student_code: null, password_changed: false, last_seen_at: null })),
      accountFieldsReady: true,
      accountSchemaMissing: false,
      archiveSchemaMissing: true,
    };
  }
  if (!isMissingStudentSchemaField(accountRoster.error)) {
    return { ...accountRoster, accountFieldsReady: false, accountSchemaMissing: false, archiveSchemaMissing: true };
  }

  const archiveRoster = await supabase.from("students")
    .select("id,full_name,class_name,is_active").order("full_name").limit(1000);
  if (!archiveRoster.error) {
    return { ...archiveRoster, accountFieldsReady: false, accountSchemaMissing: true, archiveSchemaMissing: false };
  }
  if (!isMissingStudentSchemaField(archiveRoster.error)) {
    return { ...archiveRoster, accountFieldsReady: false, accountSchemaMissing: true, archiveSchemaMissing: false };
  }

  const legacyRoster = await supabase.from("students").select("id,full_name,class_name").order("full_name").limit(1000);
  return {
    ...legacyRoster,
    data: (legacyRoster.data || []).map((student) => ({ ...student, is_active: true })),
    accountFieldsReady: false,
    accountSchemaMissing: true,
    archiveSchemaMissing: true,
  };
};

type GradingGuide = {
  activity_id: number;
  model_answer: string | null;
  grading_rubric: string | null;
  rubric_document_path?: string | null;
  rubric_document_name?: string | null;
};

/**
 * The dashboard can be deployed a few minutes before a SQL migration is run.
 * Read the legacy guide shape during that window instead of breaking the whole
 * teacher screen; file import is then explicitly held until migration 027 is on.
 */
const loadTeacherGradingGuides = async (): Promise<{ data: GradingGuide[]; documentFieldsReady: boolean }> => {
  const extended = await supabase
    .from("activity_grading_guides")
    .select("activity_id,model_answer,grading_rubric,rubric_document_path,rubric_document_name");
  if (!extended.error) {
    return { data: (extended.data || []) as GradingGuide[], documentFieldsReady: true };
  }

  if (extended.error.code !== "42703" && extended.error.code !== "PGRST204") {
    console.warn("Không tải được ma trận chấm điểm:", extended.error.message);
    return { data: [], documentFieldsReady: false };
  }

  const legacy = await supabase
    .from("activity_grading_guides")
    .select("activity_id,model_answer,grading_rubric");
  if (legacy.error) {
    console.warn("Không tải được ma trận chấm điểm cũ:", legacy.error.message);
    return { data: [], documentFieldsReady: false };
  }
  return { data: (legacy.data || []) as GradingGuide[], documentFieldsReady: false };
};

export default function GiaoVienPage({ previewMode = false }: { previewMode?: boolean }) {
  const router = useRouter();
  const [teacherProfile, setTeacherProfile] = useState<{ fullName: string; email: string }>({ fullName: "Giáo viên", email: "" });
  useEffect(() => {
    if (previewMode) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;
        const metaName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
        const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
        const fullName = (profile?.full_name || metaName || "Giáo viên").trim() || "Giáo viên";
        if (!cancelled) setTeacherProfile({ fullName, email: user.email || "" });
      } catch { /* giữ mặc định */ }
    })();
    return () => { cancelled = true; };
  }, [previewMode]);
  const [activeTab, setActiveTab] = useState("home");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navigateToTab = (tab: string) => { setActiveTab(tab); setMobileNavOpen(false); };
  const [activities, setActivities] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const activeStudents = students.filter((student) => student.is_active !== false);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [activityEvidence, setActivityEvidence] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [quizSubmissions, setQuizSubmissions] = useState<any[]>([]);
  const [studentQuestions, setStudentQuestions] = useState<any[]>([]);
  const [questionLoading, setQuestionLoading] = useState(false);
  const [questionSaving, setQuestionSaving] = useState<string | null>(null);
  const [questionFilter, setQuestionFilter] = useState<string>("all");
  const pendingQuestionCount = studentQuestions.filter((q) => q.status === "unanswered").length;
  const questionTopicLabel = (id: string) => QUESTION_TOPICS.find((t: { id: string; label: string }) => t.id === id)?.label || id;
  const questionStatusLabel = (id: string) => (id === "resolved" ? "Đã giải quyết" : id === "answered" ? "Đã trả lời" : "Chưa trả lời");

  // Helpers
  const getAvatar = (name: string) => (name ? name.split(' ').pop()?.charAt(0).toUpperCase() || "?" : "?");
  const formatTime = (isoString: string | null | undefined) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + " - " + d.toLocaleDateString('vi-VN');
  };

  // Chat

  // Chấm điểm cá nhân
  const [selectedGradingAct, setSelectedGradingAct] = useState<any>(null);
  const [rubricText, setRubricText] = useState("");
  const [rubricFileName, setRubricFileName] = useState("");
  const [rubricFile, setRubricFile] = useState<File | null>(null);
  const [rubricImportError, setRubricImportError] = useState("");
  const [rubricCleared, setRubricCleared] = useState(false);
  const [isImportingRubric, setIsImportingRubric] = useState(false);
  const [isSavingRubric, setIsSavingRubric] = useState(false);
  const [rubricDocumentSchemaReady, setRubricDocumentSchemaReady] = useState(previewMode);
  const [gradingId, setGradingId] = useState<string | null>(null);

  // Quản lý & Gộp bài tập cá nhân
  const [expandedAct, setExpandedAct] = useState<number | null>(null);
  const [uploadingDocumentActivityId, setUploadingDocumentActivityId] = useState<number | null>(null);
  const [selectedActsToMerge, setSelectedActsToMerge] = useState<number[]>([]);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeTitle, setMergeTitle] = useState("");
  const [mergeDesc, setMergeDesc] = useState("");

  // Tạo bài tập mới
  const [newActTitle, setNewActTitle] = useState("");
  const [newActDesc, setNewActDesc] = useState("");
  const [newActVideo, setNewActVideo] = useState("");
  const [newActDeadline, setNewActDeadline] = useState("");
  const [newActRubric, setNewActRubric] = useState("");
  const [newActRubricFile, setNewActRubricFile] = useState<File | null>(null);
  const [newActRubricFileName, setNewActRubricFileName] = useState("");
  const [newActRubricImportError, setNewActRubricImportError] = useState("");
  const [isImportingNewActRubric, setIsImportingNewActRubric] = useState(false);
  const [editRubricText, setEditRubricText] = useState("");
  const [editRubricFile, setEditRubricFile] = useState<File | null>(null);
  const [editRubricFileName, setEditRubricFileName] = useState("");
  const [editRubricImportError, setEditRubricImportError] = useState("");
  const [editRubricCleared, setEditRubricCleared] = useState(false);
  const [isImportingEditRubric, setIsImportingEditRubric] = useState(false);
  const [savingActivityId, setSavingActivityId] = useState<number | null>(null);
  const [newActFile, setNewActFile] = useState<File | null>(null);
  const [isCreatingAct, setIsCreatingAct] = useState(false);
  const [newActCourseId, setNewActCourseId] = useState("");
  const [newActChapterId, setNewActChapterId] = useState("");
  const [newActPhase, setNewActPhase] = useState("Trước lớp");
  const [newActType, setNewActType] = useState("Bài tập");
  const [newActDuration, setNewActDuration] = useState("");
  const [newActAcceptingSubmissions, setNewActAcceptingSubmissions] = useState(true);
  const [curriculumCourses, setCurriculumCourses] = useState<any[]>([]);
  const [curriculumChapters, setCurriculumChapters] = useState<any[]>([]);

  // Sinh viên
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentBirthDate, setNewStudentBirthDate] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [studentClassName, setStudentClassName] = useState("");
  const [studentClassFilter, setStudentClassFilter] = useState("");
  const [studentArchiveBusyId, setStudentArchiveBusyId] = useState<string | null>(null);
  const [importPreviewNames, setImportPreviewNames] = useState<string[]>([]);
const [importPreviewCodes, setImportPreviewCodes] = useState<string[]>([]);
  const [showImportModal, setShowImportModal] = useState(false);
  const [pasteNamesText, setPasteNamesText] = useState("");
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [isSavingStudents, setIsSavingStudents] = useState(false);
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [accountStudent, setAccountStudent] = useState<any>(null);
  const [detailStudent, setDetailStudent] = useState<any>(null);
  const [studentAccountCredentials, setStudentAccountCredentials] = useState<Array<{ username: string; password: string; studentName: string }> | null>(null);
  const [studentAccountError, setStudentAccountError] = useState("");
  const [studentAccountNotice, setStudentAccountNotice] = useState("");
  const [isCreatingStudentAccount, setIsCreatingStudentAccount] = useState(false);
  const [canProvisionStudentAccounts, setCanProvisionStudentAccounts] = useState(false);
  const [studentAccountSchemaMissing, setStudentAccountSchemaMissing] = useState(false);
  const [studentArchiveSchemaMissing, setStudentArchiveSchemaMissing] = useState(false);

  // Quản lý bài tập nhóm
  const [groupAssignments, setGroupAssignments] = useState<any[]>([]);
  const [expandedGroupAct, setExpandedGroupAct] = useState<string | null>(null);
  const [regroupingAssignmentId, setRegroupingAssignmentId] = useState<string | null>(null);
  const [newGroupTitle, setNewGroupTitle] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGroupTheory, setNewGroupTheory] = useState("");
  const [newGroupTheoryFile, setNewGroupTheoryFile] = useState<File | null>(null);
  const [newGroupDeadline, setNewGroupDeadline] = useState("");
  const [newGroupDocUrl, setNewGroupDocUrl] = useState("");
  const [newGroupRubric, setNewGroupRubric] = useState("");
  const [newGroupClassName, setNewGroupClassName] = useState("__choose__");
  const [numGroups, setNumGroups] = useState(4);
  const [maxStudentsPerGroup, setMaxStudentsPerGroup] = useState(6);
  const [currentGroupMembers, setCurrentGroupMembers] = useState<any[]>([]);
  const [groupDetailsError, setGroupDetailsError] = useState("");
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupRubricText, setGroupRubricText] = useState("");
  const [groupRubricFile, setGroupRubricFile] = useState<File | null>(null);
  const [groupRubricFileName, setGroupRubricFileName] = useState("");
  const [groupRubricImportError, setGroupRubricImportError] = useState("");
  const [isImportingGroupRubric, setIsImportingGroupRubric] = useState(false);
  const [groupRubricDocumentSchemaReady, setGroupRubricDocumentSchemaReady] = useState(false);
  const [groupRubricAssignmentId, setGroupRubricAssignmentId] = useState<string | null>(null);
  const [loadingGroupDetailsId, setLoadingGroupDetailsId] = useState<string | null>(null);
  const groupDetailsRequestRef = useRef(0);
  const previewGroupSequence = useRef(0);
  const [savingGroupRubricId, setSavingGroupRubricId] = useState<string | null>(null);
  const [groupSubmissions, setGroupSubmissions] = useState<any[]>([]);

  // OCR chấm ảnh & Lưu DB
  const [ocrText, setOcrText] = useState("");
  const [ocrRubric, setOcrRubric] = useState("");
  const [ocrStudentName, setOcrStudentName] = useState("");
  const [ocrActivityId, setOcrActivityId] = useState<number>(1);
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [ocrRubricFileName, setOcrRubricFileName] = useState("");
  const [ocrAnswerFileName, setOcrAnswerFileName] = useState("");
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [isSavingOcr, setIsSavingOcr] = useState(false);

  // Tạo trắc nghiệm & AI Generate Quiz
  const [quizTitle, setQuizTitle] = useState("");
  const [quizActivity, setQuizActivity] = useState(1);
  const [quizTime, setQuizTime] = useState(15);
  const [newQs, setNewQs] = useState([{ question: "", image_url: "", options: ["", "", "", ""], correct_option: 0, explanation: "" }]);
  const [aiQuizTopic, setAiQuizTopic] = useState("Đặc tính của tụ điện, công thức điện dung và năng lượng");
  const [aiQuizTheory, setAiQuizTheory] = useState("");
  const [aiQuizDifficulty, setAiQuizDifficulty] = useState("Trung bình");
  const [aiQuizCount, setAiQuizCount] = useState(4);
  const [aiQuizFile, setAiQuizFile] = useState<File | null>(null);
  const [isGeneratingGroupAI, setIsGeneratingGroupAI] = useState(false);
  // Quản lý sửa/xóa/hoàn tác bài trắc nghiệm và bài tập nhóm.
  const [editingQuiz, setEditingQuiz] = useState<any>(null);
  const [isSavingQuizEdit, setIsSavingQuizEdit] = useState(false);
  const [editingGroup, setEditingGroup] = useState<any>(null);
  const [isSavingGroupEdit, setIsSavingGroupEdit] = useState(false);
  const [undoBanner, setUndoBanner] = useState<{ kind: "quiz" | "group"; label: string; payload: any } | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [trashQuizzes, setTrashQuizzes] = useState<any[]>([]);
  const [trashGroups, setTrashGroups] = useState<any[]>([]);
  const [isLoadingTrash, setIsLoadingTrash] = useState(false);
  // Đổi mật khẩu tài khoản giáo viên
  // Danh mục lớp học (lớp -> học sinh)
  const [classCatalog, setClassCatalog] = useState<ClassItem[]>([]);
  const [classCatalogLoading, setClassCatalogLoading] = useState(false);
  const [classCatalogError, setClassCatalogError] = useState("");
  const [activeClassName, setActiveClassName] = useState<string | null>(null);
  // Lưu mật khẩu tạm theo student_id để xuất Excel (chỉ tồn tại trong phiên, không lưu DB).
  const [studentPasswordMap, setStudentPasswordMap] = useState<Record<string, string>>({});
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [showQuizMathPreview, setShowQuizMathPreview] = useState(true);

  // AI Analytics & Báo cáo phổ điểm
  const [analyticsReport, setAnalyticsReport] = useState<any>(null);
  const [isAnalyzingClass, setIsAnalyzingClass] = useState(false);
  const [isExportingReport, setIsExportingReport] = useState(false);
  const [reportClassFilter, setReportClassFilter] = useState("");
  const [reportExportError, setReportExportError] = useState("");
  const [reportExportSuccess, setReportExportSuccess] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");
  const [dataLoadIssues, setDataLoadIssues] = useState<string[]>([]);
  const readRubricFile = (file: File) => extractRubricFile(file, previewMode ? async () => {
    setPreviewNotice(`OCR đang mô phỏng cho “${file.name}”; ảnh không được gửi tới Gemini trong chế độ xem tự do.`);
    return `[OCR mô phỏng cho ${file.name}. Nội dung thật sẽ được nhận dạng trong phiên giáo viên.]`;
  } : undefined);

  const fetchData = useCallback(async () => {
    if (previewMode) {
      setDataLoadIssues([]);
      setCanProvisionStudentAccounts(false);
      setStudentAccountSchemaMissing(false);
      setStudentArchiveSchemaMissing(false);
      setActivities(ACTIVITIES);
      // Chế độ xem thử không còn dùng dữ liệu mẫu có tên lớp cụ thể (11A1/11A2)
      // để tránh nhầm lẫn với dữ liệu thật của cô.
      setStudents([]);
      setSubmissions([]);
      setQuizzes([]);
      setGroupAssignments([]);
      setGroupSubmissions([]);
      setRubricDocumentSchemaReady(true);
      setCurriculumCourses([{ id: "preview-course-tu-dien", title: "Vật lí", subject: "Vật lí", grade_level: 11 }]);
      setCurriculumChapters([{ id: "preview-chapter-tu-dien", course_id: "preview-course-tu-dien", title: "Chuyên đề Tụ điện" }]);
      return;
    }
    try {
      const [
        { data: acts, error: activitiesError },
        { data: studs, error: studentsError, accountFieldsReady, accountSchemaMissing, archiveSchemaMissing },
        { data: subs, error: submissionsError },
        { data: qzs, error: quizzesError },
        { data: gActs, error: groupAssignmentsError },
        { data: gSubs, error: groupSubmissionsError },
        guideResult,
        { data: courseRows, error: coursesError },
        { data: chapterRows, error: chaptersError },
      ] = await Promise.all([
        supabase.from('activities').select('*').order('id').limit(300),
        loadTeacherStudentRoster(),
        supabase.from('submissions').select('*').order('submitted_at', { ascending: false }).limit(300),
        supabase.from('quizzes').select('*').order('id').limit(300),
        supabase.from('group_assignments').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('group_submissions').select('*').order('submitted_at', { ascending: false }).limit(300),
        loadTeacherGradingGuides(),
        supabase.from('courses').select('id,title,subject,grade_level').order('grade_level').order('title').limit(200),
        supabase.from('chapters').select('id,course_id,title').order('created_at').limit(500),
      ]);

      const failedSections: string[] = [];
      if (activitiesError) failedSections.push("bài học");
      if (studentsError) failedSections.push("danh sách học sinh");
      if (submissionsError) failedSections.push("bài nộp");
      if (quizzesError) failedSections.push("bộ câu hỏi");
      if (groupAssignmentsError) failedSections.push("bài tập nhóm");
      if (groupSubmissionsError) failedSections.push("bài nộp nhóm");
      if (coursesError) failedSections.push("môn học");
      if (chaptersError) failedSections.push("chương học");
      setDataLoadIssues(failedSections);

      setCanProvisionStudentAccounts(accountFieldsReady === true);
      setStudentAccountSchemaMissing(accountSchemaMissing === true);
      setStudentArchiveSchemaMissing(archiveSchemaMissing === true);
      setRubricDocumentSchemaReady(guideResult.documentFieldsReady);

      if (acts) {
        const guidesByActivity = new Map(guideResult.data.map((guide) => [guide.activity_id, guide]));
        const activitiesWithGuides = acts.map((activity) => ({ ...activity, ...(guidesByActivity.get(activity.id) || {}) }));
        setActivities(activitiesWithGuides);
        if (!selectedGradingAct && activitiesWithGuides.length > 0) {
          setSelectedGradingAct(activitiesWithGuides[0]);
          setRubricText(activitiesWithGuides[0].grading_rubric || "");
        }
      }
      if (studs) {
        const sortedStuds = [...studs].filter((student) => student && student.id && student.full_name).sort(sortVietnameseNames);
        setStudents(sortedStuds);
      }
      if (subs) setSubmissions(subs);
      if (qzs) setQuizzes(qzs.filter((quiz: any) => !quiz.archived_at));
      const { data: quizSubs } = await supabase.from("quiz_submissions").select("id,quiz_id,student_id,score,created_at,time_spent_seconds,students(full_name,class_name)").order("created_at", { ascending: false }).limit(2000);
      if (quizSubs) setQuizSubmissions(quizSubs);
      const { data: evidenceRows } = await supabase.from("activity_evidence").select("id,student_id,activity_id,score,score_max,completed_at,teacher_score,teacher_feedback,graded_at,updated_at,ai_score,ai_feedback").order("updated_at", { ascending: false }).limit(3000);
      if (evidenceRows) setActivityEvidence(evidenceRows);
      if (gActs) setGroupAssignments(gActs.filter((assignment: any) => !assignment.archived_at));
      if (gSubs) setGroupSubmissions(gSubs);
      if (courseRows) setCurriculumCourses(courseRows);
      if (chapterRows) setCurriculumChapters(chapterRows);
    } catch (err) {
      console.warn("Lỗi tải dữ liệu giáo viên:", err);
      setDataLoadIssues(["kết nối Supabase"]);
    }
  }, [previewMode, selectedGradingAct]);

  const loadStudentQuestions = async () => {
    if (previewMode) {
      setStudentQuestions([]);
      return;
    }
    setQuestionLoading(true);
    try {
      const response = await fetch("/api/student-questions", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      setStudentQuestions(Array.isArray(result.questions) ? result.questions : []);
    } catch {
      // Không chặn bảng điều khiển nếu route hỏi đáp tạm lỗi.
    } finally {
      setQuestionLoading(false);
    }
  };

  const respondToQuestion = async (questionId: string, response: string, nextStatus: string) => {
    if (previewMode) {
      setStudentQuestions((current) => current.map((q) => q.id === questionId ? { ...q, teacher_response: response, status: nextStatus } : q));
      return;
    }
    setQuestionSaving(questionId);
    try {
      const payload: Record<string, string> = { status: nextStatus };
      if (response.trim()) payload.teacher_response = response;
      const res = await fetch(`/api/student-questions/${questionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Không lưu được phản hồi.");
      await loadStudentQuestions();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không lưu được phản hồi.");
    } finally {
      setQuestionSaving(null);
    }
  };

  // 4.7 Gợi ý AI: chỉ giáo viên gọi; kết quả chỉ điền vào ô phản hồi để giáo viên
  // kiểm tra và chỉnh sửa trước khi gửi phản hồi chính thức.
  const suggestQuestionAnswer = async (questionId: string): Promise<string | null> => {
    const question = studentQuestions.find((item) => item.id === questionId);
    if (!question) return null;
    if (previewMode) return "Gợi ý mẫu: hãy xem lại phần kiến thức liên quan rồi trả lời lại em.";
    try {
      const res = await fetch("/api/student-questions/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.content, topic: questionTopicLabel(question.topic) }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Không đề xuất được câu trả lời.");
      return result.suggestion || null;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không đề xuất được câu trả lời.");
      return null;
    }
  };

  useEffect(() => {
    if (previewMode) { void fetchData(); return; }
    void fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData, previewMode]);

  // Tải danh mục lớp chỉ khi giáo viên mở tab "Danh sách sinh viên" (giảm gọi API,
  // tránh chạm rate-limit và tránh tải lại không cần thiết).
  useEffect(() => {
    if (activeTab === "students" && !previewMode) void loadClassCatalog();
    // loadClassCatalog là hàm khai báo trong component (tạo lại mỗi render): thêm vào
    // dependencies sẽ gọi API liên tục mỗi render và chạm rate-limit. Chỉ chạy khi đổi tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, previewMode]);

  // Tự động tải dữ liệu thùng rác khi chuyển sang tab
  useEffect(() => {
    if (activeTab === "trash") void openTrash();
    // openTrash tạo lại mỗi render; chỉ tải thùng rác khi thực sự mở tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    void loadStudentQuestions();
    if (previewMode) return;
    const timer = window.setInterval(() => void loadStudentQuestions(), 45000);
    return () => window.clearInterval(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode]);

  const handleLogout = async () => {
    if (previewMode) { router.push("/"); return; }
    localStorage.removeItem('teacher_session');
    await supabase.auth.signOut();
    router.replace("/giao-vien");
  };

  // --- QUẢN LÝ BÀI HỌC CÁ NHÂN & GỘP BÀI ---
  const saveActivity = async (id: number, e: React.FormEvent) => {
    e.preventDefault();
    if (savingActivityId === id || isImportingEditRubric) return;
    const form = e.target as HTMLFormElement;
    const title = (form.elements.namedItem('title') as HTMLInputElement).value;
    const desc = (form.elements.namedItem('desc') as HTMLInputElement).value;
    const video = (form.elements.namedItem('video') as HTMLInputElement).value;
    const deadline = (form.elements.namedItem('deadline') as HTMLInputElement).value;
    const rubric = editRubricText.trim();
    const acceptingSubmissions = (form.elements.namedItem('accepting_submissions') as HTMLInputElement).checked;
    if (editRubricFile && !rubricDocumentSchemaReady && !previewMode) {
      notify("Cần áp dụng migration 20261031002700_rubric_document_import.sql trước khi lưu file gốc ma trận.");
      return;
    }
    if (rubric.length > 20_000) { notify("Ma trận chấm điểm tối đa 20.000 ký tự."); return; }
    if (previewMode) {
      setActivities((current) => current.map((activity) => activity.id === id ? {
        ...activity, title, description: desc, video_url: video || null,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        grading_rubric: rubric || null, rubric_document_name: editRubricFile?.name || activity.rubric_document_name || null,
        accepting_submissions: acceptingSubmissions,
      } : activity));
      setExpandedAct(null);
      setPreviewNotice(`Đã lưu thử thay đổi của bài ${id} trong phiên xem trước.`);
      return;
    }
    setSavingActivityId(id);
    const activity = activities.find((item) => item.id === id);
    const oldPath = activity?.rubric_document_path || null;
    let uploadedRubricPath: string | null = null;
    let activityUpdated = false;
    try {
      if (editRubricFile) {
        const safeName = editRubricFile.name.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 150) || "rubric";
        uploadedRubricPath = `rubrics/activity-${id}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("learning-resources").upload(uploadedRubricPath, editRubricFile, { contentType: rubricUploadMimeType(editRubricFile), upsert: false });
        if (uploadError) throw new Error("Không tải được file ma trận: " + uploadError.message);
      }

      const activityPayload = {
        title,
        description: desc,
        video_url: video,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        accepting_submissions: acceptingSubmissions,
      };
      const { error } = await supabase.from("activities").update(activityPayload).eq("id", id);
      if (error) throw new Error("Không lưu được bài học: " + error.message);
      activityUpdated = true;

      const guidePayload: Record<string, string | number | null> = {
        activity_id: id,
        model_answer: activity?.model_answer || null,
        grading_rubric: rubric || null,
      };
      if (rubricDocumentSchemaReady) {
        guidePayload.rubric_document_path = uploadedRubricPath || oldPath;
        guidePayload.rubric_document_name = editRubricFile?.name || activity?.rubric_document_name || null;
      }
      const { error: guideError } = await supabase.from("activity_grading_guides").upsert(guidePayload);
      if (guideError) {
        const { error: rollbackError } = await supabase.from("activities").update({
          title: activity?.title || title,
          description: activity?.description || "",
          video_url: activity?.video_url || null,
          deadline: activity?.deadline || null,
          accepting_submissions: activity?.accepting_submissions !== false,
        }).eq("id", id);
        if (rollbackError) throw new Error(`Không lưu được ma trận chấm: ${guideError.message}. Đồng thời chưa hoàn tác được thông tin bài học: ${rollbackError.message}`);
        activityUpdated = false;
        throw new Error("Không lưu được ma trận chấm: " + guideError.message);
      }

      if (uploadedRubricPath && oldPath && oldPath !== uploadedRubricPath) {
        const { error: cleanupError } = await supabase.storage.from("learning-resources").remove([oldPath]);
        if (cleanupError) console.warn("Không xóa được file ma trận cũ:", cleanupError.message);
      }
      notify("✅ Đã lưu bài học và ma trận chấm điểm.");
      setExpandedAct(null);
      setEditRubricFile(null);
      setEditRubricFileName("");
      setEditRubricImportError("");
      fetchData();
    } catch (error) {
      if (uploadedRubricPath) await supabase.storage.from("learning-resources").remove([uploadedRubricPath]);
      if (activityUpdated) notify(`Bài học đã cập nhật nhưng ma trận chưa lưu. ${error instanceof Error ? error.message : "Hãy thử lưu lại ma trận."}`);
      else notify(error instanceof Error ? error.message : "Không thể lưu bài học và ma trận.");
    } finally {
      setSavingActivityId(null);
    }
  };
  const deleteActivity = async (id: number) => {
    if (previewMode) {
      setActivities((current) => current.filter((activity) => activity.id !== id));
      setSelectedActsToMerge((current) => current.filter((activityId) => activityId !== id));
      setPreviewNotice(`Đã xóa thử bài ${id} khỏi phiên xem trước.`);
      return;
    }
    const confirmed = await confirmAction({
      title: `Xóa Bài học số ${id}?`,
      body: "Thao tác này không thể hoàn tác. Bài nộp và điểm liên quan sẽ mất theo bài học.",
      confirmLabel: "Xóa bài học",
      danger: true,
    });
    if (!confirmed) return;
    const { error } = await supabase.from('activities').delete().eq('id', id);
    if (!error) {
      notify("Đã xóa bài học thành công!");
      fetchData();
    } else {
      notify("Lỗi khi xóa bài học: " + error.message);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, actId: number) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (previewMode) {
      setActivities((current) => current.map((activity) => activity.id === actId ? { ...activity, document_url: `preview/${file.name}` } : activity));
      setPreviewNotice(`Đã gắn thử “${file.name}” vào bài ${actId}; tệp chưa được tải lên kho thật.`);
      input.value = "";
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      notify("Tài liệu không được vượt quá 100 MB.");
      input.value = "";
      return;
    }

    const cleanName = file.name.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 180) || "tai-lieu";
    const fileName = `act-${actId}-${Date.now()}-${cleanName}`;
    const previousPath = activities.find((activity) => activity.id === actId)?.document_url || null;
    let uploaded = false;
    let persisted = false;
    setUploadingDocumentActivityId(actId);
    try {
      const { error: uploadError } = await supabase.storage.from("videos").upload(fileName, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });
      if (uploadError) throw new Error("Tải tệp lên thất bại: " + uploadError.message);
      uploaded = true;

      const { data, error: updateError } = await supabase.from("activities")
        .update({ document_url: fileName }).eq("id", actId).select("id").maybeSingle();
      if (updateError || !data) throw new Error(updateError?.message || "Không tìm thấy bài học để lưu tài liệu.");
      persisted = true;

      let cleanupWarning = "";
      if (previousPath && previousPath !== fileName && !previousPath.startsWith("http")) {
        const { error: removeError } = await supabase.storage.from("videos").remove([previousPath]);
        if (removeError) cleanupWarning = " Tài liệu mới đã lưu, nhưng file cũ chưa được dọn khỏi kho.";
      }
      notify("✅ Đã lưu tài liệu cho bài học!" + cleanupWarning);
      await fetchData();
    } catch (error) {
      if (uploaded && !persisted) {
        const { error: cleanupError } = await supabase.storage.from("videos").remove([fileName]);
        if (cleanupError) console.warn("Không dọn được file tải lên khi lưu thất bại:", cleanupError.message);
      }
      const message = error instanceof Error ? error.message : "Lỗi kết nối cơ sở dữ liệu.";
      notify(persisted ? "Tài liệu đã lưu nhưng không tải lại được danh sách: " + message : "Không lưu được tài liệu: " + message);
    } finally {
      input.value = "";
      setUploadingDocumentActivityId(null);
    }
  };

  // Logic Gộp bài tập
  const toggleSelectActToMerge = (id: number) => {
    setSelectedActsToMerge(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const executeMergeActivities = async () => {
    if (selectedActsToMerge.length < 2) {
      notify("Vui lòng chọn ít nhất 2 bài tập để thực hiện gộp!");
      return;
    }
    if (!mergeTitle.trim()) {
      notify("Vui lòng nhập tiêu đề cho bài học sau khi gộp!");
      return;
    }

    const actsToMerge = activities.filter(a => selectedActsToMerge.includes(a.id));
    const sorted = [...selectedActsToMerge].sort((a, b) => a - b);
    const targetId = sorted[0];
    const removeIds = sorted.slice(1);
    const mergedDesc = mergeDesc.trim() || actsToMerge.map(a => `[Bài ${a.id}]: ${a.title}`).join(" | ");
    const mergedRubric = actsToMerge.map(a => a.grading_rubric).filter(Boolean).join("\n---\n");

    if (previewMode) {
      setActivities((current) => current
        .filter((activity) => !removeIds.includes(activity.id))
        .map((activity) => activity.id === targetId ? { ...activity, title: mergeTitle.trim(), description: mergedDesc, grading_rubric: mergedRubric || null } : activity));
      setSubmissions((current) => current.map((submission) => removeIds.includes(submission.activity_id) ? { ...submission, activity_id: targetId } : submission));
      setSelectedActsToMerge([]); setShowMergeModal(false); setMergeTitle(""); setMergeDesc("");
      setPreviewNotice(`Đã gộp thử ${selectedActsToMerge.length} bài vào bài ${targetId} trong phiên xem trước.`);
      return;
    }

    const { error: activityError } = await supabase.from('activities').update({ title: mergeTitle.trim(), description: mergedDesc }).eq('id', targetId);
    if (activityError) { notify("Không gộp được hoạt động: " + activityError.message); return; }
    const target = actsToMerge.find((activity) => activity.id === targetId);
    const { error: guideError } = await supabase.from('activity_grading_guides').upsert({ activity_id: targetId, model_answer: target?.model_answer || null, grading_rubric: mergedRubric || null });
    if (guideError) { notify("Đã cập nhật hoạt động nhưng không lưu được tiêu chí gộp: " + guideError.message); return; }

    for (const oldId of removeIds) {
      const { error: submissionError } = await supabase.from('submissions').update({ activity_id: targetId }).eq('activity_id', oldId);
      if (submissionError) { notify(`Dừng gộp ở bài ${oldId}: ${submissionError.message}`); fetchData(); return; }
      const { error: deleteError } = await supabase.from('activities').delete().eq('id', oldId);
      if (deleteError) { notify(`Đã chuyển bài nộp nhưng không xóa được bài ${oldId}: ${deleteError.message}`); fetchData(); return; }
    }

    notify(`✅ Đã gộp thành công ${selectedActsToMerge.length} bài thành Bài số ${targetId}: "${mergeTitle}"!`);
    setSelectedActsToMerge([]);
    setShowMergeModal(false);
    setMergeTitle("");
    setMergeDesc("");
    fetchData();
  };
  // --- TẠO BÀI TẬP MỚI ---
  const handleCreateNewActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingAct || isImportingNewActRubric) return;
    if (!newActTitle.trim()) {
      notify("Vui lòng nhập tên bài tập mới!");
      return;
    }
    if (newActRubricFile && !rubricDocumentSchemaReady && !previewMode) {
      notify("Cần áp dụng migration 20261031002700_rubric_document_import.sql trước khi lưu file gốc ma trận.");
      return;
    }
    if (previewMode) {
      const nextId = Math.max(0, ...activities.map((activity) => Number(activity.id) || 0)) + 1;
      setActivities((current) => [...current, {
        id: nextId, title: newActTitle.trim(), description: newActDesc.trim() || "Bài học mới trong bản xem trước.",
        video_url: newActVideo.trim() || null, document_url: newActFile ? `preview/${newActFile.name}` : null,
        deadline: newActDeadline ? new Date(newActDeadline).toISOString() : null, status: "available", phase: newActPhase,
        type: newActType, duration: newActDuration.trim() || "Theo hướng dẫn giáo viên", accepting_submissions: newActAcceptingSubmissions,
        course_id: newActCourseId || null, chapter_id: newActChapterId || null, grading_rubric: newActRubric.trim() || null,
        rubric_document_name: newActRubricFile?.name || null,
      }]);
      setNewActTitle(""); setNewActDesc(""); setNewActVideo(""); setNewActDeadline(""); setNewActRubric(""); setNewActFile(null);
      setNewActRubricFile(null); setNewActRubricFileName(""); setNewActRubricImportError("");
      setNewActCourseId(""); setNewActChapterId(""); setNewActPhase("Trước lớp"); setNewActType("Bài tập"); setNewActDuration(""); setNewActAcceptingSubmissions(true);
      setActiveTab("activities");
      setPreviewNotice(`Đã tạo thử bài ${nextId}. Bài này chỉ tồn tại trong phiên xem trước.`);
      return;
    }
    setIsCreatingAct(true);
    let uploadedDocUrl = "";
    let uploadedRubricPath = "";
    let createdActivityId: number | null = null;
    try {
      if (newActFile) {
        const cleanName = newActFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const fileName = `act-new-${Date.now()}-${cleanName}`;
        if (newActFile.size > 100 * 1024 * 1024) throw new Error("Tài liệu không được vượt quá 100 MB.");
        const { error: upErr } = await supabase.storage.from('videos').upload(fileName, newActFile, { contentType: newActFile.type || "application/octet-stream" });
        if (upErr) throw new Error("Tải tài liệu lên thất bại: " + upErr.message);
        uploadedDocUrl = fileName;
      }

      const { data: createdActivity, error } = await supabase.from('activities').insert({
        title: newActTitle.trim(),
        description: newActDesc.trim() || "Bài tập rèn luyện Vật lí",
        video_url: newActVideo.trim() || null,
        document_url: uploadedDocUrl || null,
        deadline: newActDeadline ? new Date(newActDeadline).toISOString() : null,
        status: "available",
        phase: newActPhase,
        type: newActType,
        duration: newActDuration.trim() || null,
        accepting_submissions: newActAcceptingSubmissions,
        course_id: newActCourseId || null,
        chapter_id: newActChapterId || null,
      }).select('id').single();
      if (error || !createdActivity) throw new Error(error?.message || "Không tạo được bài học.");
      createdActivityId = createdActivity.id;

      if (newActRubricFile) {
        const safeName = newActRubricFile.name.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 150) || "rubric";
        uploadedRubricPath = `rubrics/activity-${createdActivity.id}/${Date.now()}-${safeName}`;
        const { error: rubricUploadError } = await supabase.storage.from("learning-resources").upload(uploadedRubricPath, newActRubricFile, { contentType: rubricUploadMimeType(newActRubricFile), upsert: false });
        if (rubricUploadError) throw new Error("Không tải được file ma trận: " + rubricUploadError.message);
      }

      const guidePayload: Record<string, string | number | null> = {
        activity_id: createdActivity.id,
        grading_rubric: newActRubric.trim() || null,
      };
      if (rubricDocumentSchemaReady) {
        guidePayload.rubric_document_path = uploadedRubricPath || null;
        guidePayload.rubric_document_name = newActRubricFile?.name || null;
      }
      const { error: guideError } = await supabase.from('activity_grading_guides').upsert(guidePayload);
      if (guideError) throw new Error("Không lưu được ma trận chấm: " + guideError.message);

      notify(`✅ Đã tạo thành công Bài tập số ${createdActivity.id}!`);
      setNewActTitle("");
      setNewActDesc("");
      setNewActVideo("");
      setNewActDeadline("");
      setNewActRubric("");
      setNewActRubricFile(null);
      setNewActRubricFileName("");
      setNewActRubricImportError("");
      setNewActFile(null);
      setNewActCourseId("");
      setNewActChapterId("");
      setNewActPhase("Trước lớp");
      setNewActType("Bài tập");
      setNewActDuration("");
      setNewActAcceptingSubmissions(true);
      setActiveTab("activities");
      fetchData();
    } catch (err: unknown) {
      if (createdActivityId !== null) await supabase.from("activities").delete().eq("id", createdActivityId);
      if (uploadedRubricPath) await supabase.storage.from("learning-resources").remove([uploadedRubricPath]);
      if (uploadedDocUrl) await supabase.storage.from("videos").remove([uploadedDocUrl]);
      notify("Không tạo được bài học: " + (err instanceof Error ? err.message : "Lỗi kết nối cơ sở dữ liệu."));
    } finally {
      setIsCreatingAct(false);
    }
  };
  // --- QUẢN LÝ BÀI TẬP NHÓM ---
  const createGroupAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newGroupTitle.trim();
    if (!title) return notify("Nhập tên bài tập nhóm trước khi lưu.");
    if (newGroupClassName === "__choose__") return notify("Hãy chọn lớp nhận bài nhóm hoặc chọn tất cả lớp.");
    const className = newGroupClassName === "__all__" ? null : newGroupClassName.trim();
    const targetStudents = className ? filterStudentRoster(activeStudents, className, "") : activeStudents;
    if (!Number.isInteger(numGroups) || numGroups < 1 || numGroups > 50 || !Number.isInteger(maxStudentsPerGroup) || maxStudentsPerGroup < 1 || maxStudentsPerGroup > 100) {
      return notify("Số nhóm phải từ 1–50 và sĩ số tối đa mỗi nhóm phải từ 1–100.");
    }
    if (!targetStudents.length) return notify(className ? `Lớp ${className} chưa có hồ sơ học sinh.` : "Hãy nhập danh sách học sinh trước khi chia nhóm.");
    if (targetStudents.length > numGroups * maxStudentsPerGroup) return notify(`Sức chứa hiện tại là ${numGroups * maxStudentsPerGroup} học sinh, chưa đủ cho lớp có ${targetStudents.length} em. Hãy tăng số nhóm hoặc sĩ số tối đa.`);

    let deadline: string | null = null;
    try { deadline = newGroupDeadline ? new Date(newGroupDeadline).toISOString() : null; }
    catch { return notify("Thời hạn chưa hợp lệ."); }

    if (previewMode) {
      const assignmentId = `preview-group-${++previewGroupSequence.current}`;
      const groups = Array.from({ length: numGroups }, (_, index) => ({
        id: `${assignmentId}-${index + 1}`, assignment_id: assignmentId, group_number: index + 1,
        group_name: `Nhóm ${index + 1}`,
        group_assignment_members: [] as any[],
      }));
      targetStudents.forEach((student: any, index: number) => {
        const group = groups[index % groups.length];
        group.group_assignment_members.push({ id: `${group.id}-${student.id}`, group_id: group.id, student_id: student.id, students: student });
      });
      const assignment = { id: assignmentId, title, description: newGroupDesc.trim(), deadline, document_url: newGroupDocUrl.trim() || null, rubric: newGroupRubric.trim(), class_name: className, group_assignment_groups: groups };
      setGroupAssignments((current) => [assignment, ...current]);
      setCurrentGroupMembers(groups); setExpandedGroupAct(assignmentId); setGroupRubricText(newGroupRubric.trim());
      setNewGroupTitle(""); setNewGroupDesc(""); setNewGroupDeadline(""); setNewGroupDocUrl(""); setNewGroupRubric("");
      setPreviewNotice(`Đã tạo thử “${title}” và phân ${targetStudents.length} học sinh vào ${numGroups} nhóm.`);
      return;
    }

    const { data: assignmentId, error } = await supabase.rpc("create_group_assignment_for_class", {
      p_title: title,
      p_description: newGroupDesc.trim(),
      p_deadline: deadline,
      p_document_url: newGroupDocUrl.trim() || null,
      p_rubric: newGroupRubric.trim(),
      p_class_name: className,
      p_group_count: numGroups,
      p_max_students: maxStudentsPerGroup,
    });
    if (error || !assignmentId) {
      const detail = error?.code === "PGRST202" ? "Cần áp dụng migration 20261101000200_group_assignment_classes.sql trên Supabase." : error?.message || "Máy chủ chưa trả mã bài tập.";
      notify("Không tạo được bài tập nhóm. Không có dữ liệu dở dang được lưu. " + detail);
      return;
    }

    setNewGroupTitle("");
    setNewGroupDesc("");
    setNewGroupDeadline("");
    setNewGroupDocUrl("");
    setNewGroupRubric("");
    notify(`Đã tạo bài tập nhóm cho ${className || "tất cả lớp"} và chia ${targetStudents.length} học sinh thành ${numGroups} nhóm.`);
    await fetchData();
  };

  const deleteGroupAssignment = async (id: string) => {
    const assignment = groupAssignments.find((item) => item.id === id);
    if (!await confirmAction({
      title: `Ẩn/xóa bài tập nhóm “${assignment?.title || id}”?`,
      body: "Bài tập sẽ vào Thùng rác và có thể khôi phục bằng nút Hoàn tác.",
      confirmLabel: "Chuyển vào thùng rác",
    })) return;
    if (previewMode) {
      setGroupAssignments((current) => current.filter((item) => item.id !== id));
      setGroupSubmissions((current) => current.filter((submission) => submission.assignment_id !== id));
      if (expandedGroupAct === id) { setExpandedGroupAct(null); setCurrentGroupMembers([]); }
      setUndoBanner({ kind: "group", label: assignment?.title || "Bài tập nhóm", payload: assignment });
      return;
    }
    const { error } = await supabase.from("group_assignments").update({ archived_at: new Date().toISOString() }).eq("id", id);
    if (error) { notify("Không xóa được bài tập nhóm: " + error.message); return; }
    setGroupAssignments((current) => current.filter((item) => item.id !== id));
    if (expandedGroupAct === id) { setExpandedGroupAct(null); setCurrentGroupMembers([]); }
    setUndoBanner({ kind: "group", label: assignment?.title || "Bài tập nhóm", payload: assignment });
  };

  const restoreGroupAssignment = async (backup: any) => {
    setUndoBanner(null);
    if (!backup) return;
    if (previewMode) {
      setGroupAssignments((current) => [backup, ...current.filter((item) => item.id !== backup.id)]);
      return;
    }
    const { error } = await supabase.from("group_assignments").update({ archived_at: null }).eq("id", backup.id);
    if (error) { notify("Không hoàn tác được: " + error.message); return; }
    await fetchData();
  };

  // Sửa thông tin bài tập nhóm (tên, mô tả, hạn nộp, link, ma trận).
  const saveGroupEdit = async () => {
    if (!editingGroup || isSavingGroupEdit) return;
    if (!editingGroup.title.trim()) { notify("Nhập tên bài tập nhóm."); return; }
    setIsSavingGroupEdit(true);
    try {
      let deadline: string | null = null;
      if (editingGroup.deadline) {
        try { deadline = new Date(editingGroup.deadline).toISOString(); } catch { deadline = null; }
      }
      if (previewMode) {
        setGroupAssignments((current) => current.map((item) => item.id === editingGroup.id ? { ...item, title: editingGroup.title.trim(), description: editingGroup.description, deadline, document_url: editingGroup.document_url || null, rubric: editingGroup.rubric } : item));
        setEditingGroup(null);
        setPreviewNotice("Đã lưu thử thay đổi bài tập nhóm trong phiên xem trước.");
        return;
      }
      const { error } = await supabase.from("group_assignments").update({
        title: editingGroup.title.trim(),
        description: editingGroup.description || "",
        deadline,
        document_url: editingGroup.document_url || null,
        rubric: editingGroup.rubric || "",
      }).eq("id", editingGroup.id);
      if (error) throw error;
      setEditingGroup(null);
      await fetchData();
    } catch (error) {
      notify("Không lưu được thay đổi bài nhóm: " + (error instanceof Error ? error.message : "lỗi không rõ."));
    } finally {
      setIsSavingGroupEdit(false);
    }
  };

  // --- DANH MỤC LỚP HỌC ---
  async function loadClassCatalog() {
    if (previewMode) { setClassCatalog([]); return; }
    setClassCatalogLoading(true);
    try {
      const response = await fetch("/api/teacher/classes", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không tải được danh mục lớp.");
      setClassCatalog(result.classes || []);
      setClassCatalogError("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không tải được danh mục lớp.";
      setClassCatalogError(message);
      setPreviewNotice(message);
    } finally {
      setClassCatalogLoading(false);
    }
  };

  const createClass = async (payload: { name: string; grade_level?: string; school_year?: string; homeroom_teacher?: string }) => {
    const response = await fetch("/api/teacher/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Không tạo được lớp (mã lỗi ${response.status}).`);
    setClassCatalogError("");
    await loadClassCatalog();
  };

  const deleteClass = async (name: string) => {
    if (!await confirmAction({
      title: `Xóa lớp “${name}”?`,
      body: "Học sinh trong lớp vẫn được giữ, chỉ mất khỏi danh mục lớp.",
      confirmLabel: "Xóa lớp",
      danger: true,
    })) return;
    const response = await fetch(`/api/teacher/classes?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Không xóa được lớp.");
    if (activeClassName === name) setActiveClassName(null);
    await loadClassCatalog();
  };

  const openClass = (className: string) => {
    setActiveClassName(className);
    setStudentClassName(className); // lớp áp dụng cho học sinh mới = lớp đang mở
    setStudentClassFilter(className);
    setActiveTab("students"); // chuyen thang sang danh sach hoc sinh cua lop
  };
  async function openTrash() {
    setShowTrash(true);
    setIsLoadingTrash(true);
    try {
      if (previewMode) {
        setTrashQuizzes([]);
        setTrashGroups([]);
        return;
      }
      const [{ data: quizRows }, { data: groupRows }] = await Promise.all([
        supabase.from("quizzes").select("id,title,archived_at").not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(200),
        supabase.from("group_assignments").select("id,title,archived_at").not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(200),
      ]);
      setTrashQuizzes(quizRows || []);
      setTrashGroups(groupRows || []);
    } catch {
      setTrashQuizzes([]);
      setTrashGroups([]);
    } finally {
      setIsLoadingTrash(false);
    }
  };

  const restoreTrashItem = async (kind: "quiz" | "group", id: string) => {
    if (previewMode) { setShowTrash(false); return; }
    const table = kind === "quiz" ? "quizzes" : "group_assignments";
    const { error } = await supabase.from(table).update({ archived_at: null }).eq("id", id);
    if (error) { notify("Không khôi phục được: " + error.message); return; }
    if (kind === "quiz") setTrashQuizzes((current) => current.filter((item) => item.id !== id));
    else setTrashGroups((current) => current.filter((item) => item.id !== id));
    await fetchData();
  };

  const purgeTrashItem = async (kind: "quiz" | "group", id: string) => {
    if (!await confirmAction({
      title: "Xóa vĩnh viễn mục này?",
      body: "Không thể hoàn tác sau bước này. Nếu chỉ muốn ẩn, hãy dùng nút Xóa ở danh sách chính để chuyển vào Thùng rác.",
      confirmLabel: "Xóa vĩnh viễn",
      danger: true,
    })) return;
    if (previewMode) return;
    const table = kind === "quiz" ? "quizzes" : "group_assignments";
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) { notify("Không xóa vĩnh viễn được: " + error.message); return; }
    if (kind === "quiz") setTrashQuizzes((current) => current.filter((item) => item.id !== id));
    else setTrashGroups((current) => current.filter((item) => item.id !== id));
  };

  const fetchGroupDetails = async (assignId: string) => {
    const requestId = ++groupDetailsRequestRef.current;
    setLoadingGroupDetailsId(assignId);
    setGroupDetailsError("");
    setGroupRubricAssignmentId(assignId);
    setGroupRubricText("");
    setGroupRubricFile(null);
    setGroupRubricFileName("");
    setGroupRubricImportError("");
    setGroupRubricDocumentSchemaReady(false);
    setCurrentGroupMembers([]);
    try {
      if (previewMode) {
        const assignment = groupAssignments.find((item) => item.id === assignId);
        setCurrentGroupMembers(assignment?.group_assignment_groups || []);
        setGroupRubricText(assignment?.rubric || "");
        setGroupRubricFileName(assignment?.rubric_document_name || "");
        return;
      }
      const [groupsResult, rubricResult] = await Promise.all([
        supabase.from('group_assignment_groups').select('*, group_assignment_members(*, students(*))').eq('assignment_id', assignId).order('group_number'),
        supabase.from('group_assignments').select('id,rubric,rubric_document_path,rubric_document_name').eq('id', assignId).maybeSingle(),
      ]);
      if (requestId !== groupDetailsRequestRef.current) return;
      if (groupsResult.error) throw new Error(groupsResult.error.message);
      setCurrentGroupMembers(groupsResult.data || []);

      let rubricData = rubricResult.data as any;
      let documentSchemaReady = !rubricResult.error;
      if (rubricResult.error?.code === "42703" || rubricResult.error?.code === "PGRST204") {
        const legacyResult = await supabase.from('group_assignments').select('id,rubric').eq('id', assignId).maybeSingle();
        if (requestId !== groupDetailsRequestRef.current) return;
        rubricData = legacyResult.data;
        documentSchemaReady = false;
        if (legacyResult.error) notify("Không tải được ma trận điểm nhóm: " + legacyResult.error.message);
      } else if (rubricResult.error) {
        notify("Không tải được ma trận điểm nhóm: " + rubricResult.error.message);
      }
      setGroupRubricDocumentSchemaReady(documentSchemaReady);
      setGroupRubricText(rubricData?.rubric || "");
      setGroupRubricFileName(rubricData?.rubric_document_name || "");
    } catch (error) {
      if (requestId === groupDetailsRequestRef.current) {
        setCurrentGroupMembers([]);
        setGroupDetailsError(error instanceof Error ? error.message : "Không tải được danh sách nhóm.");
      }
    } finally {
      if (requestId === groupDetailsRequestRef.current) setLoadingGroupDetailsId(null);
    }
  };

  const beginRenameGroup = (group: any) => {
    setRenamingGroupId(group.id);
    setGroupNameDraft(group.group_name || `Nhóm ${group.group_number}`);
  };

  const renameGroup = async (group: any) => {
    const nextName = groupNameDraft.trim();
    if (!nextName) return notify("Tên nhóm không được để trống.");
    if (nextName.length > 60) return notify("Tên nhóm tối đa 60 ký tự.");
    const duplicate = currentGroupMembers.some((item) => item.id !== group.id && String(item.group_name || "").trim().toLocaleLowerCase("vi") === nextName.toLocaleLowerCase("vi"));
    if (duplicate) return notify("Tên này đã được một nhóm khác trong bài tập sử dụng.");
    if (previewMode) {
      const updateGroup = (item: any) => item.id === group.id ? { ...item, group_name: nextName } : item;
      setCurrentGroupMembers((current) => current.map(updateGroup));
      setGroupAssignments((current) => current.map((assignment) => assignment.id === group.assignment_id ? { ...assignment, group_assignment_groups: (assignment.group_assignment_groups || []).map(updateGroup) } : assignment));
      setGroupSubmissions((current) => renameGroupInSubmissions(current, group.id, nextName));
      setRenamingGroupId(null); setGroupNameDraft("");
      setPreviewNotice(`Đã đổi thử tên nhóm thành “${nextName}”.`);
      return;
    }
    const { data, error } = await supabase.from("group_assignment_groups").update({ group_name: nextName }).eq("id", group.id).select("id").single();
    if (error || !data) return notify("Không đổi được tên nhóm: " + (error?.code === "23505" ? "Tên này đã được sử dụng trong bài tập." : error?.message || "Không tìm thấy nhóm."));
    setGroupSubmissions((current) => renameGroupInSubmissions(current, group.id, nextName));
    setRenamingGroupId(null);
    setGroupNameDraft("");
    await fetchGroupDetails(group.assignment_id);
  };

  const toggleExpandGroupAct = (id: string) => {
    if (isImportingGroupRubric || savingGroupRubricId !== null) return;
    if (expandedGroupAct === id) {
      groupDetailsRequestRef.current += 1;
      setLoadingGroupDetailsId(null);
      setExpandedGroupAct(null);
      setCurrentGroupMembers([]);
      setGroupDetailsError("");
    } else {
      setExpandedGroupAct(id);
      fetchGroupDetails(id);
    }
  };

  const createGroupsForAssignment = async (assignId: string, isRandom: boolean) => {
    if (regroupingAssignmentId) return;
    const assignment = groupAssignments.find((item) => item.id === assignId);
    const className = assignment?.class_name || "";
    const targetStudents = className ? filterStudentRoster(activeStudents, className, "") : activeStudents;
    if (!targetStudents.length) return notify(className ? `Lớp ${className} chưa có hồ sơ học sinh.` : "Hãy nhập danh sách học sinh trước khi chia nhóm.");
    if (targetStudents.length > numGroups * maxStudentsPerGroup) return notify(`Sức chứa hiện tại là ${numGroups * maxStudentsPerGroup} học sinh, chưa đủ cho lớp có ${targetStudents.length} em.`);
    const submittedCount = groupSubmissions.filter((submission) => submission.assignment_id === assignId).length;
    if (submittedCount > 0) return notify("Bài nhóm đã có bài nộp nên không thể đổi thành viên. Hãy tạo bài nhóm mới nếu cần chia lại để giữ đúng lịch sử và quyền xem bài.");
    if (!await confirmAction({
      title: `Phân ${targetStudents.length} học sinh vào ${numGroups} nhóm?`,
      body: `${className ? `Lớp ${className}` : "Tất cả lớp"} · Chia ${isRandom ? "ngẫu nhiên" : "theo danh sách"}. Nhóm cũ của bài này sẽ được thay thế.`,
      confirmLabel: "Chia nhóm",
    })) return;

    if (previewMode) {
      const ordered = isRandom ? [...targetStudents].sort(() => Math.random() - 0.5) : [...targetStudents];
      const groups = Array.from({ length: numGroups }, (_, index) => ({ id: `${assignId}-${index + 1}`, assignment_id: assignId, group_number: index + 1, group_name: `Nhóm ${index + 1}`, group_assignment_members: [] as any[] }));
      ordered.forEach((student, index) => groups[index % groups.length].group_assignment_members.push({ id: `${groups[index % groups.length].id}-${student.id}`, group_id: groups[index % groups.length].id, student_id: student.id, students: student }));
      setCurrentGroupMembers(groups);
      setGroupAssignments((current) => current.map((assignment) => assignment.id === assignId ? { ...assignment, group_assignment_groups: groups } : assignment));
      setPreviewNotice(`Đã chia lại thử ${targetStudents.length} học sinh vào ${numGroups} nhóm${isRandom ? " ngẫu nhiên" : " theo danh sách"}.`);
      return;
    }

    setRegroupingAssignmentId(assignId);
    try {
      const { data, error } = await supabase.rpc("regroup_assignment_students", {
        p_assignment_id: assignId,
        p_group_count: numGroups,
        p_max_students: maxStudentsPerGroup,
        p_random: isRandom,
      });
      if (error) throw error;
      if (typeof data !== "number" || data !== targetStudents.length) throw new Error("Máy chủ chưa xác nhận đủ số học sinh được chia nhóm.");
      await Promise.all([fetchGroupDetails(assignId), fetchData()]);
      notify(`Đã chia ${data} học sinh lớp ${className || "tất cả lớp"} thành ${numGroups} nhóm.`);
    } catch (error) {
      notify("Không chia lại được nhóm; dữ liệu cũ vẫn được giữ. " + (error instanceof Error ? error.message : "Lỗi cơ sở dữ liệu."));
    } finally {
      setRegroupingAssignmentId(null);
    }
  };

  const saveGroupRubric = async (assignId: string) => {
    if (savingGroupRubricId || loadingGroupDetailsId === assignId || groupRubricAssignmentId !== assignId) return;
    if (groupRubricText.length > 20000) return notify("Ma trận điểm tối đa 20.000 ký tự.");
    if (groupRubricFile && !groupRubricDocumentSchemaReady) {
      return notify("Chưa thể lưu file gốc vì thiếu migration 20261101000100_group_rubric_documents.sql. Nội dung đã trích vẫn có thể lưu; áp dụng migration rồi tải lại trước khi lưu file.");
    }
    if (previewMode) {
      setGroupAssignments((current) => current.map((assignment) => assignment.id === assignId ? { ...assignment, rubric: groupRubricText } : assignment));
      setPreviewNotice("Đã lưu thử ma trận điểm của bài nhóm.");
      return;
    }
    setSavingGroupRubricId(assignId);
    let uploadedPath: string | null = null;
    const assignment = groupAssignments.find((item) => item.id === assignId);
    const oldPath = assignment?.rubric_document_path || null;
    try {
      if (groupRubricFile) {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Phiên đăng nhập hết hạn. Hãy đăng nhập lại.");
        const safeName = groupRubricFile.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "rubric";
        uploadedPath = `group-rubrics/${user.id}/${assignId}-${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("class-work").upload(uploadedPath, groupRubricFile, {
          contentType: rubricUploadMimeType(groupRubricFile), upsert: false,
        });
        if (uploadError) throw new Error("Không tải được file ma trận: " + uploadError.message);
      }
      const rubricDocumentPath = uploadedPath || oldPath;
      const rubricDocumentName = groupRubricFile?.name || assignment?.rubric_document_name || null;
      const updatePayload: Record<string, string | null> = { rubric: groupRubricText.trim() };
      if (groupRubricDocumentSchemaReady) {
        updatePayload.rubric_document_path = rubricDocumentPath;
        updatePayload.rubric_document_name = rubricDocumentName;
      }
      const { data, error } = await supabase.from("group_assignments")
        .update(updatePayload).eq("id", assignId).select("id").maybeSingle();
      if (error || !data) throw new Error(error?.message || "Không tìm thấy bài tập nhóm.");
      if (uploadedPath && oldPath && oldPath !== uploadedPath) {
        const { error: removeError } = await supabase.storage.from("class-work").remove([oldPath]);
        if (removeError) console.warn("Không xóa được file ma trận nhóm cũ:", removeError.message);
      }
      setGroupAssignments((current) => current.map((item) => item.id === assignId ? {
        ...item, rubric: groupRubricText.trim(), rubric_document_path: rubricDocumentPath, rubric_document_name: rubricDocumentName,
      } : item));
      setGroupRubricFile(null);
      setGroupRubricFileName(rubricDocumentName || "");
      notify("Đã lưu ma trận và file gốc cho bài nhóm.");
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("class-work").remove([uploadedPath]);
      notify("Không lưu được ma trận điểm: " + (error instanceof Error ? error.message : "Lỗi cơ sở dữ liệu."));
    } finally {
      setSavingGroupRubricId(null);
    }
  };

  const handleNewActivityRubricFile = async (file: File) => {
    setNewActRubricFile(file);
    setNewActRubricFileName(file.name);
    setNewActRubricImportError("");
    setIsImportingNewActRubric(true);
    try {
      const extracted = await readRubricFile(file);
      setNewActRubric(extracted.text);
      setNewActRubricImportError(extracted.warning);
    } catch (error) {
      setNewActRubricFile(null);
      setNewActRubricFileName("");
      setNewActRubricImportError(error instanceof Error ? error.message : "Không đọc được file ma trận.");
    } finally {
      setIsImportingNewActRubric(false);
    }
  };

  const handleEditActivityRubricFile = async (file: File) => {
    setEditRubricFile(file);
    setEditRubricFileName(file.name);
    setEditRubricImportError("");
    setIsImportingEditRubric(true);
    try {
      const extracted = await readRubricFile(file);
      setEditRubricText(extracted.text);
      setEditRubricImportError(extracted.warning);
    } catch (error) {
      setEditRubricFile(null);
      setEditRubricFileName("");
      setEditRubricImportError(error instanceof Error ? error.message : "Không đọc được file ma trận.");
    } finally {
      setIsImportingEditRubric(false);
    }
  };

  const handleGroupRubricFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, assignId: string) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (loadingGroupDetailsId || groupRubricAssignmentId !== assignId) return;
    setGroupRubricFileName(file.name);
    setGroupRubricFile(file);
    setGroupRubricImportError("");
    setIsImportingGroupRubric(true);
    try {
      const extracted = await readRubricFile(file);
      setGroupRubricText(extracted.text);
      setGroupRubricImportError(extracted.warning);
    } catch (error) {
      setGroupRubricFile(null);
      setGroupRubricFileName("");
      setGroupRubricImportError(error instanceof Error ? error.message : "Không đọc được file ma trận.");
    } finally {
      setIsImportingGroupRubric(false);
      event.target.value = "";
    }
  };

  const downloadGroupRubricDocument = async (assignment: any) => {
    if (!assignment?.rubric_document_path) return;
    const { data, error } = await supabase.storage.from("class-work").download(assignment.rubric_document_path);
    if (error || !data) return notify("Không tải được file ma trận: " + (error?.message || "File không tồn tại."));
    const url = URL.createObjectURL(data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = assignment.rubric_document_name || "ma-tran-nhom";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const gradeGroupWithAI = async (subId: string, answer: string) => {
    if (previewMode) {
      setGroupSubmissions((current) => current.map((submission) => submission.id === subId ? { ...submission, ai_score: 8, ai_feedback: "Kết quả AI mô phỏng: lập luận rõ; bổ sung đơn vị và kiểm tra giả thiết mô hình.", ai_strengths: "Có quy trình và kết quả.", ai_weaknesses: "Cần diễn giải số liệu kỹ hơn.", status: "graded" } : submission));
      setPreviewNotice("Đã chấm thử bài nhóm bằng phản hồi AI mô phỏng.");
      return;
    }
    setGradingId(subId);
    try {
      const res = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentAnswer: answer,
          rubricText: groupRubricText,
          activityId: expandedGroupAct
        })
      });
      const data = await res.json();
      if (data.score !== undefined) {
        await supabase.from('group_submissions').update({
          ai_score: data.score,
          ai_feedback: [data.feedback, Array.isArray(data.criteria) && data.criteria.length ? "\nTiêu chí: " + data.criteria.map((x: any) => `${x.name} ${x.earned}/${x.max}`).join("; ") : "", Array.isArray(data.error_tags) && data.error_tags.length ? " [Lỗi: " + data.error_tags.join(", ") + "]" : ""].filter(Boolean).join(""),
          ai_strengths: data.strengths,
          ai_weaknesses: data.weaknesses,
          ai_model_answer: data.model_answer,
          status: 'graded'
        }).eq('id', subId);
        fetchData();
      }
    } catch (e: any) {
      notify("Lỗi chấm AI: " + e.message);
    } finally {
      setGradingId(null);
    }
  };

  // --- CHẤM ĐIỂM CÁ NHÂN ---
  const saveRubric = async (forceClearFile?: boolean) => {
    if (!selectedGradingAct || isSavingRubric || isImportingRubric) return;
    // forceClearFile: dùng khi người dùng vừa bấm "Xóa file" (state setRubricCleared còn chưa kịp cập nhật).
    const isCleared = forceClearFile ?? rubricCleared;
    if (previewMode) {
      setActivities((current) => current.map((activity) => activity.id === selectedGradingAct.id ? { ...activity, grading_rubric: rubricText || null, rubric_document_name: rubricFile?.name || activity.rubric_document_name || null } : activity));
      setSelectedGradingAct((current: any) => current ? { ...current, grading_rubric: rubricText || null, rubric_document_name: rubricFile?.name || current.rubric_document_name || null } : current);
      setPreviewNotice("Đã lưu thử rubric và tệp nguồn trong phiên xem trước.");
      return;
    }
    if (rubricFile && !rubricDocumentSchemaReady) {
      notify("Chưa thể lưu tệp gốc vì migration 20261031002700_rubric_document_import.sql chưa được áp dụng. Nội dung ma trận chưa bị mất; hãy áp dụng migration rồi bấm Lưu ma trận lại.");
      return;
    }
    setIsSavingRubric(true);
    const oldPath = selectedGradingAct.rubric_document_path || null;
let uploadedPath: string | null = isCleared ? null : oldPath;
    let newUploadedPath: string | null = null;
    try {
      if (rubricFile) {
        const safeName = rubricFile.name.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 150) || "rubric";
        newUploadedPath = `rubrics/activity-${selectedGradingAct.id}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("learning-resources").upload(newUploadedPath, rubricFile, { contentType: rubricUploadMimeType(rubricFile), upsert: false });
        if (uploadError) throw new Error("Không tải được tệp ma trận: " + uploadError.message);
        uploadedPath = newUploadedPath;
      }
      const guidePayload: GradingGuide = {
        activity_id: selectedGradingAct.id,
        model_answer: selectedGradingAct.model_answer || null,
        grading_rubric: rubricText.trim() || null,
      };
      if (rubricDocumentSchemaReady) {
        guidePayload.rubric_document_path = uploadedPath;
guidePayload.rubric_document_name = rubricFile?.name || (isCleared ? null : selectedGradingAct.rubric_document_name || null);
      }
      const { error } = await supabase.from("activity_grading_guides").upsert(guidePayload);
      if (error) throw new Error("Không lưu được ma trận điểm: " + error.message);

      if (newUploadedPath && oldPath && oldPath !== newUploadedPath) {
        const { error: removeError } = await supabase.storage.from("learning-resources").remove([oldPath]);
        if (removeError) console.warn("Không dọn được file ma trận cũ:", removeError.message);
      }
if (isCleared && oldPath && !newUploadedPath) {
        const { error: removeError } = await supabase.storage.from("learning-resources").remove([oldPath]);
        if (removeError) console.warn("Không xóa được file ma trận:", removeError.message);
      }
      const savedActivity = {
        ...selectedGradingAct,
        grading_rubric: rubricText.trim() || null,
        rubric_document_path: uploadedPath,
rubric_document_name: rubricFile?.name || (isCleared ? null : selectedGradingAct.rubric_document_name || null),
      };
      setActivities((current) => current.map((activity) => activity.id === savedActivity.id ? savedActivity : activity));
      setSelectedGradingAct(savedActivity);
      setRubricFile(null);
      setRubricFileName("");
      setRubricImportError("");
      setRubricCleared(false);
      notify("✅ Đã lưu ma trận và file gốc cho bài " + selectedGradingAct.id);
      fetchData();
    } catch (error) {
      if (newUploadedPath) await supabase.storage.from("learning-resources").remove([newUploadedPath]);
      notify(error instanceof Error ? error.message : "Không lưu được ma trận chấm điểm.");
    } finally {
      setIsSavingRubric(false);
    }
  };
  const clearRubricFileAndSave = async () => {
  // Nút "Xóa file": xóa hẳn tệp ma trận đã lưu trên Storage + cập nhật DB (rubric_document_path = null).
  // Dùng forceClearFile=true vì state setRubricCleared chưa kịp cập nhật trước khi saveRubric chạy.
  if (!selectedGradingAct) return;
  setRubricText("");
  setRubricFile(null);
  setRubricFileName("");
  setRubricImportError("");
  setRubricCleared(true);
  await saveRubric(true);
};
const handleRubricFileUpload = async (file: File | null) => {
    if (!file) return;
    setRubricFileName(file.name);
    setRubricFile(file);
    setRubricImportError("");
    setIsImportingRubric(true);
    try {
      const extracted = await readRubricFile(file);
      setRubricText(extracted.text);
      setRubricImportError(extracted.warning);
    } catch (error) {
      setRubricFile(null);
      setRubricFileName("");
      setRubricImportError(error instanceof Error ? error.message : "Không đọc được tệp ma trận này.");
    } finally {
      setIsImportingRubric(false);
    }
  };

  const downloadRubricDocument = async (activity: any = selectedGradingAct) => {
    const path = activity?.rubric_document_path;
    if (!path) return;
    const { data, error } = await supabase.storage.from("learning-resources").download(path);
    if (error || !data) { notify("Không tải được tệp ma trận: " + (error?.message || "tệp không tồn tại")); return; }
    const url = URL.createObjectURL(data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activity.rubric_document_name || "ma-tran-cham-diem";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const gradeWithAI = async (id: string, answer: string) => {
    setGradingId(id);
    if (previewMode) {
      window.setTimeout(() => {
        const answerSize = answer.trim().length;
        const score = Math.min(9.5, Math.max(5, Math.round((6.5 + Math.min(answerSize, 1000) / 350) * 10) / 10));
        setSubmissions((current) => current.map((submission) => submission.id === id ? {
          ...submission,
          ai_score: score,
          ai_feedback: "Gợi ý chấm mô phỏng: bài có ý chính, hãy bổ sung phép tính, đơn vị SI và kết luận vật lí.",
          ai_strengths: "Có trình bày nội dung trả lời.",
          ai_weaknesses: "Cần kiểm tra công thức và đơn vị.",
          status: "graded",
        } : submission));
        setPreviewNotice("AI đã chấm mô phỏng bài mẫu. Bản xem trước không gửi bài hay tiêu thụ quota Gemini.");
        setGradingId(null);
      }, 350);
      return;
    }
    try {
      const res = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentAnswer: answer,
          rubricText: rubricText,
          activityId: selectedGradingAct?.id,
          activityTitle: selectedGradingAct?.title
        })
      });
      const data = await res.json();
      if (data.score !== undefined) {
        await supabase.from('submissions').update({
          ai_score: data.score,
          ai_feedback: data.feedback,
          ai_strengths: data.strengths,
          ai_weaknesses: data.weaknesses,
          ai_model_answer: data.model_answer,
          status: 'graded'
        }).eq('id', id);
        fetchData();
      }
    } catch (err: any) {
      notify("Lỗi chấm AI: " + err.message);
    } finally {
      setGradingId(null);
    }
  };

  const saveTeacherGrade = async (submissionId: string, scoreInputId: string, feedbackInputId: string, modelAnswerInputId?: string) => {
    const scoreElement = document.getElementById(scoreInputId) as HTMLInputElement | null;
    const feedbackElement = document.getElementById(feedbackInputId) as HTMLInputElement | null;
    const modelAnswerElement = modelAnswerInputId ? (document.getElementById(modelAnswerInputId) as HTMLTextAreaElement | null) : null;
    const score = Number(scoreElement?.value);
    if (!Number.isFinite(score) || score < 0 || score > 10) { notify("Điểm giáo viên phải nằm trong khoảng từ 0 đến 10."); return; }
    const teacher_feedback = feedbackElement?.value.trim() || null;
    const teacher_model_answer = modelAnswerElement?.value.trim() || null;
    if (previewMode) {
      setSubmissions((current) => current.map((submission) => submission.id === submissionId ? { ...submission, final_score: score, teacher_feedback, teacher_model_answer, status: "graded" } : submission));
      setPreviewNotice("Đã lưu điểm, nhận xét và đáp án mẫu của cô vào bài nộp mẫu.");
      return;
    }
    const { error } = await supabase.from("submissions").update({ final_score: score, teacher_feedback, teacher_model_answer, status: "graded" }).eq("id", submissionId);
    if (error) { notify("Không lưu được điểm giáo viên: " + error.message); return; }
    await fetchData();
  };

  const saveTeacherGroupGrade = async (submissionId: string, scoreInputId: string, feedbackInputId: string) => {
    const scoreElement = document.getElementById(scoreInputId) as HTMLInputElement | null;
    const feedbackElement = document.getElementById(feedbackInputId) as HTMLInputElement | null;
    const score = Number(scoreElement?.value);
    if (!Number.isFinite(score) || score < 0 || score > 10) { notify("Điểm giáo viên phải nằm trong khoảng từ 0 đến 10."); return; }
    const teacher_feedback = feedbackElement?.value.trim() || null;
    if (previewMode) {
      setGroupSubmissions((current) => current.map((submission) => submission.id === submissionId ? { ...submission, final_score: score, teacher_feedback, status: "graded" } : submission));
      setPreviewNotice("Đã lưu điểm giáo viên vào bài nhóm mẫu; gợi ý AI được giữ riêng.");
      return;
    }
    const { error } = await supabase.from("group_submissions").update({ final_score: score, teacher_feedback, status: "graded" }).eq("id", submissionId);
    if (error) { notify("Không lưu được điểm giáo viên cho nhóm: " + error.message); return; }
    await fetchData();
  };

  // --- CHẤM ẢNH OCR & LƯU VÀO DATABASE ---
  const handleOcrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewMode) {
      setOcrText(`[Bản trích xuất mô phỏng từ tệp “${file.name}”]\nNhập hoặc chỉnh sửa nội dung bài làm tại đây để thử chấm AI.`);
      setPreviewNotice("Tệp ảnh chỉ được đọc cục bộ trong bản xem trước; chưa gửi lên AI hoặc kho dữ liệu.");
      e.target.value = "";
      return;
    }
    setIsOcrProcessing(true);
    setOcrResult(null);

    try {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        const base64Data = evt.target?.result as string;
        const res = await fetch('/api/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageData: base64Data, mimeType: file.type }),
        });
        const data = await res.json();
        if (data.text) {
          setOcrText(data.text);
          notify("✅ Đã nhận diện văn bản từ ảnh! Hãy bấm 'Chấm điểm bằng AI'.");
        } else {
          notify("Lỗi OCR: " + (data.error || "Không thể đọc nội dung ảnh"));
        }
        setIsOcrProcessing(false);
      };
      reader.readAsDataURL(file);
    } catch (err: unknown) {
      notify("Không xử lý được ảnh OCR: " + (err instanceof Error ? err.message : "Lỗi kết nối cơ sở dữ liệu."));
      setIsOcrProcessing(false);
    }
  };

  // nạp ma trận chấm điểm từ file (Word/Excel/PDF/TXT/ảnh) vào ô rubric của tab OCR
  const handleOcrRubricFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (previewMode) {
      setOcrRubric(`[Ma trận mô phỏng từ “${file.name}”]\n- Nêu đúng cấu tạo tụ điện: 3 điểm\n- Viết đúng công thức và đơn vị: 4 điểm\n- Lập luận và kết luận: 3 điểm`);
      setOcrRubricFileName(file.name);
      setPreviewNotice("Tệp ma trận chỉ được đọc cục bộ trong bản xem trước.");
      return;
    }
    try {
      const extracted = await readRubricFile(file);
      if (!extracted.text.trim()) throw new Error("Không trích được nội dung từ tệp ma trận.");
      setOcrRubric(extracted.text);
      setOcrRubricFileName(file.name);
      if (extracted.warning) notify(extracted.warning);
    } catch (err: unknown) {
      notify("Không đọc được tệp ma trận: " + (err instanceof Error ? err.message : "tệp có thể bị hỏng hoặc sai định dạng."));
    }
  };

  // nạp nội dung bài làm từ file (PDF/Word/TXT/ảnh) — ảnh dùng OCR, file văn bản đọc trực tiếp
  const handleOcrAnswerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const isImage = /image\/(png|jpeg|webp)/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);
    if (isImage) {
      await handleOcrImageUpload({ target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>);
      return;
    }
    if (previewMode) {
      setOcrText(`[Nội dung mô phỏng từ “${file.name}”]\nÁp dụng C = εS / (9·10⁹·4π·d), thay số và rút ra kết luận.`);
      setOcrAnswerFileName(file.name);
      setPreviewNotice("Tệp bài làm chỉ được đọc cục bộ trong bản xem trước.");
      return;
    }
    setIsOcrProcessing(true);
    setOcrResult(null);
    try {
      const extracted = await readRubricFile(file);
      if (!extracted.text.trim()) throw new Error("Không trích được nội dung từ tệp bài làm.");
      setOcrText(extracted.text);
      setOcrAnswerFileName(file.name);
      if (extracted.warning) notify(extracted.warning);
    } catch (err: unknown) {
      notify("Không đọc được tệp bài làm: " + (err instanceof Error ? err.message : "tệp có thể bị hỏng hoặc sai định dạng."));
    } finally {
      setIsOcrProcessing(false);
    }
  };

  const executeOcrGrading = async () => {
    if (!ocrText.trim()) {
      notify("Chưa có nội dung văn bản để chấm điểm.");
      return;
    }
    if (previewMode) {
      setOcrResult({ score: 7.5, feedback: "Kết quả mô phỏng: bài có hướng giải hợp lí. Cần kiểm tra đơn vị và nêu rõ kết luận vật lí.", strengths: "Có sử dụng công thức và nêu các bước xử lí.", weaknesses: "Bổ sung đơn vị, điều kiện áp dụng và làm tròn kết quả.", model_answer: "Đây là phản hồi mẫu trong chế độ xem trước." });
      setPreviewNotice("Đã tạo kết quả OCR/AI mô phỏng; không gửi ảnh hoặc dữ liệu ra ngoài.");
      return;
    }
    setIsOcrProcessing(true);
    try {
      const res = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentAnswer: ocrText,
          rubricText: ocrRubric,
          activityId: ocrActivityId,
        }),
      });
      const data = await res.json();
      setOcrResult(data);
    } catch (err: any) {
      notify("Lỗi chấm điểm: " + err.message);
    } finally {
      setIsOcrProcessing(false);
    }
  };

  const saveOcrSubmissionToDB = async () => {
    if (!ocrStudentName.trim()) {
      notify("Vui lòng chọn hoặc nhập tên học sinh để lưu bài nộp!");
      return;
    }
    if (!ocrResult) {
      notify("Vui lòng chấm điểm bài làm trước khi lưu!");
      return;
    }
    if (previewMode) {
      setSubmissions((current) => [...current, { id: `preview-ocr-${Date.now()}`, student_name: ocrStudentName.trim(), activity_id: ocrActivityId, answer: `[Bài OCR mô phỏng]:\n${ocrText}`, ai_score: ocrResult.score, ai_feedback: ocrResult.feedback, ai_strengths: ocrResult.strengths, ai_weaknesses: ocrResult.weaknesses, status: "pending", submitted_at: new Date().toISOString() }]);
      setOcrText(""); setOcrResult(null); setPreviewNotice("Đã lưu bài OCR vào danh sách mẫu để cô tiếp tục thử luồng chấm.");
      return;
    }

    setIsSavingOcr(true);
    try {
      const { error } = await supabase.from('submissions').insert([{
        student_name: ocrStudentName.trim(),
        activity_id: ocrActivityId,
        answer: `[Bài thi OCR]:\n${ocrText}`,
        ai_score: ocrResult.score,
        ai_feedback: ocrResult.feedback,
        ai_strengths: ocrResult.strengths,
        ai_weaknesses: ocrResult.weaknesses,
        ai_model_answer: ocrResult.model_answer,
        status: 'graded',
        submitted_at: new Date().toISOString(),
      }]);

      if (!error) {
        notify("✅ Đã lưu kết quả bài thi vào cơ sở dữ liệu thành công!");
        setOcrText("");
        setOcrResult(null);
        fetchData();
      } else {
        notify("Lỗi lưu DB: " + error.message);
      }
    } catch (e: any) {
      notify("Lỗi: " + e.message);
    } finally {
      setIsSavingOcr(false);
    }
  };

  // --- TẠO CÂU HỎI TRẮC NGHIỆM BẰNG AI ---
  const handleGenerateQuizWithAI = async () => {
    if (!aiQuizTopic.trim() && !aiQuizTheory.trim() && !aiQuizFile) {
      notify("Hãy nhập chủ đề, dán nội dung lý thuyết hoặc tải file để AI biên soạn!");
      return;
    }
    if (previewMode) {
      const examples = [
        { question: `Khi tăng điện áp đặt vào một tụ có điện dung không đổi, đại lượng nào tăng tỉ lệ thuận? (${aiQuizTopic})`, image_url: "", options: ["Điện tích Q", "Điện dung C", "Khoảng cách d", "Hằng số điện môi"], correct_option: 0, explanation: "Q = CU khi C không đổi." },
        { question: "Đơn vị SI của điện dung là gì?", image_url: "", options: ["Fara (F)", "Vôn (V)", "Culông (C)", "Jun (J)"], correct_option: 0, explanation: "Điện dung có đơn vị fara." },
      ].slice(0, Math.max(1, Math.min(aiQuizCount, 2)));
      setNewQs(examples); setPreviewNotice("Đã tạo bộ câu hỏi mẫu tại chỗ để cô chỉnh sửa trước khi lưu.");
      return;
    }
    setIsGeneratingQuiz(true);
    try {
      let fileContent = "";
      if (aiQuizFile) {
        try {
          const extracted = await extractRubricFile(aiQuizFile, () => Promise.resolve({ text: "", confidence: 0 }));
          fileContent = (extracted?.text || "").trim();
        } catch {
          fileContent = "";
        }
        if (!fileContent) throw new Error("Không đọc được nội dung file đề thi. Hãy thử file .txt hoặc .docx không bị hỏng.");
      }
      const res = await fetch('/api/ai-generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: aiQuizTopic.trim() || "Bộ câu hỏi theo nội dung lý thuyết đính kèm", theory: aiQuizTheory.trim(), difficulty: aiQuizDifficulty, count: aiQuizCount, fileContent }),
      });
      const data = await res.json();
      if (data.questions && Array.isArray(data.questions)) {
        setNewQs(data.questions.map((q: any) => ({
          question: q.question,
          image_url: "",
          options: q.options || ["", "", "", ""],
          correct_option: q.correct_option ?? 0,
          explanation: q.explanation || "",
        })));
        notify(`✅ AI đã biên soạn thành công ${data.questions.length} câu hỏi trắc nghiệm! Bạn có thể kiểm tra và bấm "Lưu bài trắc nghiệm".`);
      } else {
        notify("Không thể tạo câu hỏi: " + (data.error || "Lỗi AI"));
      }
    } catch (err: any) {
      notify("Lỗi kết nối AI: " + err.message);
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleGenerateGroupWithAI = async () => {
    if (!newGroupTitle.trim()) { notify("Hãy nhập tên bài tập nhóm trước khi nhờ AI gợi ý."); return; }
    if (previewMode) {
      setNewGroupDesc(`Nhiệm vụ nhóm: tìm hiểu và thuyết trình về "${newGroupTitle}". Các nhóm chuẩn bị sản phẩm (slide hoặc poster), nêu ứng dụng thực tiễn và bảo vệ lập luận trước lớp.`);
      setNewGroupRubric("4đ nội dung kiến thức; 3đ sản phẩm/slide; 2đ thuyết trình; 1đ phối hợp nhóm.");
      setPreviewNotice("Đã tạo gợi ý đề nhóm mẫu tại chỗ.");
      return;
    }
    setIsGeneratingGroupAI(true);
    try {
      // Neu co chon file ly thuyet, doc noi dung de AI bam sat tai lieu that.
      let groupFileContent = "";
      if (newGroupTheoryFile) {
        try { const extracted = await extractRubricFile(newGroupTheoryFile, () => Promise.resolve({ text: "", confidence: 0 })); groupFileContent = (extracted?.text || "").trim(); } catch { groupFileContent = ""; }
        if (!groupFileContent) throw new Error("Khong doc duoc file ly thuyet. Thu file .txt hoac .docx khong bi hong.");
      }
      const res = await fetch("/api/ai-group-suggestion", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newGroupTitle, theory: newGroupTheory, fileContent: groupFileContent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tạo được gợi ý.");
      if (data.description) setNewGroupDesc(data.description);
      if (data.rubric) setNewGroupRubric(data.rubric);
      notify("✅ AI đã gợi ý mô tả nhiệm vụ và ma trận điểm. Cô có thể chỉnh lại trước khi lưu.");
    } catch (error) {
      notify("Lỗi AI: " + (error instanceof Error ? error.message : "không xác định."));
    } finally {
      setIsGeneratingGroupAI(false);
    }
  };

  // --- AI ANALYTICS & BÁO CÁO PHỔ ĐIỂM ---
  const handleRunAIAnalytics = async () => {
    if (submissions.length === 0) {
      notify("Chưa có bài nộp nào để phân tích dữ liệu!");
      return;
    }
    if (previewMode) {
      const pending = submissions.filter((submission) => submission.status !== "graded").length;
      setAnalyticsReport({ summary: `Lớp có ${submissions.length} bài nộp mẫu, trong đó ${pending} bài đang chờ giáo viên duyệt.`, topWeaknesses: ["Ghi đơn vị của đại lượng điện", "Phân biệt điện tích Q và điện dung C", "Diễn giải kết quả thí nghiệm từ số liệu"], flippedClassroomAdvice: "Dành 5 phút đầu giờ cho câu hỏi dự đoán Q–U, sau đó ghép cặp để đối chiếu kết quả phòng thí nghiệm ảo.", remedialAction: "Giao lại một phiếu ngắn về đổi đơn vị và dùng phản hồi từng bước thay vì chỉ thông báo đáp án." });
      setPreviewNotice("Đã tạo báo cáo phân tích mẫu từ dữ liệu xem trước.");
      return;
    }
    setIsAnalyzingClass(true);
    try {
      const res = await fetch('/api/ai-analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissions, activities }),
      });
      const data = await res.json();
      if (data.report) {
        setAnalyticsReport(data.report);
      } else {
        notify("Lỗi phân tích: " + (data.error || "Không có phản hồi"));
      }
    } catch (err: any) {
      notify("Lỗi kết nối AI Analytics: " + err.message);
    } finally {
      setIsAnalyzingClass(false);
    }
  };

  // --- SINH VIÊN & XỬ LÝ NHẬP FILE THÔNG MINH ---
  const addStudentManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingStudent) return;
    // Mục 3: chặn chữ số và ký tự đặc biệt trong họ tên.
    if (containsDigit(newStudentName)) { notify("Họ tên học sinh không được chứa chữ số."); return; }
    if (hasInvalidNameCharacters(newStudentName.trim())) { notify("Họ tên chỉ được chứa chữ cái, khoảng trắng, dấu nháy đơn, dấu chấm hoặc gạch nối."); return; }
    const formattedName = formatVietnameseName(newStudentName);
    const className = studentClassName.normalize("NFC").trim();
    if (!className || className.length > 40) { notify("Tên lớp cần dài từ 1 đến 40 ký tự."); return; }
    if (formattedName.length < 3 || formattedName.length > 120) { notify("Họ tên học sinh cần dài từ 3 đến 120 ký tự."); return; }
    const exists = hasStudentInClass(students, formattedName, className);
    if (exists && !await confirmAction({
      title: `Lớp ${className} đã có hồ sơ tên “${formattedName}”`,
      body: "Nếu đây là hai học sinh khác nhau, hãy tiếp tục để tạo hồ sơ riêng. Hệ thống luôn giữ mã hồ sơ riêng cho từng em.",
      confirmLabel: "Đúng, là học sinh khác",
    })) return;

    if (previewMode) {
      const student = { id: `preview-student-${Date.now()}`, full_name: formattedName, class_name: className };
      setStudents((current) => [...current, student].sort(sortVietnameseNames));
      setNewStudentName(""); setNewStudentBirthDate(""); setPreviewNotice(`Đã thêm ${formattedName} vào danh sách mẫu.`);
      return;
    }

    setIsAddingStudent(true);
    try {
      const response = await fetch("/api/teacher/students", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: formattedName, class_name: className, birth_date: newStudentBirthDate || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không tạo được học sinh.");
      setStudents((current) => [...current.filter((student) => student.id !== result.student.id), result.student].sort(sortVietnameseNames));
      setAccountStudent({ full_name: formattedName });
      setStudentAccountCredentials([{ username: result.credentials.username, password: result.credentials.password, studentName: formattedName }]);
      setStudentPasswordMap((current) => ({ ...current, [result.student.id]: result.credentials.password }));
      setStudentAccountNotice("Tài khoản đã được tạo. Mật khẩu chỉ hiển thị một lần; hãy sao chép hoặc in phiếu cho học sinh.");
      setStudentAccountError("");
      setNewStudentName(""); setNewStudentBirthDate("");
    } catch (error: unknown) {
      notify("Không tạo được học sinh và tài khoản: " + (error instanceof Error ? error.message : "Lỗi kết nối máy chủ."));
    } finally { setIsAddingStudent(false); }
  };
  // Hàm trích xuất và chuẩn hóa danh sách tên từ mảng chuỗi
  const processAndSortNames = (rawList: string[]): string[] => {
    const rows = processAndSortNameRows(rawList.map((fullName) => ({ fullName, studentCode: "" })));
    setImportPreviewCodes(rows.map((row) => row.studentCode));
    return rows.map((row) => row.fullName);
  };

  // Chuẩn hóa danh sách {fullName, studentCode}: làm sạch, loại tên rác/trùng, sắp xếp A-Z theo tên.
  const processAndSortNameRows = (rawRows: Array<{ fullName: string; studentCode: string }>): Array<{ fullName: string; studentCode: string }> => {
    const valid: Array<{ fullName: string; studentCode: string }> = [];
    const seen = new Set<string>();

    rawRows.forEach((row) => {
      const raw = row.fullName;
      if (!raw || typeof raw !== "string") return;
      const clean = raw.trim();
      if (clean.length < 3) return;
      if (isHeaderOrInvalidCell(clean)) return;

      const formatted = formatVietnameseName(clean);
      if (formatted.length > 120) return;
      // Mục 3: bỏ các tên còn chứa chữ số hoặc ký tự đặc biệt.
      if (containsDigit(formatted) || hasInvalidNameCharacters(formatted)) return;
      const words = formatted.split(/\s+/);
      if (words.length >= 2 && !seen.has(formatted.toLowerCase())) {
        seen.add(formatted.toLowerCase());
        valid.push({ fullName: formatted, studentCode: (row.studentCode || "").trim().slice(0, 40) });
      }
    });

    // Sắp xếp theo TÊN (First Name) theo bảng chữ cái tiếng Việt
    return valid.sort((a, b) => sortVietnameseNames(a.fullName, b.fullName));
  };

  // Xử lý tệp Excel / TXT / CSV thông minh
  const handleSmartFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const extension = file.name.toLowerCase().split(".").pop();
    if (!extension || !["xlsx", "csv", "txt"].includes(extension)) { notify("Chỉ hỗ trợ tệp .xlsx, .csv hoặc .txt."); e.target.value = ""; return; }
    if (file.size > 10 * 1024 * 1024) { notify("Tệp danh sách không được vượt quá 10 MB."); e.target.value = ""; return; }
    const isExcel = extension === "xlsx";
    if (isExcel) {
      try {
        if (file.size > 10 * 1024 * 1024) throw new Error("Tệp Excel vượt quá 10 MB.");
        const excelBuffer = await file.arrayBuffer();
        await loadBoundedZip(excelBuffer, "Excel");
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(excelBuffer);
        const sheet = workbook.worksheets[0];
        if (!sheet) throw new Error("Tệp không có trang tính nào.");
        if (sheet.rowCount > 2_000) throw new Error("Tệp Excel danh sách chỉ nhận tối đa 2.000 dòng. Hãy chia danh sách thành nhiều lượt.");
        // Mục 4: đọc theo cột để nhận cả họ tên và mã số sinh viên (nếu có).
        const rowsArray: string[][] = [];
        let processedCells = 0;
        sheet.eachRow((row) => {
          const cells: string[] = [];
          row.eachCell({ includeEmpty: true }, (cell) => {
            processedCells += 1;
            if (processedCells > 20_000) throw new Error("Tệp Excel danh sách chỉ nhận tối đa 20.000 ô có dữ liệu. Hãy chia danh sách thành nhiều lượt.");
            cells.push(cell.text.trim());
          });
          if (cells.some((value) => value)) rowsArray.push(cells);
        });
        // Chuyển bảng Excel thành văn bản phân cách TAB để dùng chung bộ trích xuất.
        const tabText = rowsArray.map((cells) => cells.join("\t")).join("\n");
        const parsedRows = extractStudentRowsFromText(tabText);
        const sortedRows = processAndSortNameRows(parsedRows);
        setImportPreviewCodes(sortedRows.map((row) => row.studentCode));
        const sortedList = sortedRows.map((row) => row.fullName);
        if (sortedList.length === 0) { notify("Không tìm thấy danh sách tên học sinh hợp lệ trong tệp Excel này!"); return; }
        setImportPreviewNames(sortedList);
        setShowImportModal(true);
      } catch (err) {
        notify("Lỗi đọc tệp Excel: " + (err instanceof Error ? err.message : "Tệp không hợp lệ."));
      }
    } else {
      // File văn bản txt/csv
      const reader = new FileReader();
      reader.onerror = () => notify("Không đọc được tệp văn bản. Hãy thử lưu lại dưới dạng UTF-8.");
      reader.onload = (evt) => {
        try {
          const text = evt.target?.result as string;
          const parsedRows = extractStudentRowsFromText(text);
          const sortedRows = processAndSortNameRows(parsedRows);
          setImportPreviewCodes(sortedRows.map((row) => row.studentCode));
          const sortedList = sortedRows.map((row) => row.fullName);
          if (sortedList.length === 0) {
            notify("Không tìm thấy danh sách tên học sinh hợp lệ trong tệp văn bản này!");
            return;
          }
          setImportPreviewNames(sortedList);
          setShowImportModal(true);
        } catch (err: any) {
          notify("Lỗi đọc tệp văn bản: " + err.message);
        }
      };
      reader.readAsText(file);
    }

    // Reset input để có thể chọn lại cùng file nếu muốn
    e.target.value = "";
  };

  // Xử lý khi paste văn bản danh sách
  const handleProcessPastedText = () => {
    if (!pasteNamesText.trim()) {
      notify("Vui lòng dán danh sách tên học sinh vào ô văn bản!");
      return;
    }
    const lines = pasteNamesText.split(/\r?\n/);
    const sortedList = processAndSortNames(lines);
    if (sortedList.length === 0) {
      notify("Không nhận diện được tên học sinh hợp lệ trong đoạn văn bản đã dán!");
      return;
    }
    setImportPreviewNames(sortedList);
    setShowPasteModal(false);
    setShowImportModal(true);
  };

  // Lưu danh sách đã xem trước vào database
  const confirmSaveImportedStudents = async () => {
    if (importPreviewNames.length === 0) return;
    const className = studentClassName.normalize("NFC").trim();
    if (!className || className.length > 40) { notify("Tên lớp cần dài từ 1 đến 40 ký tự."); return; }
    if (previewMode) {
      const duplicateNames = importPreviewNames.filter((name) => hasStudentInClass(students, name, className));
      if (duplicateNames.length && !await confirmAction({
        title: `${duplicateNames.length} tên đã có hồ sơ trong lớp ${className}`,
        body: "Tạo hồ sơ riêng cho các em này? Hãy tiếp tục nếu đây là học sinh khác trùng tên.",
        confirmLabel: "Tạo hồ sơ riêng",
      })) return;
      const incoming = importPreviewNames.map((full_name, index) => ({ id: `preview-import-${Date.now()}-${index}`, full_name, class_name: className }));
      setStudents((current) => [...current, ...incoming].sort(sortVietnameseNames));
      setShowImportModal(false); setImportPreviewNames([]); setImportPreviewCodes([]); setPasteNamesText("");
      setPreviewNotice(`Đã thêm thử ${incoming.length} học sinh vào lớp mẫu.`);
      return;
    }
    const duplicateNames = importPreviewNames.filter((name) => hasStudentInClass(students, name, className));
    if (duplicateNames.length && !await confirmAction({
      title: `${duplicateNames.length} tên đã có hồ sơ trong lớp ${className}`,
      body: "Nếu là học sinh khác nhau, hãy tiếp tục tạo tài khoản riêng cho các em.",
      confirmLabel: "Tiếp tục cấp tài khoản",
    })) return;
    if (importPreviewNames.length > 500) { notify("Mỗi lượt tối đa 500 học sinh."); return; }

    setIsSavingStudents(true);
    try {
      const allResults: Array<{ ok: boolean; student?: any; credentials?: { username: string; password: string }; error?: string; index: number }> = [];
      let importFatalError = "";
      for (let offset = 0; offset < importPreviewNames.length; offset += 100) {
        const batch = importPreviewNames.slice(offset, offset + 100);
        try {
          const response = await fetch("/api/teacher/students/bulk", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              class_name: className,
              students: batch.map((full_name, localIndex) => ({
                full_name,
                student_code: importPreviewCodes[offset + localIndex] || "",
              })),
            }),
          });
          const result = await response.json();
          if (!response.ok) {
            const reason = result.error || `Không nhập được lượt ${Math.floor(offset / 100) + 1}.`;
            allResults.push(...batch.map((_name, index) => ({ index: offset + index, ok: false, error: reason })));
            if ([401, 403, 429].includes(response.status)) { importFatalError = reason; break; }
            continue;
          }
          allResults.push(...result.results.map((row: any) => ({ ...row, index: offset + row.index })));
        } catch (batchError) {
          const reason = batchError instanceof Error ? batchError.message : "Mất kết nối khi nhập lô này.";
          allResults.push(...batch.map((_name, index) => ({ index: offset + index, ok: false, error: reason })));
          importFatalError = reason;
          break;
        }
      }
      const successful = allResults.filter((row) => row.ok && row.student && row.credentials);
      const failed = allResults.filter((row) => !row.ok);
      const newStudents = successful.map((row) => row.student);
      setStudents((current) => {
        const ids = new Set(current.map((student) => student.id));
        return [...current, ...newStudents.filter((student) => !ids.has(student.id))].sort(sortVietnameseNames);
      });
      if (successful.length) {
        setAccountStudent({ full_name: `${successful.length} tài khoản học sinh` });
        setStudentAccountCredentials(successful.map((row) => ({ username: row.credentials!.username, password: row.credentials!.password, studentName: row.student.full_name })));
        setStudentPasswordMap((current) => {
          const next = { ...current };
          for (const row of successful) next[row.student.id] = row.credentials!.password;
          return next;
        });
        setStudentAccountNotice(`Đã tạo ${successful.length} tài khoản. Mật khẩu chỉ hiển thị trong phiên này; hãy sao chép hoặc in ngay.`);
        setStudentAccountError("");
      }
      setShowImportModal(false); setImportPreviewNames([]); setImportPreviewCodes([]); setPasteNamesText("");
      if (failed.length || importFatalError) {
        const summary = failed.slice(0, 8).map((row) => `Dòng ${row.index + 1}: ${row.error || "lỗi không xác định"}`).join("\n");
        notify(`Đã tạo ${successful.length}/${allResults.length} tài khoản. ${failed.length} dòng lỗi.${importFatalError ? `\n${importFatalError}` : ""}${summary ? `\n${summary}` : ""}${failed.length > 8 ? "\n…" : ""}`);
      } else if (!successful.length) notify("Không có tài khoản nào được tạo.");
    } catch (error: unknown) {
      notify("Lỗi nhập danh sách: " + (error instanceof Error ? error.message : "Lỗi kết nối máy chủ."));
    } finally { setIsSavingStudents(false); }
  };
  // Mục 5: xuất Excel toàn bộ danh sách tài khoản để giáo viên gửi về lớp.
  // Chỉ xuất username; với mật khẩu, nếu học sinh đã đổi thì ghi rõ "Đã đổi mật khẩu"
  // thay vì để lộ mật khẩu (bảo mật). Mật khẩu tạm đã tạo xem được ở phiên cấp tài khoản.
  const exportStudentAccountsExcel = async (roster: any[]) => {
    if (!roster.length) { notify("Chưa có học sinh để xuất."); return; }
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "VatLy11";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet("Danh sách tài khoản");
      sheet.columns = [
        { header: "STT", key: "index", width: 6 },
        { header: "Mã số sinh viên", key: "studentCode", width: 18 },
        { header: "Họ và tên", key: "fullName", width: 28 },
        { header: "Lớp", key: "className", width: 10 },
        { header: "Tên đăng nhập", key: "username", width: 24 },
        { header: "Mật khẩu", key: "password", width: 16 },
        { header: "Trạng thái mật khẩu", key: "passwordState", width: 22 },
        { header: "Tài khoản", key: "accountState", width: 16 },
      ];
      sheet.getRow(1).font = { bold: true };
      roster.forEach((student, index) => {
        sheet.addRow({
          index: index + 1,
          studentCode: student.student_code || "",
          fullName: student.full_name || "",
          className: student.class_name || "",
          username: student.username || "",
          // Mật khẩu hiển thị để giáo viên gửi cho học sinh.
          // Nếu học sinh đã tự đổi mật khẩu thì không hiển thị (bảo mật).
          password: student.password_changed ? "—" : (studentPasswordMap[student.id] || ""),
          passwordState: student.password_changed ? "Đã đổi mật khẩu" : (student.auth_user_id ? "Mật khẩu tạm" : "Chưa cấp"),
          accountState: student.auth_user_id ? "Đã cấp" : "Chưa cấp",
        });
      });
      sheet.eachRow((row) => row.eachCell((cell) => { cell.font = { ...(cell.font || {}), name: "Arial" }; }));
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `danh-sach-tai-khoan-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify("Không xuất được file Excel: " + (error instanceof Error ? error.message : "lỗi không xác định."));
    }
  };

  const deleteStudent = async (id: string) => {
    const student = students.find((item) => item.id === id);
    if (!student || studentArchiveBusyId) return;
    const restoring = student.is_active === false;
    if (previewMode) {
      setStudents((current) => current.map((item) => item.id === id ? { ...item, is_active: restoring } : item));
      setPreviewNotice(restoring
        ? "Đã khôi phục thử " + student.full_name + " trong danh sách lớp mẫu."
        : "Đã lưu trữ thử " + student.full_name + "; dữ liệu mẫu vẫn còn trong phiên này.");
      return;
    }
    if (studentArchiveSchemaMissing) {
      notify("Cần áp dụng migration 20261103000200_student_archive.sql trước khi lưu trữ hoặc khôi phục học sinh.");
      return;
    }
    if (!await confirmAction({
      title: restoring ? `Khôi phục ${student.full_name}?` : `Lưu trữ ${student.full_name}?`,
      body: restoring
        ? "Hồ sơ được đưa lại vào danh sách lớp. Cần cấp tài khoản mới trước khi học sinh đăng nhập."
        : "Tài khoản sẽ bị khóa; bài nộp, điểm và lịch sử nhóm vẫn được giữ nguyên.",
      confirmLabel: restoring ? "Khôi phục" : "Lưu trữ",
      danger: !restoring,
    })) return;

    setStudentArchiveBusyId(id);
    const action = restoring ? "khôi phục" : "lưu trữ";
    try {
      const response = await fetch("/api/teacher/students/" + encodeURIComponent(id), { method: restoring ? "PATCH" : "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không thể " + action + " học sinh.");
      setStudents((current) => current.map((item) => item.id === id
        ? { ...item, is_active: restoring, auth_user_id: restoring ? item.auth_user_id : null }
        : item));
      notify(restoring
        ? "Đã khôi phục hồ sơ. Hãy cấp tài khoản mới nếu học sinh cần đăng nhập."
        : "Đã lưu trữ học sinh và khóa tài khoản. Bài nộp, điểm và lịch sử vẫn được giữ.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không thể " + action + " học sinh.");
    } finally {
      setStudentArchiveBusyId(null);
    }
  };
  // Xóa hẳn học sinh (bỏ qua lưu trữ mềm) — dùng khi muốn xóa sạch hồ sơ + lịch sử.
  const hardDeleteStudent = async (id: string) => {
    const student = students.find((item) => item.id === id);
    if (!student || studentArchiveBusyId) return;
    if (previewMode) {
      setStudents((current) => current.filter((item) => item.id !== id));
      setPreviewNotice("Đã xóa hẳn thử " + student.full_name + " trong danh sách lớp mẫu.");
      return;
    }
    if (!await confirmAction({
      title: `Xóa hẳn ${student.full_name}?`,
      body: "Toàn bộ hồ sơ, điểm, bài nộp, nhóm và tin nhắn sẽ bị mất và không thể khôi phục. Dùng “Lưu trữ” nếu muốn giữ lịch sử.",
      confirmLabel: "Xóa hẳn",
      danger: true,
    })) return;
    setStudentArchiveBusyId(id);
    try {
      const response = await fetch("/api/teacher/students/" + encodeURIComponent(id) + "?hard=true", { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không xóa được học sinh.");
      setStudents((current) => current.filter((item) => item.id !== id));
      notify("Đã xóa hẳn " + student.full_name + " khỏi danh sách.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không xóa được học sinh.");
    } finally {
      setStudentArchiveBusyId(null);
    }
  };
  // Đổi tên đăng nhập theo họ tên hiện tại (dùng khi cô vừa sửa tên học sinh).
  const changeStudentUsername = async (student: any) => {
    if (!student?.id || previewMode) return;
    if (!canProvisionStudentAccounts) {
      setPreviewNotice("Cần áp dụng migration tài khoản mới trước khi đổi tên đăng nhập.");
      return;
    }
    const confirmed = await confirmAction({
      title: `Đặt lại tên đăng nhập của ${student.full_name}?`,
      body: `Tên đăng nhập sẽ được tạo lại theo họ tên hiện tại. Tên cũ (${student.username || "chưa có"}) sẽ không dùng được nữa; mật khẩu không đổi.`,
      confirmLabel: "Đặt lại tên đăng nhập",
    });
    if (!confirmed) return;
    setStudentArchiveBusyId(student.id);
    try {
      const response = await fetch(`/api/teacher/students/${encodeURIComponent(student.id)}/username`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: student.full_name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không đổi được tên đăng nhập.");
      const next = result.student;
      setStudents((current: any[]) => current.map((item: any) => item.id === student.id ? { ...item, username: next.username, login_email: next.login_email } : item));
      setPreviewNotice(`Đã đổi tên đăng nhập thành ${next.username}.`);
    } catch (error) {
      setPreviewNotice(error instanceof Error ? error.message : "Không đổi được tên đăng nhập.");
    } finally {
      setStudentArchiveBusyId(null);
    }
  };

  const openStudentAccountModal = (student: any) => {
    if (previewMode || !canProvisionStudentAccounts || student.is_active === false) return;
    setAccountStudent(student);
    setStudentAccountCredentials(null);
    setStudentAccountError("");
    setStudentAccountNotice("");
  };

  const createStudentAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (previewMode || !canProvisionStudentAccounts || !accountStudent?.id || accountStudent.is_active === false || isCreatingStudentAccount) return;
    setIsCreatingStudentAccount(true);
    setStudentAccountError("");
    setStudentAccountNotice("");
    try {
      const response = await fetch("/api/teacher/student-accounts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: accountStudent.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không cấp được tài khoản.");
      setStudentAccountCredentials([{ username: result.credentials.username, password: result.credentials.password, studentName: accountStudent.full_name }]);
      setStudentPasswordMap((current) => ({ ...current, [accountStudent.id]: result.credentials.password }));
      setStudentAccountNotice("Mật khẩu tạm chỉ hiển thị trong lần này. Hãy sao chép hoặc in và gửi riêng cho học sinh.");
      await fetchData();
    } catch (accountError) {
      setStudentAccountError(accountError instanceof Error ? accountError.message : "Không cấp được tài khoản học sinh.");
    } finally { setIsCreatingStudentAccount(false); }
  };

  // RESET MẬT KHẨU 1 CLICK (ưu tiên #7): gọi API đặt lại 6 số + bật đổi mật
  // khẩu lần đầu. Mật khẩu mới hiện ngay trong modal cấp tài khoản sẵn có.
  const resetStudentPassword = async (student: any) => {
    if (previewMode || !canProvisionStudentAccounts || !student?.id) return;
    const ok = await confirmAction({
      title: `Cấp lại mật khẩu cho ${student.full_name}?`,
      body: "Mật khẩu cũ sẽ KHÔNG dùng được nữa. Hệ thống tạo mật khẩu tạm 6 chữ số mới và bắt học sinh đổi ngay ở lần đăng nhập đầu.",
      confirmLabel: "Cấp lại mật khẩu",
    });
    if (!ok) return;
    setIsCreatingStudentAccount(true);
    setStudentAccountError("");
    try {
      const response = await fetch(`/api/teacher/students/${student.id}/reset-password`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không cấp lại được mật khẩu.");
      setAccountStudent(student);
      setStudentAccountCredentials([{ username: String(student.username || student.full_name), password: result.temporaryPassword, studentName: student.full_name }]);
      setStudentPasswordMap((current: Record<string, string>) => ({ ...current, [student.id]: result.temporaryPassword }));
      setStudentAccountNotice("Đã cấp lại mật khẩu. Mật khẩu tạm chỉ hiển thị trong lần này — hãy gửi riêng cho học sinh.");
      await fetchData();
    } catch (resetError) {
      setStudentAccountError(resetError instanceof Error ? resetError.message : "Không cấp lại được mật khẩu.");
    } finally {
      setIsCreatingStudentAccount(false);
    }
  };
  const closeStudentAccountModal = () => {
    setAccountStudent(null);
    setStudentAccountCredentials(null);
    setStudentAccountError("");
    setStudentAccountNotice("");
  };  const handleExcelUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleSmartFileUpload(event);
  };
  // --- TRẮC NGHIỆM & CHAT ---
  const createQuiz = async () => {
    if (!quizTitle.trim()) return notify("Nhập tên bài trắc nghiệm!");
    const validQuestions = newQs.filter((question) => question.question.trim() && question.options.every((option) => option.trim()));
    if (!validQuestions.length) return notify("Cần ít nhất một câu hỏi có đủ bốn lựa chọn.");

    if (previewMode) {
      setQuizzes((current) => [...current, { id: `preview-quiz-${Date.now()}`, title: quizTitle.trim(), activity_id: quizActivity, time_limit: quizTime, question_count: validQuestions.length }]);
      setQuizTitle(""); setNewQs([{ question: "", image_url: "", options: ["", "", "", ""], correct_option: 0, explanation: "" }]);
      setPreviewNotice(`Đã tạo thử bài trắc nghiệm có ${validQuestions.length} câu trong phiên xem trước.`);
      return;
    }

    const { data: quiz, error: quizError } = await supabase.from('quizzes')
      .insert({ activity_id: quizActivity, title: quizTitle.trim(), time_limit: quizTime })
      .select('id').single();
    if (quizError || !quiz) return notify("Không tạo được bài trắc nghiệm: " + (quizError?.message || "lỗi không rõ"));

    for (const question of validQuestions) {
      const { data: savedQuestion, error: questionError } = await supabase.from('quiz_questions')
        .insert({ quiz_id: quiz.id, question: question.question.trim(), image_url: question.image_url || null, options: question.options })
        .select('id').single();
      if (questionError || !savedQuestion) {
        await supabase.from('quizzes').delete().eq('id', quiz.id);
        return notify("Không lưu được câu hỏi: " + (questionError?.message || "lỗi không rõ"));
      }
      const { error: keyError } = await supabase.from('quiz_question_keys').insert({
        question_id: savedQuestion.id,
        correct_option: question.correct_option,
        explanation: question.explanation || null,
      });
      if (keyError) {
        await supabase.from('quizzes').delete().eq('id', quiz.id);
        return notify("Không lưu được đáp án bảo mật: " + keyError.message);
      }
    }

    notify("✅ Tạo bài trắc nghiệm thành công!");
    setQuizTitle("");
    setNewQs([{ question: "", image_url: "", options: ["", "", "", ""], correct_option: 0, explanation: "" }]);
    fetchData();
  };

  // --- SỬA / XÓA / HOÀN TÁC BÀI TRẮC NGHIỆM ---
  const openQuizEditor = async (quiz: any) => {
    if (previewMode) {
      setEditingQuiz({ ...quiz, questions: [{ question: quiz.title, image_url: "", options: ["", "", "", ""], correct_option: 0, explanation: "" }] });
      return;
    }
    try {
      const [{ data: questionRows, error: questionsError }, { data: keyRows }] = await Promise.all([
        supabase.from("quiz_questions").select("id,question,image_url,options").eq("quiz_id", quiz.id).order("id"),
        supabase.from("quiz_question_keys").select("question_id,correct_option,explanation"),
      ]);
      if (questionsError) throw questionsError;
      const keyByQuestion = new Map((keyRows || []).map((row: any) => [String(row.question_id), row]));
      const questions = (questionRows || []).map((row: any) => {
        const key: any = keyByQuestion.get(String(row.id));
        return {
          question: row.question || "",
          image_url: row.image_url || "",
          options: Array.isArray(row.options) ? row.options : ["", "", "", ""],
          correct_option: key?.correct_option ?? 0,
          explanation: key?.explanation || "",
        };
      });
      setEditingQuiz({ ...quiz, questions: questions.length ? questions : [{ question: "", image_url: "", options: ["", "", "", ""], correct_option: 0, explanation: "" }] });
    } catch (error) {
      notify("Không tải được câu hỏi của bài trắc nghiệm: " + (error instanceof Error ? error.message : "lỗi không rõ."));
    }
  };

  const saveQuizEdit = async () => {
    if (!editingQuiz || isSavingQuizEdit) return;
    const validQuestions = (editingQuiz.questions || []).filter((question: any) => question.question.trim() && question.options.every((option: string) => option.trim()));
    if (!validQuestions.length) { notify("Cần ít nhất một câu hỏi có đủ bốn lựa chọn."); return; }
    if (!editingQuiz.title.trim()) { notify("Nhập tiêu đề bài trắc nghiệm."); return; }
    setIsSavingQuizEdit(true);
    try {
      if (previewMode) {
        setQuizzes((current) => current.map((quiz) => quiz.id === editingQuiz.id ? { ...quiz, title: editingQuiz.title.trim(), activity_id: editingQuiz.activity_id, time_limit: editingQuiz.time_limit, question_count: validQuestions.length } : quiz));
        setEditingQuiz(null);
        setPreviewNotice("Đã lưu thử thay đổi bài trắc nghiệm trong phiên xem trước.");
        return;
      }
      const { error: updateError } = await supabase.from("quizzes").update({ title: editingQuiz.title.trim(), activity_id: editingQuiz.activity_id || null, time_limit: editingQuiz.time_limit }).eq("id", editingQuiz.id);
      if (updateError) throw updateError;
      // Thay toàn bộ câu hỏi: xóa cũ rồi thêm mới (đơn giản, tránh sai lệch đáp án bảo mật).
      const { error: deleteQuestionsError } = await supabase.from("quiz_questions").delete().eq("quiz_id", editingQuiz.id);
      if (deleteQuestionsError) throw deleteQuestionsError;
      for (const question of validQuestions) {
        const { data: savedQuestion, error: questionError } = await supabase.from("quiz_questions")
          .insert({ quiz_id: editingQuiz.id, question: question.question.trim(), image_url: question.image_url || null, options: question.options })
          .select("id").single();
        if (questionError || !savedQuestion) throw new Error(questionError?.message || "Không lưu được câu hỏi.");
        const { error: keyError } = await supabase.from("quiz_question_keys").insert({ question_id: savedQuestion.id, correct_option: question.correct_option, explanation: question.explanation || null });
        if (keyError) throw new Error(keyError.message);
      }
      setEditingQuiz(null);
      await fetchData();
    } catch (error) {
      notify("Không lưu được thay đổi: " + (error instanceof Error ? error.message : "lỗi không rõ."));
    } finally {
      setIsSavingQuizEdit(false);
    }
  };

  const deleteQuiz = async (quiz: any) => {
    if (!await confirmAction({
      title: `Ẩn/xóa bài trắc nghiệm “${quiz.title}”?`,
      body: "Bài trắc nghiệm sẽ vào Thùng rác; kết quả làm bài của học sinh vẫn được giữ và có thể hoàn tác.",
      confirmLabel: "Chuyển vào thùng rác",
    })) return;
    if (previewMode) {
      setQuizzes((current) => current.filter((item) => item.id !== quiz.id));
      setUndoBanner({ kind: "quiz", label: quiz.title, payload: quiz });
      return;
    }
    const previous = quizzes.find((item) => item.id === quiz.id) || quiz;
    const { error } = await supabase.from("quizzes").update({ archived_at: new Date().toISOString() }).eq("id", quiz.id);
    if (error) { notify("Không xóa được bài trắc nghiệm: " + error.message); return; }
    setQuizzes((current) => current.filter((item) => item.id !== quiz.id));
    setUndoBanner({ kind: "quiz", label: quiz.title, payload: previous });
  };

  const restoreQuiz = async (backup: any) => {
    setUndoBanner(null);
    if (!backup) return;
    if (previewMode) {
      setQuizzes((current) => [backup, ...current.filter((item) => item.id !== backup.id)]);
      return;
    }
    const { error } = await supabase.from("quizzes").update({ archived_at: null }).eq("id", backup.id);
    if (error) { notify("Không hoàn tác được: " + error.message); return; }
    await fetchData();
  };
  const exportExcelReport = async () => {
    if (isExportingReport) return;
    setIsExportingReport(true);
    setReportExportError("");
    setReportExportSuccess("");
    try {
      const result = await exportClassReport({
        previewMode,
        students,
        activities,
        submissions,
        groupAssignments,
        groupSubmissions,
        reportClassFilter,
      });
      setReportExportSuccess(previewMode
        ? "Đã xuất báo cáo từ dữ liệu mẫu."
        : `Đã tải báo cáo Excel: ${result.sheetCount} sheet, ${result.rowCount.toLocaleString("vi-VN")} dòng.`);
    } catch (error) {
      setReportExportError(error instanceof Error ? error.message : "Không thể tạo báo cáo. Hãy thử lại sau.");
    } finally {
      setIsExportingReport(false);
    }
  };
  const currentSubmissions = selectedGradingAct ? submissions.filter(s => s.activity_id === selectedGradingAct.id) : [];
  const currentGroupSubs = expandedGroupAct ? groupSubmissions.filter(s => s.assignment_id === expandedGroupAct) : [];
  const newActivityChapters = curriculumChapters.filter((chapter) => chapter.course_id === newActCourseId);
  // Khi đang mở một lớp cụ thể (activeClassName), danh sách lớp học sinh chỉ gồm học sinh của lớp đó.
  const classScopedStudents = activeClassName
    ? activeStudents.filter((student: any) => student.class_name === activeClassName)
    : activeStudents;
  const currentRoster = classScopedStudents;
  const studentClassOptions = getStudentClassNames(activeStudents);
  const visibleStudents = filterStudentRoster(currentRoster, activeClassName ? "" : studentClassFilter, searchTerm);
  const groupTargetCount = newGroupClassName === "__all__" ? activeStudents.length : newGroupClassName === "__choose__" ? 0 : filterStudentRoster(activeStudents, newGroupClassName, "").length;

  // Thống kê phổ điểm
  const gradedSubs = submissions.filter(s => s.ai_score !== null && s.ai_score !== -1);
  const excellentCount = gradedSubs.filter(s => s.ai_score >= 8).length;
  const goodCount = gradedSubs.filter(s => s.ai_score >= 6.5 && s.ai_score < 8).length;
  const avgCount = gradedSubs.filter(s => s.ai_score >= 5 && s.ai_score < 6.5).length;
  const weakCount = gradedSubs.filter(s => s.ai_score < 5).length;

  // Bảng điểm trực quan (heatmap): điểm cuối cùng (cô duyệt > AI) theo từng học sinh × hoạt động.
  // Không dùng useMemo thủ công: React Compiler (Next 16) tự memo hóa phần render này.
  const heatmapScores: Record<string, Record<number, number | null>> = {};
  for (const student of activeStudents) heatmapScores[student.id] = {};
  for (const sub of submissions) {
    const score = sub.final_score ?? (sub.ai_score !== null && sub.ai_score !== -1 ? sub.ai_score : null);
    if (score === null || !heatmapScores[sub.student_id]) continue;
    const numeric = Number(score);
    if (!Number.isFinite(numeric)) continue;
    const previous = heatmapScores[sub.student_id][sub.activity_id];
    if (previous === undefined || previous === null) heatmapScores[sub.student_id][sub.activity_id] = numeric;
  }
  const heatmapActivities = activities.map((act: any) => ({ id: act.id, title: act.title })).slice(0, 12);

  return (
    <div className="vl-shell">
      {previewMode && <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950 shadow-lg"><p>Đang xem dashboard tương tác với dữ liệu mẫu. Có thể mở tab, thu gọn, lọc và nhập thử; các thao tác ghi/AI sẽ không chạm dữ liệu thật.</p>{previewNotice && <p role="status" className="mt-2 border-t border-amber-200 pt-2 font-normal">{previewNotice}</p>}</div>}
      <TeacherSidebar
        activeTab={activeTab}
        navigateToTab={navigateToTab}
        counts={{ activities: activities.length, groups: groupAssignments.length, messages: 0, pendingQuestions: pendingQuestionCount, regrade: submissions.filter(s => s.ai_score === null || s.ai_score === -1).length, students: activeStudents.length }}
        previewMode={previewMode}
        onLogout={handleLogout}
        classSummary="Bảng điều khiển"
        teacherName={teacherProfile.fullName}
        teacherEmail={teacherProfile.email}
      />

      {/* CONTENT AREA CHÍNH */}
      <div className="vl-main min-w-0 flex-1 relative" style={{ padding: "26px 30px 90px" }}>
        {!previewMode && dataLoadIssues.length > 0 && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm"><div><p className="font-bold">Chưa tải được đầy đủ dữ liệu lớp.</p><p className="mt-1 text-xs">Mục lỗi: {dataLoadIssues.join(", ")}. Danh sách trống lúc này có thể do kết nối hoặc quyền Supabase, không có nghĩa là dữ liệu đã bị xóa.</p></div><button type="button" onClick={() => void fetchData()} className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold hover:bg-amber-100"><RefreshCw className="h-4 w-4" />Tải lại dữ liệu</button></div>}
        {undoBanner && (
          <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800 shadow-sm">
            <p className="flex items-center gap-2"><Undo className="h-4 w-4 text-slate-600" /> Đã xóa <b>{undoBanner.kind === "quiz" ? "bài trắc nghiệm" : "bài tập nhóm"} “{undoBanner.label}”.</b> Dữ liệu và kết quả làm bài vẫn được giữ.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => { if (undoBanner.kind === "quiz") void restoreQuiz(undoBanner.payload); else void restoreGroupAssignment(undoBanner.payload); }} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-black"><Undo className="h-3.5 w-3.5" /> Hoàn tác</button>
              <button type="button" onClick={() => setUndoBanner(null)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">Đóng</button>
            </div>
          </div>
        )}


        {/* 1b. TAB BẢNG CHẤM NHANH — duyệt mọi bài chờ trong 1 trang (ưu tiên #3) */}
        {activeTab === 'quick-grading' && (
          <TeacherQuickGradingBoard
            submissions={submissions}
            activities={activities.map((act: any) => ({ id: act.id, title: act.title }))}
            pendingCount={submissions.filter((s) => s.final_score == null).length}
            isGrading={gradingId}
            onGradeWithAI={gradeWithAI}
            onSaveTeacherGrade={saveTeacherGrade}
            formatTime={formatTime}
            getAvatar={getAvatar}
            privateFileHref={privateFileHref}
          />
        )}

        {/* 1. TAB TRANG CHỦ GIÁO VIÊN */}
        {activeTab === 'home' && (
          <TeacherHome previewMode={previewMode} onNavigateTab={navigateToTab} />
        )}

        {activeTab === 'resources' && <ResourceLibrary previewMode={previewMode} activities={activities} />}

        {activeTab === 'curriculum' && <CurriculumManager previewMode={previewMode} />}

        {/* 2. TAB AI ANALYTICS & BÁO CÁO PHỔ ĐIỂM */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            <TeacherAnalyticsTab
              excellentCount={excellentCount}
              goodCount={goodCount}
              avgCount={avgCount}
              weakCount={weakCount}
              isAnalyzing={isAnalyzingClass}
              report={analyticsReport}
              onRunAnalysis={handleRunAIAnalytics}
            />
            <ScoreHeatmap students={activeStudents} activities={heatmapActivities} scores={heatmapScores} />
          </div>
        )}

        {/* 3. TAB BÀI HỌC CÁ NHÂN & GỘP BÀI TẬP */}
        {activeTab === 'activities' && (
          <div className="space-y-6 w-full animate-in fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-extrabold text-slate-900">Quản lý Bài học Cá nhân ({activities.length})</h2>
                <p className="text-slate-500 text-sm mt-1">Chỉnh sửa nội dung, đính kèm tài liệu, cài ma trận điểm hoặc gộp các bài học lại với nhau.</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => navigateToTab('create_activity')}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Tạo bài tập mới
                </button>
                {selectedActsToMerge.length >= 2 && (
                  <button
                    onClick={() => {
                      const selectedObjs = activities.filter(a => selectedActsToMerge.includes(a.id));
                      setMergeTitle(`Tổng hợp: ${selectedObjs.map(a => a.title).join(" + ")}`);
                      setShowMergeModal(true);
                    }}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-2 animate-bounce"
                  >
                    <Merge className="w-4 h-4" /> Gộp ({selectedActsToMerge.length}) bài đã chọn
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 flex items-center justify-between text-xs text-blue-900">
              <span>💡 Tích chọn vào các ô vuông ở góc mỗi bài học để <strong>Gộp 2 hoặc nhiều bài thành 1 bài duy nhất</strong>.</span>
              {selectedActsToMerge.length > 0 && (
                <button onClick={() => setSelectedActsToMerge([])} className="text-blue-700 underline font-semibold">
                  Hủy chọn ({selectedActsToMerge.length})
                </button>
              )}
            </div>

            <CapacitanceLabSettings previewMode={previewMode} />
            {/* Danh sách bài tập */}
            <div className="space-y-3">
              {activities.map(act => {
                const isSelectedForMerge = selectedActsToMerge.includes(act.id);
                return (
                  <div key={act.id} className={`bg-white rounded-2xl shadow-sm border transition-all ${
                    isSelectedForMerge ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-slate-200/80 hover:border-slate-300'
                  }`}>
                    <div className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => toggleSelectActToMerge(act.id)}
                          className="text-slate-400 hover:text-indigo-600 transition-colors"
                        >
                          {isSelectedForMerge ? (
                            <CheckSquare className="w-5 h-5 text-indigo-600" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-300" />
                          )}
                        </button>
                        <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm shrink-0">
                          {act.id}
                        </div>
                        <div onClick={() => setExpandedAct(expandedAct === act.id ? null : act.id)} className="cursor-pointer">
                          <h3 className="font-bold text-base text-slate-800">{act.title}</h3>
                          <p className="text-xs text-slate-500">
                            {act.description || "Chưa có mô tả"} • {act.deadline ? `Hạn: ${new Date(act.deadline).toLocaleString('vi-VN')}` : "Không giới hạn hạn nộp"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (expandedAct === act.id) {
                              setExpandedAct(null);
                              return;
                            }
                            setExpandedAct(act.id);
                            setEditRubricText(act.grading_rubric || "");
                            setEditRubricFile(null);
                            setEditRubricFileName(act.rubric_document_name || "");
                            setEditRubricImportError("");
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                        >
                          {expandedAct === act.id ? "Đóng" : "Sửa bài"}
                        </button>
                        <button
                          onClick={() => deleteActivity(act.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                          title="Xóa bài tập này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Form chỉnh sửa bài học */}
                    {expandedAct === act.id && (
                      <form onSubmit={(e) => saveActivity(act.id, e)} className="p-6 border-t bg-slate-50/70 space-y-4 rounded-b-2xl">
                        <div className="grid md:grid-cols-2 gap-4">
                          <div>
                            <label className="text-xs font-bold text-slate-700 block mb-1">Tên bài học</label>
                            <input name="title" defaultValue={act.title} className="w-full p-2.5 border rounded-xl bg-white outline-none text-sm" required />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-slate-700 block mb-1">Mô tả ngắn</label>
                            <input name="desc" defaultValue={act.description || ""} className="w-full p-2.5 border rounded-xl bg-white outline-none text-sm" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-slate-700 block mb-1">Link Video bài giảng (YouTube / Drive)</label>
                            <input name="video" defaultValue={act.video_url || ""} placeholder="https://..." className="w-full p-2.5 border rounded-xl bg-white outline-none text-sm" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-slate-700 block mb-1">Hạn nộp bài</label>
                            <input type="datetime-local" name="deadline" defaultValue={act.deadline ? new Date(act.deadline).toISOString().slice(0, 16) : ""} className="w-full p-2.5 border rounded-xl bg-white outline-none text-sm" />
                          </div>
                        </div>

                        <label className="flex items-center gap-3 rounded-xl border bg-white p-3 text-sm font-semibold text-slate-700">
                          <input type="checkbox" name="accepting_submissions" defaultChecked={act.accepting_submissions !== false} className="h-4 w-4 accent-blue-600" />
                          Cho phép học sinh nộp bài cho hoạt động này
                        </label>

                        <div>
                          <label className="text-xs font-bold text-slate-700 block mb-1">Ma trận điểm (Rubric) cho bài này</label>
                          <RubricEditor
                            id={`edit-rubric-${act.id}`}
                            compact
                            value={editRubricText}
                            onChange={setEditRubricText}
                            onImportFile={(file) => void handleEditActivityRubricFile(file)}
                            fileName={editRubricFileName}
                            importError={editRubricImportError}
                            isImporting={isImportingEditRubric}
                            disabled={savingActivityId === act.id}
                            savedFileName={editRubricFile ? null : act.rubric_document_name}
                            onDownloadSavedFile={() => void downloadRubricDocument(act)}
                            onClearFile={() => {
                              if (editRubricFile) {
                                // Xóa bản nháp đang nhập (chưa lưu)
                                setEditRubricText(""); setEditRubricFile(null); setEditRubricFileName(""); setEditRubricImportError("");
                              } else if (act.rubric_document_name) {
                                // Xóa hẳn file gốc đã lưu trên Storage
                                void (async () => {
                                  setEditRubricText(""); setEditRubricFile(null); setEditRubricFileName(""); setEditRubricImportError("");
                                  try {
                                    await supabase.storage.from("activity-documents").remove([act.rubric_document_path || act.rubric_document_name]);
                                    await supabase.from("activities").update({ rubric_document_name: null, rubric_document_path: null }).eq("id", act.id);
                                    setActivities((current) => current.map((row) => row.id === act.id ? { ...row, rubric_document_name: null, rubric_document_path: null } : row));
                                    setPreviewNotice(`Đã xóa file ma trận gốc của bài ${act.id}.`);
                                  } catch {
                                    setPreviewNotice("Không xóa được file ma trận gốc, thử lại.");
                                  }
                                })();
                              }
                            }}
                          />
                          {editRubricFile && !rubricDocumentSchemaReady && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Cần migration 20261031002700_rubric_document_import.sql để lưu file gốc ma trận.</p>}
                        </div>

                        <div className="flex flex-wrap gap-4 items-center pt-2">
                          <label className={`bg-blue-50 text-blue-700 border border-blue-200 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${uploadingDocumentActivityId === act.id ? "cursor-wait opacity-60" : "hover:bg-blue-100 cursor-pointer"}`} aria-disabled={uploadingDocumentActivityId === act.id}>
                            <Upload className="w-4 h-4"/> {uploadingDocumentActivityId === act.id ? "Đang tải và lưu…" : "Tải tệp tài liệu / Phiếu bài"}
                            <input type="file" className="hidden" disabled={uploadingDocumentActivityId === act.id} onChange={(e) => void handleUploadFile(e, act.id)} />
                          </label>
                          {act.document_url && (
                            <a href={privateFileHref(act.document_url)} target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline text-xs font-semibold flex items-center gap-1">
                              <ExternalLink className="w-3.5 h-3.5" /> Xem tệp tài liệu hiện tại
                            </a>
                          )}
                          <button type="submit" disabled={savingActivityId === act.id || isImportingEditRubric} className="ml-auto bg-blue-600 hover:bg-blue-700 disabled:cursor-wait disabled:opacity-50 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-2">
                            <Save className="w-4 h-4"/> {savingActivityId === act.id ? "Đang lưu…" : "Lưu thay đổi"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Modal Xác nhận Gộp bài */}
            {showMergeModal && (
              <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl space-y-5 animate-in fade-in">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                      <Merge className="w-5 h-5 text-indigo-600" /> Xác nhận gộp {selectedActsToMerge.length} bài học
                    </h3>
                    <button onClick={() => setShowMergeModal(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Các bài học được chọn: <strong>{selectedActsToMerge.join(", ")}</strong> sẽ được hợp nhất thành 1 bài duy nhất. Các bài tập con sẽ được dọn dẹp và bài nộp của học sinh sẽ được chuyển vào bài mới.
                  </p>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Tên bài sau khi gộp</label>
                      <input
                        value={mergeTitle}
                        onChange={(e) => setMergeTitle(e.target.value)}
                        className="w-full p-3 border rounded-xl outline-none text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Mô tả bài gộp (tùy chọn)</label>
                      <textarea
                        value={mergeDesc}
                        onChange={(e) => setMergeDesc(e.target.value)}
                        className="w-full p-3 border rounded-xl outline-none text-sm h-20"
                        placeholder="Nội dung tóm tắt..."
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      onClick={() => setShowMergeModal(false)}
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      onClick={executeMergeActivities}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md"
                    >
                      Thực hiện gộp ngay
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. TAB TẠO BÀI TẬP MỚI */}
        {activeTab === 'create_activity' && (
          <TeacherCreateActivityTab previewMode={previewMode} onCreated={() => fetchData()} onNavigateTab={navigateToTab} />
        )}

        {/* 5. TAB BÀI TẬP NHÓM & TÀI LIỆU NHÓM */}
        {activeTab === 'group_assignments' && (
          <div className="space-y-6 w-full animate-in fade-in">
            <div>
              <h2 className="text-3xl font-extrabold text-slate-900">Quản lý Bài tập Nhóm</h2>
              <p className="text-slate-500 text-sm mt-1">Tạo bài tập nhóm, đính kèm tài liệu nghiên cứu, ma trận điểm và phân bổ thành viên.</p>
            </div>

            <form onSubmit={createGroupAssignment} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200/80 space-y-4">
              <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-orange-600" /> Tạo bài tập nhóm mới
              </h3>

              <div className="grid md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Tên bài tập nhóm *</label>
                  <input value={newGroupTitle} onChange={e => setNewGroupTitle(e.target.value)} placeholder="Nhập tên bài tập nhóm..." className="w-full border p-2.5 rounded-xl text-sm outline-none bg-slate-50/50" required />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Hạn chót nộp bài</label>
                  <input type="datetime-local" value={newGroupDeadline} onChange={e => setNewGroupDeadline(e.target.value)} className="w-full border p-2.5 rounded-xl text-sm outline-none bg-slate-50/50" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Lớp nhận bài *</label>
                  <select required value={newGroupClassName} onChange={(event) => setNewGroupClassName(event.target.value)} className="w-full border p-2.5 rounded-xl text-sm outline-none bg-slate-50/50">
                    <option value="__choose__" disabled>Chọn lớp…</option>
                    <option value="__all__">Tất cả lớp</option>
                    {studentClassOptions.map((className) => <option key={className} value={className}>{className}</option>)}
                  </select>
                  <p className="mt-1 text-[10px] text-slate-500">Sẽ phân {groupTargetCount} học sinh vào nhóm.</p>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Mô tả / Yêu cầu nhiệm vụ của các nhóm</label>
                <textarea value={newGroupDesc} onChange={e => setNewGroupDesc(e.target.value)} placeholder="Yêu cầu cụ thể của từng nhóm..." className="w-full border p-2.5 rounded-xl text-sm outline-none bg-slate-50/50 h-20" />
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-2">
                <label className="text-xs font-bold text-indigo-900 block">Nội dung lý thuyết / tài liệu tham chiếu cho AI đọc (không bắt buộc)</label>
                <textarea value={newGroupTheory} onChange={e => setNewGroupTheory(e.target.value)} placeholder="Dán nội dung lý thuyết hoặc yêu cầu để AI gợi ý đề nhóm sát hơn..." className="w-full border border-indigo-200 p-2.5 rounded-xl text-sm outline-none bg-white h-20" />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50">
                    <UploadCloud className="h-4 w-4" /> Tải file lý thuyết (AI đọc nội dung)
                    <input type="file" accept=".txt,.md,.csv,.docx,.xlsx,.pdf,image/png,image/jpeg,image/webp" onChange={(e) => setNewGroupTheoryFile(e.target.files?.[0] || null)} className="hidden" />
                  </label>
                  {newGroupTheoryFile ? <span className="text-[11px] text-indigo-700">Đã chọn: {newGroupTheoryFile.name} <button type="button" onClick={() => setNewGroupTheoryFile(null)} className="ml-1 font-bold text-rose-600">×</button></span> : <span className="text-[10px] text-indigo-500">Hỗ trợ TXT, Word, Excel, PDF, ảnh (tối đa 10 MB)</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void handleGenerateGroupWithAI()} disabled={isGeneratingGroupAI} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-indigo-700 hover:to-indigo-700 disabled:opacity-50">
                    <Sparkles className="h-4 w-4" /> {isGeneratingGroupAI ? "AI đang soạn đề nhóm..." : "AI gợi ý đề nhóm + ma trận từ nội dung trên"}
                  </button>
                  <span className="text-[10px] text-indigo-600">AI dựa vào tên bài tập, nội dung lý thuyết hoặc file để gợi ý mô tả nhiệm vụ + ma trận.</span>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4 p-4 rounded-2xl bg-orange-50/40 border border-orange-100">
                <div>
                  <label className="text-xs font-bold text-orange-900 block mb-1 flex items-center gap-1.5">
                    <ExternalLink className="w-4 h-4 text-orange-600" /> Link tệp tài liệu / Đề bài nhóm (Drive / PDF)
                  </label>
                  <input
                    type="url"
                    value={newGroupDocUrl}
                    onChange={e => setNewGroupDocUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full border border-orange-200 p-2.5 rounded-xl text-sm outline-none bg-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-orange-900 block mb-1 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-orange-600" /> Ma trận điểm (Rubric) bài nhóm
                  </label>
                  <input
                    type="text"
                    value={newGroupRubric}
                    onChange={e => setNewGroupRubric(e.target.value)}
                    placeholder="Nhập ma trận điểm..."
                    className="w-full border border-orange-200 p-2.5 rounded-xl text-sm outline-none bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1">Số nhóm</label>
                    <input type="number" value={numGroups} onChange={e => setNumGroups(Number(e.target.value))} className="border p-2 rounded-xl w-24 text-sm" min="1" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1">Tối đa SV/Nhóm</label>
                    <input type="number" value={maxStudentsPerGroup} onChange={e => setMaxStudentsPerGroup(Number(e.target.value))} className="border p-2 rounded-xl w-24 text-sm" min="1" />
                  </div>
                </div>
                <button type="submit" className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-2">
                  <Plus className="w-4 h-4"/> Tạo bài & Phân nhóm tự động
                </button>
              </div>
            </form>

            <div className="space-y-4">
              {groupAssignments.length === 0 && (
                <div className="bg-white p-12 rounded-3xl text-center text-slate-400 text-sm">
                  Chưa có bài tập nhóm nào được tạo.
                </div>
              )}
              {groupAssignments.map(gAct => (
                <div key={gAct.id} className={`bg-white rounded-2xl shadow-sm border transition-all ${expandedGroupAct === gAct.id ? 'border-orange-400 ring-1 ring-orange-200' : 'border-slate-200'}`}>
                  <div className="p-5 flex items-center justify-between bg-slate-50/50 rounded-t-2xl">
                    <div>
                      <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                        <Layers className="w-5 h-5 text-orange-600" /> {gAct.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {gAct.description || "Không có mô tả"} • Lớp: {gAct.class_name || "Tất cả lớp"} • Hạn: {gAct.deadline ? new Date(gAct.deadline).toLocaleString('vi-VN') : 'Không giới hạn'}
                      </p>
                      {gAct.document_url && (
                        <a href={gAct.document_url} target="_blank" onClick={e => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs text-blue-600 underline font-semibold mt-1">
                          <ExternalLink className="w-3.5 h-3.5" /> Xem tài liệu đề tài nhóm
                        </a>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={(e) => { e.stopPropagation(); setEditingGroup({ ...gAct }); }} className="inline-flex items-center gap-1 rounded-xl bg-white border border-blue-200 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50" title="Sửa bài nhóm">
                        <Pencil className="w-3.5 h-3.5"/> Sửa
                      </button>
                      <button type="button" disabled={savingGroupRubricId === gAct.id} onClick={(e) => { e.stopPropagation(); deleteGroupAssignment(gAct.id); }} className="text-slate-400 hover:text-rose-600 p-2 disabled:opacity-40" title="Xóa bài nhóm (có thể hoàn tác)">
                        <Trash2 className="w-4 h-4"/>
                      </button>
                      <button type="button" aria-expanded={expandedGroupAct === gAct.id} aria-controls={`group-details-${gAct.id}`} onClick={() => toggleExpandGroupAct(gAct.id)} className="px-3 py-1.5 bg-orange-100 text-orange-700 rounded-xl text-xs font-bold">
                        {expandedGroupAct === gAct.id ? "Thu gọn" : "Chi tiết & Chấm điểm"}
                      </button>
                    </div>
                  </div>

                  {expandedGroupAct === gAct.id && (
                    <div id={`group-details-${gAct.id}`} className="border-t border-slate-100 p-6 space-y-6">
                      <div>
                        <h4 className="font-bold text-slate-800 mb-3 flex items-center gap-2 text-sm">
                          <Users className="w-4 h-4 text-orange-600"/> Danh sách thành viên từng nhóm
                        </h4>
                        <div className="flex flex-wrap items-center gap-3 mb-4 bg-slate-50 p-4 rounded-2xl border">
                          <button type="button" disabled={regroupingAssignmentId !== null} onClick={() => void createGroupsForAssignment(gAct.id, false)} className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm disabled:cursor-wait disabled:opacity-60">
                            {regroupingAssignmentId === gAct.id ? "Đang chia nhóm…" : "Phân nhóm theo danh sách"}
                          </button>
                          <button type="button" disabled={regroupingAssignmentId !== null} onClick={() => void createGroupsForAssignment(gAct.id, true)} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:cursor-wait disabled:opacity-60">
                            <Shuffle className="w-4 h-4"/> Chia nhóm ngẫu nhiên
                          </button>
                        </div>
                        {groupDetailsError && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"><span>Không tải được danh sách nhóm: {groupDetailsError}</span><button type="button" onClick={() => void fetchGroupDetails(gAct.id)} className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold hover:bg-rose-100">Tải lại</button></div>}
                        <div className="grid md:grid-cols-4 gap-4">
                          {currentGroupMembers.map(g => (
                            <div key={g.id} className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
                              <div className="mb-2 flex items-center gap-2 border-b pb-2">
                                {renamingGroupId === g.id ? <><input autoFocus value={groupNameDraft} maxLength={60} onChange={(event) => setGroupNameDraft(event.target.value)} aria-label="Tên nhóm mới" className="min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-xs" /><button type="button" onClick={() => void renameGroup(g)} className="rounded-lg bg-blue-700 px-2 py-1.5 text-[10px] font-bold text-white">Lưu</button><button type="button" onClick={() => { setRenamingGroupId(null); setGroupNameDraft(""); }} className="rounded-lg border px-2 py-1.5 text-[10px]">Hủy</button></> : <><h5 className="min-w-0 flex-1 truncate font-bold text-sm text-orange-700">{g.group_name || `Nhóm ${g.group_number}`}</h5><button type="button" onClick={() => beginRenameGroup(g)} className="shrink-0 rounded-lg border px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">Sửa tên</button></>}
                              </div>
                              <ul className="space-y-1.5">
                                {g.group_assignment_members.map((m: any) => (
                                  <li key={m.id} className="text-xs flex items-center gap-2 text-slate-700">
                                    <div className="w-5 h-5 rounded-full bg-slate-200 text-[10px] flex items-center justify-center font-bold">
                                      {getAvatar(m.students?.full_name)}
                                    </div>
                                    <span className="truncate">{m.students?.full_name || "Học sinh"}</span>
                                  </li>
                                ))}
                                {g.group_assignment_members.length === 0 && <li className="text-xs text-slate-400 italic">Trống</li>}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="border-t pt-5">
                        <h4 className="font-bold text-slate-800 mb-3 flex items-center gap-2 text-sm">
                          <FileText className="w-4 h-4 text-orange-600"/> Bài nộp từ các nhóm ({currentGroupSubs.length})
                        </h4>
                        <div className="mb-4">
                          <label className="font-bold text-xs text-slate-700 block mb-1">Ma trận chấm điểm nhóm:</label>
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-3 py-2 text-[11px] font-bold text-orange-800 hover:bg-orange-50">
                              <Upload className="h-3.5 w-3.5" />
                              {isImportingGroupRubric ? "Đang đọc file…" : "Nhập tài liệu ma trận"}
                              <input type="file" accept=".txt,.md,.csv,.docx,.xlsx,.pdf,.png,.jpg,.jpeg,.webp" disabled={isImportingGroupRubric || savingGroupRubricId !== null || loadingGroupDetailsId === gAct.id} onChange={(event) => void handleGroupRubricFileUpload(event, gAct.id)} className="hidden" />
                            </label>
                            {gAct.rubric_document_path && <button type="button" onClick={() => void downloadGroupRubricDocument(gAct)} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"><Download className="h-3.5 w-3.5" /> Tải file gốc</button>}
                            {groupRubricFileName && <span className="min-w-0 truncate text-[11px] text-slate-600">{isImportingGroupRubric ? "Đang trích xuất: " : "Ma trận từ file: "}{groupRubricFileName}</span>}
                          </div>
                          {loadingGroupDetailsId === gAct.id && <p role="status" className="mb-2 rounded-lg bg-blue-50 px-3 py-2 text-[11px] text-blue-900">Đang tải danh sách nhóm và ma trận đã lưu…</p>}
                          {groupRubricFile && !groupRubricDocumentSchemaReady && <p role="status" className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-900">File gốc sẽ được lưu sau khi áp dụng migration 20261101000100_group_rubric_documents.sql.</p>}
                          {groupRubricImportError && <p role="alert" className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-900">{groupRubricImportError}</p>}
                          <div className="flex gap-2">
                            <textarea
                              value={groupRubricText}
                              maxLength={20000}
                              disabled={isImportingGroupRubric || savingGroupRubricId !== null || loadingGroupDetailsId === gAct.id || groupRubricAssignmentId !== gAct.id}
                              onChange={e => setGroupRubricText(e.target.value)}
                              className="min-h-28 flex-1 resize-y rounded-xl border bg-slate-50/50 p-3 text-xs leading-5 outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-60"
                              placeholder="Nội dung trích từ file..."
                            />
                            <button type="button" disabled={savingGroupRubricId !== null || isImportingGroupRubric || loadingGroupDetailsId === gAct.id || groupRubricAssignmentId !== gAct.id} onClick={() => void saveGroupRubric(gAct.id)} className="self-start rounded-xl bg-slate-800 px-4 py-3 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50">
                              {savingGroupRubricId === gAct.id ? "Đang lưu…" : "Lưu ma trận"}
                            </button>
                          </div>
                          <p className="mt-2 text-[10px] leading-4 text-slate-500">Hỗ trợ TXT, Markdown, CSV, Word (.docx), Excel (.xlsx), PDF có lớp chữ hoặc scan và ảnh PNG/JPG/WebP (OCR). Nội dung trích được giữ để cô rà soát; file gốc được lưu riêng và nhóm được giao có thể tải xuống.</p>
                        </div>

                        <div className="space-y-3">
                          {currentGroupSubs.length === 0 && <p className="text-xs text-slate-400 italic">Chưa có nhóm nào gửi bài nộp.</p>}
                          {currentGroupSubs.map(sub => (
                            <div key={sub.id} className="border rounded-2xl p-4 bg-slate-50/60 space-y-2">
                              <div className="flex justify-between items-center">
                                <span className="font-bold text-slate-800 text-sm flex items-center gap-2">
                                  <Users className="w-4 h-4 text-orange-600"/> {sub.group_name}
                                </span>
                                <span className="text-xs text-slate-400">{formatTime(sub.submitted_at)}</span>
                              </div>
                              <div className="bg-white p-3 rounded-xl text-xs text-slate-700 border">{sub.answer || "Nộp tệp đính kèm"}</div>
                              {sub.file_url && <a href={privateFileHref(sub.file_url)} target="_blank" rel="noreferrer" className="text-blue-600 text-xs underline block font-medium">Xem tệp nộp của nhóm</a>}

                              {sub.ai_score !== null && sub.ai_score !== undefined && (
                                <div className="bg-indigo-50 p-3 rounded-xl border border-indigo-100 text-xs space-y-1">
                                  <div className="flex justify-between font-bold text-indigo-900">
                                    <span>AI Đánh giá:</span>
                                    <span>{sub.ai_score}/10</span>
                                  </div>
                                  <p className="text-slate-600">{sub.ai_feedback}</p>
                                </div>
                              )}

                              <div className="flex gap-2 items-center pt-1">
                                <button
                                  onClick={() => gradeGroupWithAI(sub.id, sub.answer)}
                                  disabled={gradingId === sub.id}
                                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-xl text-xs font-bold flex gap-1 items-center"
                                >
                                  <Bot className="w-3.5 h-3.5"/> {gradingId === sub.id ? "Đang chấm..." : "AI Chấm nhóm"}
                                </button>
                                <input type="number" min="0" max="10" step="0.1" placeholder="Điểm cô" className="border p-2 rounded-xl w-20 text-xs bg-white" id={`gscore-${sub.id}`} defaultValue={sub.final_score ?? sub.ai_score ?? ""} />
                                <input type="text" placeholder="Góp ý của cô cho nhóm..." className="border p-2 rounded-xl flex-1 text-xs bg-white" id={`gfb-${sub.id}`} defaultValue={sub.teacher_feedback || ""} />
                                <button
                                  onClick={() => void saveTeacherGroupGrade(sub.id, `gscore-${sub.id}`, `gfb-${sub.id}`)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white p-2 rounded-xl"
                                  title="Lưu điểm giáo viên"
                                >
                                  <CheckCircle className="w-4 h-4"/>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. TAB CHẤM ĐIỂM CÁ NHÂN */}
{ activeTab === 'grading' && (
  <TeacherGradingTab
    activities={activities}
    selectedGradingAct={selectedGradingAct}
    setSelectedGradingAct={setSelectedGradingAct}
    rubricText={rubricText}
    setRubricText={setRubricText}
    rubricFile={rubricFile}
    setRubricFile={setRubricFile}
    rubricFileName={rubricFileName}
    setRubricFileName={setRubricFileName}
    rubricImportError={rubricImportError}
    setRubricImportError={setRubricImportError}
    isImportingRubric={isImportingRubric}
    isSavingRubric={isSavingRubric}
    gradingId={gradingId}
    currentSubmissions={currentSubmissions}
    reportClassFilter={reportClassFilter}
    setReportClassFilter={setReportClassFilter}
    studentClassOptions={studentClassOptions}
    isExportingReport={isExportingReport}
    reportExportError={reportExportError}
    reportExportSuccess={reportExportSuccess}
    exportExcelReport={exportExcelReport}
    gradeWithAI={gradeWithAI}
    saveTeacherGrade={saveTeacherGrade}
    handleRubricFileUpload={handleRubricFileUpload}
    downloadRubricDocument={downloadRubricDocument}
    rubricDocumentSchemaReady={rubricDocumentSchemaReady}
    privateFileHref={privateFileHref}
    activeStudents={activeStudents}
    getAvatar={getAvatar}
    formatTime={formatTime}
    saveRubric={() => void saveRubric()}
rubricFileCleared={rubricCleared}
clearRubricFileAndSave={() => void clearRubricFileAndSave()}
/>
        )}

        {/* 7. TAB CHẤM TỪ ẢNH (AI OCR) & LƯU DB */}
        {activeTab === 'ocr' && (
          <TeacherOcrTab
            students={students}
            activities={activities}
            studentName={ocrStudentName}
            setStudentName={setOcrStudentName}
            activityId={ocrActivityId}
            setActivityId={setOcrActivityId}
            rubric={ocrRubric}
            setRubric={setOcrRubric}
            ocrText={ocrText}
            setOcrText={setOcrText}
            isProcessing={isOcrProcessing}
            result={ocrResult}
            isSaving={isSavingOcr}
            onSelectImage={handleOcrImageUpload}
            onSelectRubricFile={(event) => void handleOcrRubricFile(event)}
            onSelectAnswerFile={(event) => void handleOcrAnswerFile(event)}
            rubricFileName={ocrRubricFileName}
            answerFileName={ocrAnswerFileName}
            onGrade={executeOcrGrading}
            onSave={saveOcrSubmissionToDB}
          />
        )}

        {/* 8. TAB CHẤM LẠI BÀI LỖI */}
        {activeTab === 'regrade' && (
          <TeacherRegradeTab submissions={submissions} onGradeWithAI={gradeWithAI} onSaveTeacherGrade={saveTeacherGrade} />
        )}

        {activeTab === 'activity-evidence' && <ActivityEvidencePanel previewMode={previewMode} />}

        {/* 9. TAB SINH VIÊN — danh mục lớp trước, chọn lớp rồi xem học sinh */}
        {activeTab === 'students' && (
          !activeClassName ? (
            <ClassCatalog
              classes={classCatalog}
              loading={classCatalogLoading}
              loadError={classCatalogError}
              onReload={() => void loadClassCatalog()}
              onCreate={(payload) => createClass(payload)}
              onDelete={(name) => deleteClass(name)}
              onOpenClass={openClass}
            />
          ) : (
          <div className="space-y-6 max-w-7xl animate-in fade-in">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <button type="button" onClick={() => setActiveClassName(null)} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Tất cả lớp</button>
                <h2 className="mt-2 text-3xl font-extrabold text-slate-900">Lớp {activeClassName} · Học sinh ({classScopedStudents.length})</h2>
                <p className="text-slate-500 text-sm mt-1">Quản lý tài khoản học sinh của lớp {activeClassName}.</p>
              </div>
              <button
                type="button"
                onClick={() => exportStudentAccountsExcel(classScopedStudents)}
                disabled={activeStudents.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                <FileSpreadsheet className="h-4 w-4" /> Xuất Excel tài khoản
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4 shadow-sm"><label className="min-w-[220px] flex-1 text-xs font-bold text-slate-700">Lớp áp dụng cho học sinh mới<input value={studentClassName} onChange={(event) => setStudentClassName(event.target.value)} maxLength={40} required className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm font-normal outline-none focus:border-blue-500" placeholder="Ví dụ: 11A1" /></label><p className="max-w-xl text-xs leading-5 text-slate-500">Lớp này áp dụng khi thêm từng học sinh hoặc nhập danh sách. Mỗi học sinh bắt buộc thuộc một lớp cụ thể.</p></div>
            {!studentClassName.trim() && (
              <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
                Chưa chọn lớp. Hãy quay lại &quot;Tất cả lớp&quot; và mở đúng lớp (hoặc nhập tên lớp) trước khi thêm học sinh — hệ thống không tự gán học sinh vào lớp mặc định.
              </p>
            )}
            {!previewMode && !canProvisionStudentAccounts && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{studentAccountSchemaMissing ? "Cần áp dụng migration 20261103000100_student_username_auth.sql trên Supabase trước khi cấp tài khoản. Danh sách học sinh cũ vẫn dùng được." : "Chưa đọc được trạng thái tài khoản học sinh. Hãy kiểm tra kết nối/quyền Supabase rồi tải lại trang."}</p>}

            {!previewMode && studentArchiveSchemaMissing && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Cần áp dụng migration 20261103000200_student_archive.sql để lưu trữ an toàn mà không xóa lịch sử.</p>}
            <div className="grid md:grid-cols-2 gap-4">
              <form onSubmit={addStudentManual} className="bg-white p-5 rounded-2xl border shadow-sm flex gap-2">
                <input value={newStudentName} onChange={e => setNewStudentName(e.target.value)} maxLength={120} placeholder="Nhập họ và tên học sinh mới..." className="flex-1 border p-2.5 rounded-xl text-sm outline-none bg-slate-50/50" required /><input type="date" aria-label="Ngày sinh học sinh" value={newStudentBirthDate} onChange={(event) => setNewStudentBirthDate(event.target.value)} className="w-36 border p-2.5 rounded-xl text-xs" />
                <button type="submit" disabled={isAddingStudent || (!previewMode && !canProvisionStudentAccounts)} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-bold">{isAddingStudent ? "Đang lưu…" : "Thêm ngay"}</button>
              </form>
              <div className="bg-white p-5 rounded-2xl border shadow-sm flex flex-col justify-center gap-3">
                <span className="text-xs font-bold text-slate-600">Nhập danh sách học sinh</span>
                <div className="flex flex-wrap items-center gap-3">
                  <input type="file" accept=".xlsx,.csv,.txt" onChange={handleExcelUpload} aria-label="Chọn Excel, CSV hoặc TXT chứa danh sách học sinh" className="min-w-0 flex-1 text-xs file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-100 file:text-emerald-700 file:font-semibold" />
                  <button type="button" onClick={() => setShowPasteModal(true)} className="shrink-0 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">Dán danh sách</button>
                </div>
                <p className="text-[11px] text-slate-500">Lớp áp dụng: <strong>{studentClassName || "chưa nhập"}</strong>. Excel/CSV: tên mỗi dòng hoặc cột “Họ và tên”. TXT: một họ tên mỗi dòng. Tạo tài khoản tự động, tối đa 500 dòng mỗi lượt; mật khẩu chỉ hiện một lần.</p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border shadow-sm space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
                  <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Tìm kiếm tên học sinh..." className="w-full pl-11 pr-4 py-3 border rounded-xl bg-slate-50/50 outline-none text-sm" />
                </div>
                <label className="text-xs font-semibold text-slate-600">Lọc lớp<select value={studentClassFilter} onChange={(event) => setStudentClassFilter(event.target.value)} className="mt-1 block min-w-40 rounded-xl border bg-white px-3 py-3 text-sm"><option value="">Tất cả lớp ({activeStudents.length})</option>{studentClassOptions.map((className) => <option key={className} value={className}>{className}</option>)}</select></label>
              </div>
              <p className="text-xs text-slate-500">Đang hiển thị {visibleStudents.length} / {activeStudents.length} học sinh đang học. Hồ sơ trùng tên vẫn giữ mã học sinh riêng.</p>
              <div className="flex flex-col gap-2">
                {visibleStudents.map((s: any) => {
                  const realIndex = activeStudents.findIndex((a: any) => a.id === s.id);
                  const stt = realIndex >= 0 ? realIndex + 1 : 0;
                  return (
                  <div key={s.id} className="min-w-0 rounded-xl border bg-slate-50 px-3 py-2.5 text-xs group">
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1 truncate font-bold"><span className="mr-1 inline-block w-5 text-right font-mono text-[10px] font-bold text-slate-400">{stt}.</span>{s.full_name}<span className="ml-1.5 rounded bg-white px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">{s.class_name || "Chưa xếp lớp"}</span>{(() => { const seen = s.last_seen_at ? new Date(s.last_seen_at).getTime() : 0; const online = seen && Date.now() - seen < 5 * 60 * 1000; return <span className={`ml-1.5 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold ${online ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}><span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-emerald-500" : "bg-slate-400"}`} />{online ? "Online" : "Offline"}</span>; })()}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        {s.password_changed ? <button type="button" title="Học sinh đã tự đổi mật khẩu. Bấm để cấp lại mật khẩu tạm 6 số mới." disabled={previewMode || !canProvisionStudentAccounts} onClick={() => void resetStudentPassword(s)} className="rounded-md border border-amber-200 bg-white px-1.5 py-1 text-[9px] font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50">Cấp lại mật khẩu</button> : s.auth_user_id ? <button type="button" title="Cấp lại mật khẩu tạm 6 số mới cho học sinh" disabled={previewMode || !canProvisionStudentAccounts} onClick={() => void resetStudentPassword(s)} className="rounded-md border border-amber-200 bg-white px-1.5 py-1 text-[9px] font-bold text-amber-800 disabled:opacity-50">Cấp lại mật khẩu</button> : <button type="button" disabled={previewMode || !canProvisionStudentAccounts} title={!canProvisionStudentAccounts ? "Cần áp dụng migration tài khoản mới." : undefined} onClick={() => openStudentAccountModal(s)} className="rounded-md border border-blue-200 bg-white px-1.5 py-1 text-[9px] font-bold text-blue-700 disabled:opacity-50">Cấp tài khoản</button>}
                        <button type="button" aria-label={(s.is_active === false ? "Khôi phục học sinh " : "Lưu trữ học sinh ") + s.full_name} title={s.is_active === false ? "Khôi phục hồ sơ" : "Lưu trữ, giữ nguyên lịch sử"} disabled={studentArchiveBusyId === s.id || studentArchiveSchemaMissing && !previewMode} onClick={() => void deleteStudent(s.id)} className={"rounded-md p-1 disabled:opacity-40 " + (s.is_active === false ? "text-blue-600 hover:bg-blue-50" : "text-slate-400 hover:text-amber-700")}>{studentArchiveBusyId === s.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin"/> : s.is_active === false ? <RotateCcw className="h-3.5 w-3.5"/> : <Archive className="h-3.5 w-3.5"/>}</button>
                        <button type="button" aria-label={"Xóa hẳn học sinh " + s.full_name} title="Xóa hẳn (mất toàn bộ hồ sơ, điểm, bài nộp)" disabled={studentArchiveBusyId === s.id} onClick={() => void hardDeleteStudent(s.id)} className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5"/></button>
                      </div>
                    </div>
                    <p className="mt-1 truncate text-[10px] font-normal text-slate-500">{s.student_code ? `Mã SV: ${s.student_code} · ` : ""}{s.username ? `Đăng nhập: ${s.username}` : (s.login_email || (s.auth_user_id ? "Tài khoản đã liên kết" : "Chưa có tài khoản đăng nhập"))}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => setDetailStudent(s)} className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100">Xem chi tiết</button>
                      {s.username && <button type="button" onClick={() => { void navigator.clipboard.writeText(s.username).then(() => setPreviewNotice(`Đã sao chép tên đăng nhập của ${s.full_name}.`)).catch(() => setPreviewNotice("Không sao chép tự động được.")); }} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50">Sao chép username</button>}
                    </div>
                  </div>
                  );
                })}
                {visibleStudents.length === 0 && (
                  <p className="col-span-full rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">{currentRoster.length ? "Không tìm thấy học sinh phù hợp trong lớp này." : "Chưa có học sinh. Thêm tên hoặc nhập danh sách để bắt đầu."}</p>
                )}
              </div>
            </div>
            {detailStudent && (() => {
              const studentEvidence = activityEvidence.filter((row) => row.student_id === detailStudent.id);
              const studentSubs = submissions.filter((row) => row.student_id === detailStudent.id);
              const studentQuiz = quizSubmissions.filter((row) => row.student_id === detailStudent.id);
              const totalActivities = activities.length || 11;
              const doneActivities = new Set(studentEvidence.filter((row) => row.completed_at).map((row) => row.activity_id)).size;
              const avgTeacherScore = (() => {
                const values = studentEvidence.map((row) => Number(row.teacher_score)).filter((value) => Number.isFinite(value));
                return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
              })();
              return <div className="fixed inset-0 z-[88] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailStudent(null); }}>
                <section role="dialog" aria-modal="true" className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
                  <div className="flex items-start justify-between gap-4">
                    <div><h3 className="text-xl font-black text-slate-900">{detailStudent.full_name}</h3><p className="mt-1 text-sm text-slate-500">{detailStudent.class_name || "Chưa xếp lớp"}{detailStudent.student_code ? ` · Mã SV: ${detailStudent.student_code}` : ""}</p></div>
                    <button type="button" aria-label="Đóng" onClick={() => setDetailStudent(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center"><p className="text-2xl font-black text-blue-700">{doneActivities}/{totalActivities}</p><p className="text-[11px] text-slate-500">Hoạt động đã hoàn thành</p></div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center"><p className="text-2xl font-black text-emerald-700">{avgTeacherScore === null ? "—" : avgTeacherScore.toFixed(2)}</p><p className="text-[11px] text-slate-500">Điểm GV trung bình</p></div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center"><p className="text-2xl font-black text-amber-700">{studentSubs.length}</p><p className="text-[11px] text-slate-500">Bài nộp cá nhân</p></div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center"><p className="text-2xl font-black text-indigo-700">{studentQuiz.length}</p><p className="text-[11px] text-slate-500">Lượt trắc nghiệm</p></div>
                  </div>
                  <h4 className="mt-5 font-bold text-slate-900">Biểu đồ tiến độ theo hoạt động</h4>
                  <div className="mt-2 rounded-xl border border-slate-200 bg-white p-2">
                    <StudentProgressChart data={activities.map((activity) => {
                      const evidence = studentEvidence.find((row) => row.activity_id === activity.id);
                      const score = evidence?.teacher_score ?? evidence?.score;
                      return { label: String(activity.id), score: score === null || score === undefined ? null : Number(score), done: Boolean(evidence?.completed_at) };
                    })} />
                  </div>
                  <h4 className="mt-5 font-bold text-slate-900">Hoạt động học tập</h4>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full text-left text-xs"><thead className="bg-slate-50 text-slate-600"><tr><th className="px-2 py-2 font-bold">Hoạt động</th><th className="px-2 py-2 font-bold">Trạng thái</th><th className="px-2 py-2 font-bold">Điểm</th></tr></thead><tbody>
                    {activities.map((activity) => {
                      const evidence = studentEvidence.find((row) => row.activity_id === activity.id);
                      const submitted = Boolean(evidence?.completed_at);
                      const score = evidence?.teacher_score ?? evidence?.score;
                      return <tr key={activity.id} className="border-t border-slate-100"><td className="px-2 py-2">{activity.title}</td><td className="px-2 py-2">{submitted ? <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">Đã làm</span> : <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Chưa làm</span>}</td><td className="px-2 py-2 font-bold">{score === null || score === undefined ? "—" : Number(score).toFixed(2)}</td></tr>;
                    })}
                  </tbody></table></div>
                  <div className="mt-5 flex justify-end"><button type="button" onClick={() => setDetailStudent(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Đóng</button></div>
                </section>
              </div>;
            })}
            {accountStudent && (
              <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeStudentAccountModal(); }}>
                <section role="dialog" aria-modal="true" aria-labelledby="student-account-title" className="student-credentials-print w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
                  <div className="flex items-start justify-between gap-4"><div><h3 id="student-account-title" className="text-xl font-black text-slate-900">Thông tin đăng nhập học sinh</h3><p className="mt-1 text-sm text-slate-500">{accountStudent.full_name} · mật khẩu được tạo ngẫu nhiên và không lưu trong cơ sở dữ liệu.</p></div><button type="button" aria-label="Đóng" onClick={closeStudentAccountModal} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
                  {studentAccountError && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{studentAccountError}</p>}
                  {studentAccountCredentials ? <div className="mt-5 space-y-3"><p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Hãy lưu lại ngay. Mật khẩu chỉ hiển thị trong lần này; học sinh phải đổi mật khẩu khi đăng nhập lần đầu.</p><div className="max-h-80 overflow-auto rounded-xl border"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-slate-100 text-slate-600"><tr><th className="px-2 py-2 font-bold">STT</th><th className="px-2 py-2 font-bold">Họ và tên</th><th className="px-2 py-2 font-bold">Tên đăng nhập</th><th className="px-2 py-2 font-bold">Mật khẩu tạm</th><th className="student-credentials-no-print px-2 py-2 font-bold">Sao chép</th></tr></thead><tbody>{studentAccountCredentials.map((credential, index) => { const copyRow = () => { void navigator.clipboard.writeText(credential.password).then(() => setStudentAccountNotice(`Đã sao chép mật khẩu của ${credential.studentName}.`)).catch(() => setStudentAccountNotice("Không sao chép tự động được; hãy chép thông tin đang hiển thị.")); }; return (<tr key={`${credential.username}-${index}`} className="border-t border-slate-100"><td className="px-2 py-2 text-slate-500">{index + 1}</td><td className="px-2 py-2 font-semibold text-slate-900">{credential.studentName}</td><td className="px-2 py-2 font-mono">{credential.username}</td><td className="px-2 py-2 font-mono font-bold break-all">{credential.password}</td><td className="student-credentials-no-print px-2 py-2"><button type="button" onClick={copyRow} title="Sao chép mật khẩu tạm" aria-label={`Sao chép mật khẩu của ${credential.studentName}`} className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-100">Sao chép</button></td></tr>); })}</tbody></table></div><div className="student-credentials-no-print flex flex-wrap gap-2"><button type="button" onClick={() => void navigator.clipboard.writeText(studentAccountCredentials.map((item) => `${item.studentName}\t${item.username}\t${item.password}`).join("\n")).then(() => setStudentAccountNotice("Đã sao chép toàn bộ thông tin đăng nhập.")).catch(() => setStudentAccountNotice("Không sao chép tự động được; hãy chép thông tin đang hiển thị."))} className="flex-1 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white">Sao chép danh sách</button><button type="button" onClick={() => window.print()} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700">In / lưu PDF</button></div><p role="status" className="text-xs text-slate-500">{studentAccountNotice}</p></div> : <form onSubmit={createStudentAccount} className="mt-5 space-y-4"><p className="text-sm leading-6 text-slate-600">Tạo mới hoặc cấp lại mật khẩu tạm cho hồ sơ. Khi cấp lại, mật khẩu cũ không còn dùng được và học sinh cần đổi mật khẩu sau khi đăng nhập.</p><div className="flex justify-end gap-2"><button type="button" onClick={closeStudentAccountModal} disabled={isCreatingStudentAccount} className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600 disabled:opacity-50">Hủy</button><button type="submit" disabled={isCreatingStudentAccount || previewMode || !canProvisionStudentAccounts} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{isCreatingStudentAccount ? "Đang tạo…" : accountStudent.auth_user_id ? "Cấp lại mật khẩu" : "Tạo tài khoản"}</button></div></form>}
                </section>
              </div>
            )}            {showPasteModal && (
              <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPasteModal(false); }}>
                <section role="dialog" aria-modal="true" aria-labelledby="paste-students-title" className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
                  <div className="flex items-start justify-between gap-4">
                    <div><h3 id="paste-students-title" className="text-xl font-black text-slate-900">Dán danh sách học sinh</h3><p className="mt-1 text-sm text-slate-500">Mỗi dòng một họ tên. Danh sách sẽ được chuẩn hóa và xem lại trước khi lưu.</p></div>
                    <button type="button" aria-label="Đóng" onClick={() => setShowPasteModal(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
                  </div>
                  <textarea value={pasteNamesText} onChange={(event) => setPasteNamesText(event.target.value)} autoFocus rows={9} placeholder={'Nguyễn Văn An\nTrần Thị Bình\nLê Minh Châu'} className="mt-5 w-full resize-y rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                  <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setShowPasteModal(false)} className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600">Hủy</button><button type="button" onClick={handleProcessPastedText} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800">Xem danh sách</button></div>
                </section>
              </div>
            )}
            {showImportModal && (
              <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
                <section role="dialog" aria-modal="true" aria-labelledby="import-students-title" className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
                  <div className="flex items-start justify-between gap-4"><div><h3 id="import-students-title" className="text-xl font-black text-slate-900">Kiểm tra danh sách trước khi lưu</h3><p className="mt-1 text-sm text-slate-500">Tìm thấy {importPreviewNames.length} tên học sinh. Lớp đích: {studentClassName || "chưa nhập"}. Tên lặp trong tệp đã được gộp.{importPreviewNames.length > 500 ? " Mỗi lượt tối đa 500 học sinh; hãy chia danh sách nhỏ hơn." : ""}</p></div><button type="button" aria-label="Đóng" onClick={() => { setShowImportModal(false); setImportPreviewNames([]); setImportPreviewCodes([]); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
                  <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-200"><ol className="divide-y divide-slate-100">{importPreviewNames.map((name, index) => <li key={`${name}-${index}`} className="flex items-center gap-3 px-4 py-2.5 text-sm"><span className="w-8 text-right text-xs text-slate-400">{index + 1}.</span><span className="font-medium text-slate-800">{name}</span></li>)}</ol></div>
                  <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => { setShowImportModal(false); setImportPreviewNames([]); setImportPreviewCodes([]); }} disabled={isSavingStudents} className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600 disabled:opacity-50">Hủy</button><button type="button" onClick={confirmSaveImportedStudents} disabled={isSavingStudents || importPreviewNames.length === 0 || importPreviewNames.length > 500} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{isSavingStudents ? "Đang lưu…" : `Lưu ${importPreviewNames.length} học sinh`}</button></div>
                </section>
              </div>
            )}
          </div>
          )
        )}


        {/* THÙNG RÁC — trang riêng, luôn truy cập được từ menu */}
        {activeTab === 'trash' && (
          <TeacherTrashTab
            quizzes={trashQuizzes}
            groups={trashGroups}
            loading={isLoadingTrash}
            onReload={() => void openTrash()}
            onRestore={(kind, id) => void restoreTrashItem(kind, String(id))}
            onPurge={(kind, id) => void purgeTrashItem(kind, String(id))}
          />
        )}

        {/* 10. TAB TẠO TRẮC NGHIỆM & AI SINH ĐỀ */}
        {activeTab === 'quizzes' && (
          <TeacherQuizzesTab
            activities={activities}
            quizzes={quizzes}
            quizSubmissions={quizSubmissions}
            openQuizEditor={(quiz) => void openQuizEditor(quiz)}
            deleteQuiz={(quiz) => void deleteQuiz(quiz)}
            aiQuizTopic={aiQuizTopic}
            setAiQuizTopic={setAiQuizTopic}
            aiQuizTheory={aiQuizTheory}
            setAiQuizTheory={setAiQuizTheory}
            aiQuizFile={aiQuizFile}
            setAiQuizFile={setAiQuizFile}
            aiQuizCount={aiQuizCount}
            setAiQuizCount={setAiQuizCount}
            aiQuizDifficulty={aiQuizDifficulty}
            setAiQuizDifficulty={setAiQuizDifficulty}
            handleGenerateQuizWithAI={() => void handleGenerateQuizWithAI()}
            isGeneratingQuiz={isGeneratingQuiz}
            quizTitle={quizTitle}
            setQuizTitle={setQuizTitle}
            quizActivity={quizActivity}
            setQuizActivity={setQuizActivity}
            quizTime={quizTime}
            setQuizTime={setQuizTime}
            newQs={newQs}
            setNewQs={setNewQs}
            showQuizMathPreview={showQuizMathPreview}
            createQuiz={() => void createQuiz()}
          />
        )}

        {/* 11. TAB GÓC HỎI ĐÁP (CÂU HỎI HỌC SINH) */}
        {activeTab === 'student_questions' && (
          <TeacherQuestionsTab
            questions={studentQuestions as never}
            loading={questionLoading}
            filter={questionFilter}
            setFilter={setQuestionFilter}
            savingId={questionSaving}
            statusLabel={questionStatusLabel}
            topicLabelOf={questionTopicLabel}
            onReload={() => void loadStudentQuestions()}
            onRespond={(id: string, response: string, status: string) => void respondToQuestion(id, response, status)}
            onSuggest={(id: string) => suggestQuestionAnswer(id)}
          />
        )}

        {/* ĐỔI MẬT KHẨU TÀI KHOẢN GIÁO VIÊN */}
        {activeTab === 'account' && (
          <div className="w-full space-y-6 animate-in fade-in">
            <TeacherAccountTab previewMode={previewMode} />
            {/* Quản lý tài khoản giáo viên khác (cấp mới / đặt lại mật khẩu) */}
            <TeacherAccountsManager previewMode={previewMode} />
          </div>
        )}

        {/* MODAL SỬA BÀI TRẮC NGHIỆM — đặt cấp cao nhất để hiển thị ở mọi tab */}
        {editingQuiz && (
          <div className="fixed inset-0 z-[86] flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingQuiz(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="edit-quiz-title" className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="edit-quiz-title" className="text-xl font-black text-slate-900">Sửa bài trắc nghiệm</h3>
                <button type="button" aria-label="Đóng" onClick={() => setEditingQuiz(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
              </div>
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-bold text-slate-700">Tiêu đề
                  <input value={editingQuiz.title} onChange={(e) => setEditingQuiz({ ...editingQuiz, title: e.target.value })} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700">Gắn với bài
                    <select value={editingQuiz.activity_id || ""} onChange={(e) => setEditingQuiz({ ...editingQuiz, activity_id: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal">
                      <option value="">Không gắn bài</option>
                      {activities.map((a: any) => <option key={a.id} value={a.id}>Bài {a.id}: {a.title}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Thời gian (phút)
                    <input type="number" min={1} value={editingQuiz.time_limit} onChange={(e) => setEditingQuiz({ ...editingQuiz, time_limit: Number(e.target.value) })} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                  </label>
                </div>
                <QuizQuestionEditor quiz={editingQuiz} setQuiz={setEditingQuiz} />
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setEditingQuiz(null)} className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600">Hủy</button>
                <button type="button" onClick={() => void saveQuizEdit()} disabled={isSavingQuizEdit} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{isSavingQuizEdit ? "Đang lưu..." : "Lưu thay đổi"}</button>
              </div>
            </section>
          </div>
        )}

        {/* MODAL SỬA BÀI TẬP NHÓM — đặt cấp cao nhất để hiển thị ở mọi tab */}
        {editingGroup && (
          <div className="fixed inset-0 z-[86] flex items-center justify-center bg-slate-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingGroup(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="edit-group-title" className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="edit-group-title" className="text-xl font-black text-slate-900">Sửa bài tập nhóm</h3>
                <button type="button" aria-label="Đóng" onClick={() => setEditingGroup(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
              </div>
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-bold text-slate-700">Tên bài tập nhóm
                  <input value={editingGroup.title} onChange={(e) => setEditingGroup({ ...editingGroup, title: e.target.value })} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Hạn nộp
                  <input type="datetime-local" value={editingGroup.deadline ? new Date(editingGroup.deadline).toISOString().slice(0, 16) : ""} onChange={(e) => setEditingGroup({ ...editingGroup, deadline: e.target.value })} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Mô tả / yêu cầu
                  <textarea value={editingGroup.description || ""} onChange={(e) => setEditingGroup({ ...editingGroup, description: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Link tài liệu
                  <input value={editingGroup.document_url || ""} onChange={(e) => setEditingGroup({ ...editingGroup, document_url: e.target.value })} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Ma trận điểm
                  <textarea value={editingGroup.rubric || ""} onChange={(e) => setEditingGroup({ ...editingGroup, rubric: e.target.value })} rows={2} className="mt-1 w-full rounded-xl border p-2.5 text-sm font-normal" />
                </label>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setEditingGroup(null)} className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600">Hủy</button>
                <button type="button" onClick={() => void saveGroupEdit()} disabled={isSavingGroupEdit} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{isSavingGroupEdit ? "Đang lưu..." : "Lưu thay đổi"}</button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
