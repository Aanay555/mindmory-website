"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { jsPDF } from "jspdf";
import GalleryPhotoManager from "@/components/GalleryPhotoManager";
import StudentProgressViewer from "@/components/StudentProgressViewer";
import DownloadsManager from "@/components/DownloadsManager";
import {
  ArrowLeft,
  Users,
  Search,
  Trash2,
  RefreshCw,
  Settings,
  Coins,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Lock,
  Edit3,
  X,
  BookOpen,
  FileUp,
  Upload,
  CheckCircle,
  Eye,
  Sparkles,
  Trophy,
  Download,
  KeyRound,
  LogOut,
  Clock,
  DatabaseBackup,
} from "lucide-react";

const categoriesList = [
  "General Knowledge",
  "Art & Creative Expression",
  "Science & Discovery",
  "Mathematics Olympiad",
];

const GRADE_OPTIONS = [
  { id: "grade-1", label: "Grade 1" },
  { id: "grade-2", label: "Grade 2" },
  { id: "grade-3", label: "Grade 3" },
  { id: "grade-4", label: "Grade 4" },
  { id: "grade-5", label: "Grade 5" },
  { id: "grade-6", label: "Grade 6" },
  { id: "grade-7", label: "Grade 7" },
  { id: "grade-8", label: "Grade 8" },
  { id: "grade-9", label: "Grade 9" },
  { id: "grade-10", label: "Grade 10 / O Levels" },
];

interface ParsedMCQ {
  id: number;
  part: string;
  q: string;
  options: string[];
  correct: string;
}

const defaultDisciplines = [
  {
    id: "gk",
    name: "General Knowledge",
    primaryTitle: "Foundational Knowledge & Discovery",
    primaryPoints: [
      "Fascinating facts about science, space, nature & solar system.",
      "World geography, national symbols, flags & landmarks.",
      "History, prominent figures & global affairs.",
      "Analytical reasoning, everyday logic & observation.",
    ],
    secondaryTitle: "Advanced Intellect & Critical Thinking",
    secondaryPoints: [
      "Global affairs, international organizations & treaties.",
      "Physical geography, world capitals & modern history.",
      "Scientific breakthroughs, technology, AI & inventions.",
      "Competitive speed MCQs & critical problem-solving.",
    ],
    extraNotice:
      "Paper will be conducted exclusively in English. 30 MCQs with Admin-configured test duration.",
  },
  {
    id: "art",
    name: "Art & Creative Expression",
    primaryTitle: "Visual Imagination & Colors",
    primaryPoints: [
      "Theme-based sketch rendering and shading fundamentals.",
      "Color blending, perspective perception & canvas storytelling.",
      "Original creative compositions and structured visual balance.",
      "Cultural heritage reflections through fine strokes.",
    ],
    secondaryTitle: "Masterstroke Technique & Conceptual Art",
    secondaryPoints: [
      "Abstract conceptualization and complex themed illustrations.",
      "Multi-medium experimentation (Pastels, Watercolors, Inks).",
      "Anatomy proportions, architectural framing & contrast mastery.",
      "Portfolio evaluation under national jury standards.",
    ],
    extraNotice:
      "Drawing sheets will be supplied by Secretariat. Students must bring their own colors and pencil kit.",
  },
];

function parseBulkMCQs(rawText: string, defaultPart: string): ParsedMCQ[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const results: ParsedMCQ[] = [];
  let currentPart = defaultPart || "General Section";
  let currentQ = "";
  let currentOptions: string[] = [];
  let currentCorrect = "";

  const flushQuestion = () => {
    if (currentQ && currentOptions.length >= 2) {
      const normalizedOptions = currentOptions.map((opt, idx) => {
        const clean = opt.replace(/^[\(\[]?[a-dA-D][\)\.\:\]]\s*/, "").trim();
        const letter = String.fromCharCode(97 + idx);
        return `${letter}) ${clean}`;
      });
      const validAns = ["a", "b", "c", "d"].includes(currentCorrect.toLowerCase())
        ? currentCorrect.toLowerCase()
        : "a";

      results.push({
        id: results.length + 1,
        part: currentPart,
        q: currentQ.replace(/^(?:Q\s*\d*[\.\:\)\-]\s*|\d+[\.\:\)\-]\s*)/i, "").trim(),
        options: normalizedOptions,
        correct: validAns,
      });
    }
    currentQ = "";
    currentOptions = [];
    currentCorrect = "";
  };

  for (const line of lines) {
    if (/^(part|section)\s*\d*/i.test(line) && !/^[a-d][\)\.\:]/i.test(line)) {
      flushQuestion();
      currentPart = line;
      continue;
    }

    const ansMatch = line.match(
      /^(?:ans(?:wer)?|correct(?:\s*answer)?|key)\s*[\:\-\=]\s*[\(\[]?([a-dA-D])/i
    );
    if (ansMatch) {
      currentCorrect = ansMatch[1].toLowerCase();
      flushQuestion();
      continue;
    }

    const optMatch = line.match(/^[\(\[]?([a-dA-D])[\)\.\:\]]\s+(.+)/);
    if (optMatch && currentQ) {
      currentOptions.push(`${optMatch[1].toLowerCase()}) ${optMatch[2].trim()}`);
      continue;
    }

    if (currentQ && currentOptions.length >= 2) {
      flushQuestion();
    }

    if (!currentQ) {
      currentQ = line;
    } else if (currentOptions.length === 0) {
      currentQ += " " + line;
    }
  }

  flushQuestion();
  return results;
}

export default function AdminPortalPage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [verifyingPin, setVerifyingPin] = useState(false);

  const [showForgotPin, setShowForgotPin] = useState(false);
  const [recoveryAnswerInput, setRecoveryAnswerInput] = useState("");
  const [newResetPin, setNewResetPin] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [recoveryError, setRecoveryError] = useState("");

  const [activeTab, setActiveTab] = useState<
    "students" | "results-sheet" | "paper-uploader" | "syllabus" | "settings"
  >("students");
  const [showExtraTools, setShowExtraTools] = useState(false);

  const [students, setStudents] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterFeeStatus, setFilterFeeStatus] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [resultFilterStatus, setResultFilterStatus] = useState<"completed" | "all">("completed");
  const [resultSearch, setResultSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [viewingSlip, setViewingSlip] = useState<any | null>(null);

  const [editingCandidate, setEditingCandidate] = useState<any | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: "",
    fatherName: "",
    school: "",
    grade: "",
    category: "",
    phone: "",
    city: "",
    payment_status: "Pending",
    newPassword: "",
  });

  const [paperTarget, setPaperTarget] = useState<"real_exam_papers" | "custom_papers">(
    "real_exam_papers"
  );
  const [selectedUploadGrade, setSelectedUploadGrade] = useState("grade-1");
  const [uploadSubject, setUploadSubject] = useState("General Knowledge");
  const [uploadDuration, setUploadDuration] = useState("No Time Limit");
  const [uploadMode, setUploadMode] = useState<"replace" | "append">("replace");
  const [rawMcqText, setRawMcqText] = useState("");
  const [parsedPreview, setParsedPreview] = useState<ParsedMCQ[]>([]);
  const [realPapersMap, setRealPapersMap] = useState<Record<string, any>>({});
  const [customPapersMap, setCustomPapersMap] = useState<Record<string, any>>({});
  const [paperUploadSuccess, setPaperUploadSuccess] = useState("");

  const [disciplines, setDisciplines] = useState<any[]>(defaultDisciplines);
  const [editingDiscipline, setEditingDiscipline] = useState<any | null>(null);
  const [discForm, setDiscForm] = useState({
    name: "",
    primaryTitle: "",
    primaryPoints: "",
    secondaryTitle: "",
    secondaryPoints: "",
    extraNotice: "",
  });
  const [syllabusSaved, setSyllabusSaved] = useState(false);

  const [deadline, setDeadline] = useState("30 December 2026");
  const [examDate, setExamDate] = useState("15 January 2027");
  const [resultsDate, setResultsDate] = useState("25 January 2027");
  const [fee, setFee] = useState<number>(1100);
  const [examDurationMinutes, setExamDurationMinutes] = useState<number>(0);
  const [whatsapp, setWhatsapp] = useState("923333400000");
  const [adminPin, setAdminPin] = useState("");
  const [recoveryQuestion, setRecoveryQuestion] = useState("What is the Secretariat Recovery Key?");
  const [recoveryAnswer, setRecoveryAnswer] = useState("");
  const [settingsSaved, setSettingsSaved] = useState(false);

  const loadCloudData = async () => {
    try {
      const sRes = await fetch("/api/settings", { cache: "no-store" });
      if (sRes.ok) {
        const parsed = await sRes.json();
        if (parsed.deadline) setDeadline(parsed.deadline);
        if (parsed.examDate) setExamDate(parsed.examDate);
        if (parsed.resultsDate) setResultsDate(parsed.resultsDate);
        if (parsed.fee) {
          const parsedFee = Number(parsed.fee);
          setFee(parsedFee === 1500 ? 1100 : parsedFee);
        }
        if (
          parsed.examDurationMinutes !== undefined &&
          parsed.examDurationMinutes !== null
        ) {
          const mins = Math.max(0, Number(parsed.examDurationMinutes));
          if (!Number.isNaN(mins)) {
            setExamDurationMinutes(mins);
            setUploadDuration(mins === 0 ? "No Time Limit" : `${mins} minutes`);
          }
        }
        if (parsed.whatsapp) setWhatsapp(parsed.whatsapp);
        if (parsed.recoveryQuestion) setRecoveryQuestion(parsed.recoveryQuestion);
      }
    } catch {}

    try {
      const dRes = await fetch("/api/settings?key=disciplines", { cache: "no-store" });
      if (dRes.ok) {
        const data = await dRes.json();
        if (Array.isArray(data?.value) && data.value.length > 0) {
          setDisciplines(data.value);
        }
      }
    } catch {}

    try {
      const pRes = await fetch("/api/settings?key=custom_papers", { cache: "no-store" });
      if (pRes.ok) {
        const data = await pRes.json();
        if (data?.value && typeof data.value === "object") {
          setCustomPapersMap(data.value);
        }
      }
    } catch {}

    try {
      const rpRes = await fetch("/api/settings?key=real_exam_papers", { cache: "no-store" });
      if (rpRes.ok) {
        const data = await rpRes.json();
        if (data?.value && typeof data.value === "object") {
          setRealPapersMap(data.value);
        }
      }
    } catch {}
  };

  useEffect(() => {
    const verifySession = () => {
      fetch("/api/settings?check_session=1", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          setIsUnlocked(Boolean(data?.authenticated));
          window.dispatchEvent(new Event("mindmory-auth-change"));
        })
        .catch(() => {})
        .finally(() => setCheckingAdmin(false));
    };

    verifySession();
    window.addEventListener("pageshow", verifySession);
    loadCloudData();
    loadMergedStudents();

    return () => window.removeEventListener("pageshow", verifySession);
  }, []);

  const loadMergedStudents = async () => {
    setIsRefreshing(true);
    try {
      let apiStudents: any[] = [];
      let apiResults: any[] = [];

      const res = await fetch("/api/admin/students", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) apiStudents = data;
        else if (Array.isArray(data?.students)) apiStudents = data.students;
      }

      const resR = await fetch("/api/results", { cache: "no-store" });
      if (resR.ok) {
        const dataR = await resR.json();
        if (Array.isArray(dataR)) apiResults = dataR;
        else if (Array.isArray(dataR?.results)) apiResults = dataR.results;
      }

      const studentsMap = new Map<string, any>();

      apiStudents.forEach((st) => {
        const rNo = st.rollNo || st.roll_no;
        if (rNo) {
          const key = String(rNo).toUpperCase();
          const current = studentsMap.get(key) || {};
          studentsMap.set(key, {
            ...current,
            ...st,
            rollNo: rNo,
            name: st.full_name || st.name || current.name || "Candidate",
            fatherName: st.fatherName || st.father_name || current.fatherName || "",
            school: st.school_name || st.school || current.school || "Registered School",
            depositSlipData: st.depositSlipData || st.deposit_slip_data || current.depositSlipData,
            depositSlipName: st.depositSlipName || st.deposit_slip_name || current.depositSlipName,
            payment_status: st.payment_status || current.payment_status || "Pending",
          });
        }
      });

      apiResults.forEach((r) => {
        const rNo = r.rollNo || r.roll_no;
        if (rNo) {
          const key = String(rNo).toUpperCase();
          const current = studentsMap.get(key) || {
            rollNo: rNo,
            name: r.name || "Candidate",
            fatherName: r.fatherName || "",
            grade: r.grade || "Grade 1",
            category: r.category || "General Knowledge",
            school: r.school || "Registered School",
            payment_status: "Approved",
          };
          const scoreDisplay =
            r.scoreText ||
            (r.score !== undefined && r.total !== undefined
              ? `${r.score}/${r.total}`
              : current.testScore);
          studentsMap.set(key, {
            ...current,
            testStatus: "Completed",
            testScore: scoreDisplay,
            testPercentage: r.percentage ?? current.testPercentage,
            submittedAt: r.submittedAt || current.submittedAt,
          });
        }
      });

      const mergedList = Array.from(studentsMap.values());
      mergedList.sort((a, b) => {
        const numA = parseInt(a.rollNo?.replace(/\D/g, "") || "0", 10);
        const numB = parseInt(b.rollNo?.replace(/\D/g, "") || "0", 10);
        return numA - numB;
      });

      setStudents(mergedList);
    } catch {
      alert("Failed to load live records from database.");
    } finally {
      setTimeout(() => setIsRefreshing(false), 250);
    }
  };

  const handleDownloadFullBackup = async () => {
    setIsBackingUp(true);
    try {
      const [studentsRes, resultsRes, settingsRes, realPapersRes, customPapersRes, disciplinesRes] =
        await Promise.all([
          fetch("/api/admin/students", { cache: "no-store" }),
          fetch("/api/results", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
          fetch("/api/settings?key=real_exam_papers", { cache: "no-store" }),
          fetch("/api/settings?key=custom_papers", { cache: "no-store" }),
          fetch("/api/settings?key=disciplines", { cache: "no-store" }),
        ]);

      const studentsData = studentsRes.ok ? await studentsRes.json().catch(() => ({})) : {};
      const resultsData = resultsRes.ok ? await resultsRes.json().catch(() => ({})) : {};
      const settingsData = settingsRes.ok ? await settingsRes.json().catch(() => ({})) : {};
      const realPapersData = realPapersRes.ok ? await realPapersRes.json().catch(() => ({})) : {};
      const customPapersData = customPapersRes.ok ? await customPapersRes.json().catch(() => ({})) : {};
      const disciplinesData = disciplinesRes.ok ? await disciplinesRes.json().catch(() => ({})) : {};

      const backupPayload = {
        exportedAt: new Date().toISOString(),
        source: "MINDMORY National Academic Contest",
        students: Array.isArray(studentsData) ? studentsData : studentsData?.students || students,
        results: Array.isArray(resultsData) ? resultsData : resultsData?.results || [],
        settings: settingsData || {},
        realExamPapers: realPapersData?.value || realPapersMap,
        modelPracticePapers: customPapersData?.value || customPapersMap,
        syllabusDisciplines: disciplinesData?.value || disciplines,
      };

      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `MINDMORY_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      alert("Failed to generate full database backup. Please try again.");
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleAdminLogout = async (redirectHome = false) => {
    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {}
    document.cookie = "admin_session=; path=/; max-age=0";
    setIsUnlocked(false);
    setPinInput("");
    setPinError("");
    window.dispatchEvent(new Event("mindmory-auth-change"));
    if (redirectHome) {
      window.location.href = "/";
    }
  };

  const handleUpdateFeeStatus = async (rollNo: string, newStatus: string) => {
    const target = students.find((st) => st.rollNo.toUpperCase() === rollNo.toUpperCase());

    try {
      const res = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNo,
          payment_status: newStatus,
          name: target?.name,
          fatherName: target?.fatherName,
          school: target?.school,
          grade: target?.grade,
          category: target?.category,
          phone: target?.phone,
          city: target?.city,
        }),
      });

      if (res.status === 401) {
        alert("Admin session expired. Please unlock with PIN again.");
        setIsUnlocked(false);
        window.dispatchEvent(new Event("mindmory-auth-change"));
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Update failed: ${err.error || "Unknown error"}`);
        return;
      }

      setStudents((prev) =>
        prev.map((st) =>
          st.rollNo.toUpperCase() === rollNo.toUpperCase()
            ? { ...st, payment_status: newStatus }
            : st
        )
      );
    } catch {
      alert("Network error while updating fee status.");
    }
  };

  const handleOpenEdit = (student: any) => {
    setEditingCandidate(student);
    setEditFormData({
      name: student.name || "",
      fatherName: student.fatherName || "",
      school: student.school || "",
      grade: student.grade || "Grade 1",
      category: student.category || "General Knowledge",
      phone: student.phone || "",
      city: student.city || "Karachi",
      payment_status: student.payment_status || "Pending",
      newPassword: "",
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCandidate) return;

    const trimmedNewPassword = editFormData.newPassword.trim();
    if (trimmedNewPassword.length > 0 && trimmedNewPassword.length < 6) {
      alert("New password must be at least 6 characters.");
      return;
    }

    const cleanUpdate = {
      name: editFormData.name.trim(),
      fatherName: editFormData.fatherName.trim(),
      school: editFormData.school.trim(),
      grade: editFormData.grade,
      category: editFormData.category,
      phone: editFormData.phone.trim(),
      city: editFormData.city.trim(),
      payment_status: editFormData.payment_status,
    };

    try {
      const res = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNo: editingCandidate.rollNo,
          ...cleanUpdate,
          ...(trimmedNewPassword.length >= 6 ? { newPassword: trimmedNewPassword } : {}),
        }),
      });

      if (res.status === 401) {
        alert("Session expired. Please unlock Admin again.");
        setIsUnlocked(false);
        window.dispatchEvent(new Event("mindmory-auth-change"));
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Save failed: ${err.error || "Database error"}`);
        return;
      }

      setStudents((prev) =>
        prev.map((st) => (st.rollNo === editingCandidate.rollNo ? { ...st, ...cleanUpdate } : st))
      );
      setEditingCandidate(null);
    } catch {
      alert("Network error while saving student changes.");
    }
  };

  const handleDeleteCandidate = async (rollNo: string) => {
    if (!confirm(`Are you sure you want to delete student ${rollNo}?`)) return;

    try {
      const res = await fetch(`/api/admin/students?rollNo=${encodeURIComponent(rollNo)}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        alert("Session expired. Please unlock Admin again.");
        setIsUnlocked(false);
        window.dispatchEvent(new Event("mindmory-auth-change"));
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Delete failed: ${err.error || "Database error"}`);
        return;
      }

      setStudents((prev) => prev.filter((s) => s.rollNo !== rollNo));
    } catch {
      alert("Network error while deleting student.");
    }
  };

  const handleExportMasterResultsPDF = (records: any[]) => {
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    let y = 18;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.setTextColor(200, 30, 30);
    pdf.text("MINDMORY NATIONAL ACADEMIC CONTEST — RESULTS REPORT", 14, y);
    y += 6;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(90, 90, 90);
    pdf.text(`Generated: ${new Date().toLocaleString()} • Total Records: ${records.length}`, 14, y);
    y += 8;

    const drawHeader = () => {
      pdf.setFillColor(240, 240, 240);
      pdf.rect(14, y - 4, 269, 7, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(20, 20, 20);
      pdf.text("Roll No", 16, y);
      pdf.text("Student Name", 50, y);
      pdf.text("School", 110, y);
      pdf.text("Grade", 185, y);
      pdf.text("Score", 220, y);
      pdf.text("%", 242, y);
      pdf.text("Status", 258, y);
      y += 6;
    };

    drawHeader();

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);

    records.forEach((r) => {
      if (y > 192) {
        pdf.addPage();
        y = 18;
        drawHeader();
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
      }
      let pct = r.testPercentage;
      if (pct === undefined && typeof r.testScore === "string" && r.testScore.includes("/")) {
        const [c, t] = r.testScore.split("/").map(Number);
        if (t > 0) pct = Math.round((c / t) * 100);
      }

      pdf.setTextColor(30, 30, 30);
      pdf.text(String(r.rollNo || "").slice(0, 18), 16, y);
      pdf.text(String(r.name || "").slice(0, 32), 50, y);
      pdf.text(String(r.school || "").slice(0, 40), 110, y);
      pdf.text(String(r.grade || "").slice(0, 18), 185, y);
      pdf.text(String(r.testScore || "Pending"), 220, y);
      pdf.text(pct !== undefined ? `${pct}%` : "-", 242, y);
      pdf.text(r.testScore ? "Completed" : "Pending", 258, y);
      y += 6;
    });

    pdf.save(`MINDMORY_Results_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const handleFileUploadTxt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawMcqText(reader.result);
        const parsed = parseBulkMCQs(reader.result, `${uploadSubject} — General`);
        setParsedPreview(parsed);
      }
    };
    reader.readAsText(file);
  };

  const handleLoadSampleTemplate = () => {
    const sample = `Part 1: General Science & World
1. Which planet is closest to the Sun?
a) Venus
b) Mercury
c) Mars
Ans: b

2. How many continents are there on Earth?
a) 5
b) 6
c) 7
Ans: c

3. What is the national flower of Pakistan?
a) Rose
b) Jasmine
c) Tulip
Ans: b`;
    setRawMcqText(sample);
    setParsedPreview(parseBulkMCQs(sample, `${uploadSubject} — Section A`));
  };

  const handleLoadSavedPaperToEditor = () => {
    const activeMap = paperTarget === "real_exam_papers" ? realPapersMap : customPapersMap;
    const existing = activeMap[selectedUploadGrade];
    if (!existing || !Array.isArray(existing.questions) || existing.questions.length === 0) {
      const label =
        paperTarget === "real_exam_papers" ? "Real Exam Paper" : "Model Practice Paper";
      alert(`No ${label} saved for this grade yet. Paste your MCQs below to save.`);
      return;
    }

    const formatted = existing.questions
      .map((q: ParsedMCQ, idx: number) => {
        const opts = (q.options || []).join("\n");
        return `${idx + 1}. ${q.q}\n${opts}\nAns: ${q.correct}`;
      })
      .join("\n\n");

    setUploadSubject(existing.subject || "General Knowledge");
    setUploadDuration(
      existing.duration ||
        (examDurationMinutes === 0 ? "No Time Limit" : `${examDurationMinutes} minutes`)
    );
    setRawMcqText(formatted);
    setParsedPreview(existing.questions);
  };

  const handlePreviewMCQs = () => {
    const parsed = parseBulkMCQs(rawMcqText, `${uploadSubject} — Section A`);
    setParsedPreview(parsed);
    if (parsed.length === 0) {
      alert(
        "No valid MCQs detected. Please ensure each question has options a), b), c) and an 'Ans: a/b/c' line."
      );
    }
  };

  const handlePublishPaper = async () => {
    const parsed =
      parsedPreview.length > 0
        ? parsedPreview
        : parseBulkMCQs(rawMcqText, `${uploadSubject} — Section A`);
    if (parsed.length === 0) {
      alert("Please paste or upload valid MCQs first.");
      return;
    }

    const gradeObj = GRADE_OPTIONS.find((g) => g.id === selectedUploadGrade) || GRADE_OPTIONS[0];
    const currentMap = paperTarget === "real_exam_papers" ? realPapersMap : customPapersMap;
    const existingQuestions: ParsedMCQ[] =
      uploadMode === "append" && currentMap[selectedUploadGrade]?.questions
        ? currentMap[selectedUploadGrade].questions
        : [];

    const combined = [...existingQuestions, ...parsed].map((item, idx) => ({
      ...item,
      id: idx + 1,
    }));

    const updatedPapers = {
      ...currentMap,
      [selectedUploadGrade]: {
        gradeId: selectedUploadGrade,
        gradeTitle: gradeObj.label,
        subject: uploadSubject,
        duration: uploadDuration,
        totalMarks: combined.length,
        questions: combined,
        updatedAt: new Date().toLocaleString(),
      },
    };

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: paperTarget, value: updatedPapers }),
      });

      if (res.status === 401) {
        alert("Admin session expired. Please re-unlock with your PIN.");
        setIsUnlocked(false);
        window.dispatchEvent(new Event("mindmory-auth-change"));
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(`Failed to save paper: ${data.error || "Database error"}`);
        return;
      }

      if (paperTarget === "real_exam_papers") {
        setRealPapersMap(updatedPapers);
        setPaperUploadSuccess(
          `Saved ${combined.length} Real Exam MCQs for ${gradeObj.label}. Hidden from public — only approved students see it during the exam.`
        );
      } else {
        setCustomPapersMap(updatedPapers);
        setPaperUploadSuccess(
          `Published ${combined.length} Model Paper MCQs for ${gradeObj.label} on the Practice page.`
        );
      }

      setRawMcqText("");
      setParsedPreview([]);
      setTimeout(() => setPaperUploadSuccess(""), 6000);
    } catch {
      alert("Network error while saving paper.");
    }
  };

  const handleResetGradePaper = async (
    gradeId: string,
    targetKey: "real_exam_papers" | "custom_papers"
  ) => {
    const label =
      targetKey === "real_exam_papers"
        ? "delete the Real Exam Paper for this grade"
        : "reset this grade's Model Paper back to defaults";

    if (!confirm(`Are you sure you want to ${label}?`)) return;

    const sourceMap = targetKey === "real_exam_papers" ? realPapersMap : customPapersMap;
    const copy = { ...sourceMap };
    delete copy[gradeId];

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: targetKey, value: copy }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Reset failed: ${err.error || "Database error"}`);
        return;
      }
      if (targetKey === "real_exam_papers") {
        setRealPapersMap(copy);
      } else {
        setCustomPapersMap(copy);
      }
    } catch {
      alert("Network error while resetting paper.");
    }
  };

  const handleOpenDisciplineEdit = (disc: any) => {
    setEditingDiscipline(disc);
    setDiscForm({
      name: disc.name,
      primaryTitle: disc.primaryTitle,
      primaryPoints: disc.primaryPoints.join("\n"),
      secondaryTitle: disc.secondaryTitle,
      secondaryPoints: disc.secondaryPoints.join("\n"),
      extraNotice: disc.extraNotice || "",
    });
  };

  const handleSaveDiscipline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDiscipline) return;

    const updated = disciplines.map((d) => {
      if (d.id === editingDiscipline.id) {
        return {
          ...d,
          name: discForm.name.trim(),
          primaryTitle: discForm.primaryTitle.trim(),
          primaryPoints: discForm.primaryPoints
            .split("\n")
            .map((p) => p.trim())
            .filter((p) => p.length > 0),
          secondaryTitle: discForm.secondaryTitle.trim(),
          secondaryPoints: discForm.secondaryPoints
            .split("\n")
            .map((p) => p.trim())
            .filter((p) => p.length > 0),
          extraNotice: discForm.extraNotice.trim() || undefined,
        };
      }
      return d;
    });

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "disciplines", value: updated }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Failed to save syllabus: ${err.error || "Database error"}`);
        return;
      }
      setDisciplines(updated);
      setEditingDiscipline(null);
      setSyllabusSaved(true);
      setTimeout(() => setSyllabusSaved(false), 3000);
    } catch {
      alert("Network error while saving syllabus.");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaved(false);

    const cleanDuration = Number.isNaN(Number(examDurationMinutes))
      ? 0
      : Math.max(0, Math.floor(Number(examDurationMinutes)));

    const payload = {
      action: "save_settings",
      deadline,
      examDate,
      resultsDate,
      fee,
      examDurationMinutes: cleanDuration,
      whatsapp: whatsapp.replace(/[^0-9]/g, ""),
      adminPin: adminPin.trim() || undefined,
      recoveryQuestion: recoveryQuestion.trim() || undefined,
      recoveryAnswer: recoveryAnswer.trim() || undefined,
    };

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        alert("Session expired. Please re-unlock Admin with your current PIN.");
        setIsUnlocked(false);
        window.dispatchEvent(new Event("mindmory-auth-change"));
        return;
      }
      if (!res.ok) {
        alert(`Failed to save settings: ${data.error || "Database error"}`);
        return;
      }

      setAdminPin("");
      setRecoveryAnswer("");
      setSettingsSaved(true);
      await loadCloudData();
    } catch {
      alert("Network error while saving settings.");
    }
  };

  const handleVerifyPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError("");
    setVerifyingPin(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_pin", pin: pinInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error || "Invalid PIN.");
      } else {
        setIsUnlocked(true);
        setPinInput("");
        window.dispatchEvent(new Event("mindmory-auth-change"));
        loadCloudData();
        loadMergedStudents();
      }
    } catch {
      setPinError("Unable to verify PIN right now.");
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleRecoverPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError("");
    setRecoveryMessage("");

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "recover_pin",
          recoveryAnswer: recoveryAnswerInput.trim(),
          newPin: newResetPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRecoveryError(data.error || "PIN recovery failed.");
        return;
      }

      setRecoveryMessage("PIN reset & saved! Unlocking Admin Panel...");
      setTimeout(() => {
        setShowForgotPin(false);
        setRecoveryAnswerInput("");
        setNewResetPin("");
        setRecoveryMessage("");
        setIsUnlocked(true);
        window.dispatchEvent(new Event("mindmory-auth-change"));
        loadCloudData();
        loadMergedStudents();
      }, 900);
    } catch {
      setRecoveryError("Network error while resetting PIN.");
    }
  };

  const filteredStudents = students.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.name?.toLowerCase().includes(q) ||
      s.rollNo?.toLowerCase().includes(q) ||
      s.school?.toLowerCase().includes(q);
    const matchesCat = filterCategory === "all" || s.category === filterCategory;
    const matchesFee =
      filterFeeStatus === "all" ||
      s.payment_status?.toLowerCase() === filterFeeStatus.toLowerCase();
    return matchesSearch && matchesCat && matchesFee;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterFeeStatus, filterCategory, pageSize]);

  const totalItems = filteredStudents.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedStudents = filteredStudents.slice(startIndex, startIndex + pageSize);

  const approvedCount = students.filter(
    (s) => s.payment_status?.toLowerCase() === "approved"
  ).length;
  const pendingCount = students.filter(
    (s) => s.payment_status?.toLowerCase() === "pending"
  ).length;
  const completedExamsCount = students.filter((s) => Boolean(s.testScore)).length;

  const masterResultRecords = students.filter((s) => {
    const matchesStatus =
      resultFilterStatus === "all" ? true : Boolean(s.testScore);
    const rq = resultSearch.trim().toLowerCase();
    const matchesSearch =
      !rq ||
      s.name?.toLowerCase().includes(rq) ||
      s.rollNo?.toLowerCase().includes(rq) ||
      s.school?.toLowerCase().includes(rq) ||
      s.grade?.toLowerCase().includes(rq);
    return matchesStatus && matchesSearch;
  });

  if (checkingAdmin) {
    return (
      <div className="min-h-screen bg-black text-neutral-300 flex items-center justify-center text-xs font-mono">
        Checking Admin Session...
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-neutral-950 border border-neutral-850 rounded-3xl p-8 space-y-6 shadow-2xl">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-red-950 border border-red-800 flex items-center justify-center text-red-500">
              {showForgotPin ? <KeyRound className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <h1 className="text-xl font-black tracking-tight">
              {showForgotPin ? "Reset Admin PIN" : "Admin Login"}
            </h1>
            <p className="text-xs text-neutral-400">
              {showForgotPin
                ? "Answer your Recovery Question to set a new Admin PIN."
                : "Enter your Admin PIN to manage students, fees, exam papers, and results."}
            </p>
          </div>

          {!showForgotPin ? (
            <form onSubmit={handleVerifyPinSubmit} className="space-y-4">
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter Admin PIN"
                autoFocus
                className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-center text-lg tracking-widest font-mono text-white focus:outline-none focus:border-red-600"
              />
              {pinError && (
                <p className="text-xs text-red-400 text-center font-semibold">{pinError}</p>
              )}
              <button
                type="submit"
                disabled={verifyingPin}
                className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
              >
                {verifyingPin ? "Checking..." : "Unlock Admin Panel"}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPin(true);
                    setPinError("");
                  }}
                  className="text-xs text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
                >
                  Forgot PIN? Reset Here
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRecoverPin} className="space-y-4 text-left">
              <div>
                <label className="block text-[11px] font-bold text-amber-400 mb-1">
                  Recovery Question: {recoveryQuestion}
                </label>
                <input
                  type="text"
                  required
                  value={recoveryAnswerInput}
                  onChange={(e) => setRecoveryAnswerInput(e.target.value)}
                  placeholder="Enter Recovery Answer..."
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-300 mb-1">
                  New Admin PIN
                </label>
                <input
                  type="text"
                  required
                  value={newResetPin}
                  onChange={(e) => setNewResetPin(e.target.value)}
                  placeholder="e.g. 5678"
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-red-600"
                />
              </div>

              {recoveryError && (
                <p className="text-xs text-red-400 text-center font-semibold">{recoveryError}</p>
              )}
              {recoveryMessage && (
                <p className="text-xs text-green-400 text-center font-semibold">{recoveryMessage}</p>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-black font-black rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
              >
                Reset PIN &amp; Unlock
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPin(false);
                    setRecoveryError("");
                  }}
                  className="text-xs text-neutral-400 hover:text-white underline cursor-pointer"
                >
                  ← Back to PIN Login
                </button>
              </div>
            </form>
          )}

          <div className="text-center border-t border-neutral-900 pt-3">
            <Link href="/" className="text-xs text-neutral-500 hover:text-white underline">
              ← Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-neutral-100 font-sans pt-8 pb-24 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-900">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-red-500 mb-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Website</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              MINDMORY Admin Panel
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBackingUp}
              onClick={handleDownloadFullBackup}
              className="px-3.5 py-2 bg-green-950/70 hover:bg-green-900/80 border border-green-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition text-green-300 cursor-pointer disabled:opacity-50"
              title="Download all students, results, papers, syllabus, and settings as a JSON backup file"
            >
              <DatabaseBackup className="w-3.5 h-3.5" />
              <span>{isBackingUp ? "Exporting..." : "Backup Data (.json)"}</span>
            </button>

            <button
              type="button"
              onClick={loadMergedStudents}
              className="px-3.5 py-2 bg-neutral-900 hover:bg-neutral-850 border border-neutral-800 text-xs font-bold rounded-xl flex items-center gap-1.5 transition text-neutral-300 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-red-500 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => handleAdminLogout(false)}
              className="px-3.5 py-2 bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition text-amber-300 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Admin</span>
            </button>

            <button
              type="button"
              onClick={() => handleAdminLogout(true)}
              className="px-3.5 py-2 bg-red-950/70 hover:bg-red-900/80 border border-red-800 text-xs font-bold rounded-xl flex items-center gap-1.5 transition text-red-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* METRICS ROW */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("students")}
            className="bg-neutral-950 border border-neutral-850 hover:border-red-600 p-4 sm:p-5 rounded-2xl flex items-center justify-between text-left transition cursor-pointer"
          >
            <div>
              <span className="text-[10px] font-mono text-neutral-500 uppercase block">
                Total Students
              </span>
              <span className="text-xl sm:text-2xl font-black text-white">{students.length}</span>
            </div>
            <Users className="w-6 h-6 text-red-500" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("students");
              setFilterFeeStatus("Approved");
            }}
            className="bg-neutral-950 border border-neutral-850 hover:border-green-600 p-4 sm:p-5 rounded-2xl flex items-center justify-between text-left transition cursor-pointer"
          >
            <div>
              <span className="text-[10px] font-mono text-green-500 uppercase block">
                Fee Approved
              </span>
              <span className="text-xl sm:text-2xl font-black text-green-400">{approvedCount}</span>
            </div>
            <ShieldCheck className="w-6 h-6 text-green-500" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("students");
              setFilterFeeStatus("Pending");
            }}
            className="bg-neutral-950 border border-neutral-850 hover:border-amber-500 p-4 sm:p-5 rounded-2xl flex items-center justify-between text-left transition cursor-pointer"
          >
            <div>
              <span className="text-[10px] font-mono text-amber-500 uppercase block">
                Fee Pending
              </span>
              <span className="text-xl sm:text-2xl font-black text-amber-400">{pendingCount}</span>
            </div>
            <Coins className="w-6 h-6 text-amber-500" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("results-sheet")}
            className="bg-neutral-950 border border-neutral-850 hover:border-amber-500 p-4 sm:p-5 rounded-2xl flex items-center justify-between text-left transition cursor-pointer"
          >
            <div>
              <span className="text-[10px] font-mono text-amber-400 uppercase block">
                Completed Exams
              </span>
              <span className="text-xl sm:text-2xl font-black text-white">{completedExamsCount}</span>
            </div>
            <Trophy className="w-6 h-6 text-amber-400" />
          </button>
        </div>

        {/* SIMPLE 5-TAB NAVIGATION */}
        <div className="flex overflow-x-auto border-b border-neutral-900 gap-6 text-xs font-bold whitespace-nowrap">
          <button
            onClick={() => setActiveTab("students")}
            className={`pb-3 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "students"
                ? "text-red-500 border-b-2 border-red-600"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Students &amp; Fee</span>
          </button>

          <button
            onClick={() => setActiveTab("results-sheet")}
            className={`pb-3 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "results-sheet"
                ? "text-amber-400 border-b-2 border-amber-500"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Results &amp; Reports ({completedExamsCount})</span>
          </button>

          <button
            onClick={() => setActiveTab("paper-uploader")}
            className={`pb-3 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "paper-uploader"
                ? "text-red-500 border-b-2 border-red-600"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <FileUp className="w-4 h-4 text-amber-400" />
            <span>Exam Papers</span>
          </button>

          <button
            onClick={() => setActiveTab("syllabus")}
            className={`pb-3 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "syllabus"
                ? "text-red-500 border-b-2 border-red-600"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Syllabus</span>
          </button>

          <button
            onClick={() => setActiveTab("settings")}
            className={`pb-3 transition flex items-center gap-2 cursor-pointer ${
              activeTab === "settings"
                ? "text-red-500 border-b-2 border-red-600"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings &amp; PIN</span>
          </button>
        </div>

        {/* TAB 1: STUDENTS & FEE */}
        {activeTab === "students" && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row gap-3 items-center justify-between bg-neutral-950 border border-neutral-850 p-4 rounded-2xl">
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search name, roll no, or school..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-black border border-neutral-800 rounded-xl pl-10 pr-4 py-2 text-xs text-white focus:outline-none focus:border-red-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterFeeStatus}
                  onChange={(e) => setFilterFeeStatus(e.target.value)}
                  className="bg-black border border-neutral-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="all">All Fees</option>
                  <option value="Approved">Approved</option>
                  <option value="Pending">Pending</option>
                  <option value="Rejected">Rejected</option>
                </select>

                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="bg-black border border-neutral-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="all">All Subjects</option>
                  {categoriesList.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-black border border-neutral-800 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono"
                >
                  <option value={10}>10 / page</option>
                  <option value={15}>15 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>
            </div>

            <div className="bg-neutral-950 border border-neutral-850 rounded-2xl overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-900/80 text-neutral-400 uppercase font-mono text-[10px] border-b border-neutral-850">
                    <tr>
                      <th className="py-3 px-4">Roll No</th>
                      <th className="py-3 px-4">Student &amp; Father</th>
                      <th className="py-3 px-4">Grade &amp; Subject</th>
                      <th className="py-3 px-4">School</th>
                      <th className="py-3 px-4 text-center">Bank Slip</th>
                      <th className="py-3 px-4 text-center">Fee Status</th>
                      <th className="py-3 px-4 text-center">Score</th>
                      <th className="py-3 px-4 text-right">Edit / Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-900 text-neutral-300">
                    {paginatedStudents.length > 0 ? (
                      paginatedStudents.map((st) => (
                        <tr key={st.id || st.rollNo} className="hover:bg-neutral-900/40 transition">
                          <td className="py-3 px-4 font-mono font-bold text-red-400 whitespace-nowrap">
                            {st.rollNo}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-bold text-white block">{st.name}</span>
                            <span className="text-[11px] text-neutral-500 block">
                              {st.fatherName || "—"}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="text-neutral-400">{st.grade} • </span>
                            <span className="text-amber-400 font-semibold">{st.category}</span>
                          </td>
                          <td className="py-3 px-4 text-neutral-400 truncate max-w-xs">
                            {st.school}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {st.depositSlipData ? (
                              <button
                                type="button"
                                onClick={() => setViewingSlip(st)}
                                className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 hover:border-amber-500 text-amber-400 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View Slip</span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-neutral-600">
                                {st.depositSlipName || "No Slip"}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <select
                              value={st.payment_status || "Pending"}
                              onChange={(e) => handleUpdateFeeStatus(st.rollNo, e.target.value)}
                              className={`text-[10px] font-bold uppercase rounded-lg px-2 py-1 border transition cursor-pointer ${
                                (st.payment_status || "").toLowerCase() === "approved"
                                  ? "bg-green-950/80 text-green-400 border-green-800"
                                  : (st.payment_status || "").toLowerCase() === "rejected"
                                  ? "bg-red-950/80 text-red-400 border-red-800"
                                  : "bg-amber-950/80 text-amber-400 border-amber-800"
                              }`}
                            >
                              <option value="Approved" className="bg-black text-green-400">
                                ✓ Approved
                              </option>
                              <option value="Pending" className="bg-black text-amber-400">
                                Pending
                              </option>
                              <option value="Rejected" className="bg-black text-red-400">
                                ✗ Rejected
                              </option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap font-mono font-bold">
                            {st.testScore ? (
                              <span className="text-green-400 bg-green-950/60 border border-green-900 px-2 py-0.5 rounded">
                                {st.testScore}
                              </span>
                            ) : (
                              <span className="text-neutral-600 text-[11px]">Pending</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(st)}
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-850 cursor-pointer"
                                title="Edit Student or Reset Password"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCandidate(st.rollNo)}
                                className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-neutral-850 cursor-pointer"
                                title="Delete Student"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-neutral-500">
                          No student records found matching your filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-neutral-900/50 border-t border-neutral-900 px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <span className="text-neutral-400">
                  Showing{" "}
                  <span className="font-bold text-white">
                    {totalItems === 0 ? 0 : startIndex + 1}
                  </span>{" "}
                  to{" "}
                  <span className="font-bold text-white">
                    {Math.min(startIndex + pageSize, totalItems)}
                  </span>{" "}
                  of <span className="font-bold text-white">{totalItems}</span> students
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                    className="px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-850 disabled:opacity-30 border border-neutral-800 text-white rounded-xl font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>

                  <span className="px-3 py-1 bg-black border border-neutral-800 text-neutral-300 font-mono rounded-lg">
                    {currentPage} / {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                    className="px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-850 disabled:opacity-30 border border-neutral-800 text-white rounded-xl font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: RESULTS & INDIVIDUAL REPORTS */}
        {activeTab === "results-sheet" && (
          <div className="space-y-8 text-left">
            <div className="space-y-4">
              <div className="bg-neutral-950 border border-neutral-850 p-5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-black text-white">
                    All Exam Results ({masterResultRecords.length})
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    View scores, filter students, or download the combined PDF report.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                  <div className="relative flex-1 md:w-60">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-neutral-500" />
                    <input
                      type="text"
                      placeholder="Filter by name, roll, grade..."
                      value={resultSearch}
                      onChange={(e) => setResultSearch(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <select
                    value={resultFilterStatus}
                    onChange={(e) => setResultFilterStatus(e.target.value as "completed" | "all")}
                    className="bg-black border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white font-bold"
                  >
                    <option value="completed">Completed Only ({completedExamsCount})</option>
                    <option value="all">All Registered ({students.length})</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => handleExportMasterResultsPDF(masterResultRecords)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg shadow-red-600/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download All PDF</span>
                  </button>
                </div>
              </div>

              <div className="bg-neutral-950 border border-neutral-850 rounded-2xl overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-900/80 text-neutral-400 uppercase font-mono text-[10px] border-b border-neutral-850">
                      <tr>
                        <th className="py-3 px-4">#</th>
                        <th className="py-3 px-4">Roll No</th>
                        <th className="py-3 px-4">Student Name</th>
                        <th className="py-3 px-4">School</th>
                        <th className="py-3 px-4">Grade</th>
                        <th className="py-3 px-4 text-center">Score</th>
                        <th className="py-3 px-4 text-center">Percentage</th>
                        <th className="py-3 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-900 text-neutral-300">
                      {masterResultRecords.length > 0 ? (
                        masterResultRecords.map((r, idx) => {
                          let pct = r.testPercentage;
                          if (
                            pct === undefined &&
                            typeof r.testScore === "string" &&
                            r.testScore.includes("/")
                          ) {
                            const [c, t] = r.testScore.split("/").map(Number);
                            if (t > 0) pct = Math.round((c / t) * 100);
                          }

                          return (
                            <tr
                              key={r.rollNo + "_" + idx}
                              className="hover:bg-neutral-900/40 transition"
                            >
                              <td className="py-3 px-4 font-mono text-neutral-500">{idx + 1}</td>
                              <td className="py-3 px-4 font-mono font-bold text-red-400 whitespace-nowrap">
                                {r.rollNo}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="font-bold text-white block">{r.name}</span>
                                <span className="text-[10px] text-neutral-500">{r.category}</span>
                              </td>
                              <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                                {r.school}
                              </td>
                              <td className="py-3 px-4 text-amber-400 font-semibold whitespace-nowrap">
                                {r.grade}
                              </td>
                              <td className="py-3 px-4 text-center font-mono font-black text-white whitespace-nowrap">
                                {r.testScore || "—"}
                              </td>
                              <td className="py-3 px-4 text-center font-mono font-bold whitespace-nowrap">
                                {pct !== undefined ? (
                                  <span
                                    className={`px-2 py-0.5 rounded border ${
                                      pct >= 70
                                        ? "bg-green-950/70 border-green-800 text-green-400"
                                        : pct >= 40
                                        ? "bg-amber-950/70 border-amber-800 text-amber-400"
                                        : "bg-red-950/70 border-red-800 text-red-400"
                                    }`}
                                  >
                                    {pct}%
                                  </span>
                                ) : (
                                  <span className="text-neutral-600">—</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                {r.testScore ? (
                                  <span className="px-2.5 py-0.5 rounded-full bg-green-950 border border-green-800 text-green-400 text-[10px] font-bold uppercase">
                                    Completed
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-0.5 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-500 text-[10px] font-bold uppercase">
                                    Pending
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={8} className="text-center py-10 text-neutral-500">
                            No completed exam records match your filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <StudentProgressViewer />
          </div>
        )}

        {/* TAB 3: EXAM PAPERS (REAL EXAM vs MODEL PAPER) */}
        {activeTab === "paper-uploader" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
            <div className="lg:col-span-8 bg-neutral-950 border border-neutral-850 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-900 pb-4">
                <div>
                  <h2 className="text-xl font-black text-white">Upload or Edit Exam Papers</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Keep Real Exam Papers separate from Public Practice Model Papers.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSavedPaperToEditor}
                    className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-green-400 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Load Existing Paper</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleTemplate}
                    className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-amber-400 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sample Format</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPaperTarget("real_exam_papers");
                    setParsedPreview([]);
                    setPaperUploadSuccess("");
                  }}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    paperTarget === "real_exam_papers"
                      ? "bg-red-950/60 border-red-500 shadow-[0_0_20px_rgba(220,38,38,0.25)]"
                      : "bg-black border-neutral-850 hover:border-neutral-700"
                  }`}
                >
                  <Lock
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      paperTarget === "real_exam_papers" ? "text-red-400" : "text-neutral-500"
                    }`}
                  />
                  <div>
                    <span className="text-xs font-black text-white block">
                      1. Real Exam Paper (Private)
                    </span>
                    <span className="text-[11px] text-neutral-400 block mt-0.5">
                      Hidden from public. Only approved students see this inside the Exam Terminal.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPaperTarget("custom_papers");
                    setParsedPreview([]);
                    setPaperUploadSuccess("");
                  }}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    paperTarget === "custom_papers"
                      ? "bg-amber-950/50 border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.2)]"
                      : "bg-black border-neutral-850 hover:border-neutral-700"
                  }`}
                >
                  <BookOpen
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      paperTarget === "custom_papers" ? "text-amber-400" : "text-neutral-500"
                    }`}
                  />
                  <div>
                    <span className="text-xs font-black text-white block">
                      2. Practice Model Paper (Public)
                    </span>
                    <span className="text-[11px] text-neutral-400 block mt-0.5">
                      Shown on the Model Papers page for free student practice.
                    </span>
                  </div>
                </button>
              </div>

              {paperUploadSuccess && (
                <div className="bg-green-950/80 border border-green-700 text-green-300 p-4 rounded-2xl text-xs font-bold flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
                  <span>{paperUploadSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Grade</label>
                  <select
                    value={selectedUploadGrade}
                    onChange={(e) => setSelectedUploadGrade(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:border-red-600 focus:outline-none"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Subject</label>
                  <select
                    value={uploadSubject}
                    onChange={(e) => setUploadSubject(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:border-red-600 focus:outline-none"
                  >
                    <option value="General Knowledge">General Knowledge</option>
                    <option value="Art & Creative Expression">Art &amp; Creative Expression</option>
                    <option value="Science & Discovery">Science &amp; Discovery</option>
                    <option value="Mathematics Olympiad">Mathematics Olympiad</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Label</label>
                  <input
                    type="text"
                    value={uploadDuration}
                    onChange={(e) => setUploadDuration(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:border-red-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Save Mode</label>
                  <select
                    value={uploadMode}
                    onChange={(e) => setUploadMode(e.target.value as "replace" | "append")}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:border-red-600 focus:outline-none"
                  >
                    <option value="replace">Replace Paper</option>
                    <option value="append">Add to Existing</option>
                  </select>
                </div>
              </div>

              <div className="bg-black border border-dashed border-neutral-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-neutral-400 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-red-500" />
                  <span>Upload a .TXT file or paste MCQs below:</span>
                </span>
                <input
                  type="file"
                  accept=".txt"
                  onChange={handleFileUploadTxt}
                  className="text-xs text-neutral-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-neutral-800 file:text-white hover:file:bg-red-600 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                  Questions for{" "}
                  <span
                    className={
                      paperTarget === "real_exam_papers" ? "text-red-400" : "text-amber-400"
                    }
                  >
                    {paperTarget === "real_exam_papers"
                      ? "REAL EXAM (PRIVATE)"
                      : "MODEL PAPER (PUBLIC)"}
                  </span>
                </label>
                <textarea
                  rows={10}
                  value={rawMcqText}
                  onChange={(e) => setRawMcqText(e.target.value)}
                  placeholder={`1. What is the capital of Pakistan?\na) Karachi\nb) Islamabad\nc) Lahore\nAns: b`}
                  className="w-full bg-black border border-neutral-800 rounded-2xl p-4 text-xs font-mono text-neutral-100 focus:outline-none focus:border-red-600 leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handlePreviewMCQs}
                  className="px-5 py-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold rounded-xl text-xs cursor-pointer"
                >
                  Check Format ({parseBulkMCQs(rawMcqText, "").length} Detected)
                </button>

                <button
                  type="button"
                  onClick={handlePublishPaper}
                  className={`px-6 py-3 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-lg cursor-pointer flex items-center gap-2 ${
                    paperTarget === "real_exam_papers"
                      ? "bg-red-600 hover:bg-red-700 shadow-red-600/30"
                      : "bg-amber-600 hover:bg-amber-700 shadow-amber-600/30"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {paperTarget === "real_exam_papers"
                      ? "Save Real Exam Paper"
                      : "Publish Model Paper"}
                  </span>
                </button>
              </div>

              {parsedPreview.length > 0 && (
                <div className="bg-black border border-neutral-800 rounded-2xl p-4 space-y-2 max-h-60 overflow-y-auto">
                  <span className="text-[11px] font-bold text-green-400 uppercase block">
                    Preview ({parsedPreview.length} Questions):
                  </span>
                  {parsedPreview.slice(0, 10).map((item) => (
                    <div key={item.id} className="text-xs border-b border-neutral-900 pb-2">
                      <p className="font-bold text-white">
                        {item.id}. {item.q}
                      </p>
                      <p className="text-neutral-400">
                        {item.options.join(" | ")} —{" "}
                        <span className="text-green-400 font-bold uppercase">
                          Ans: {item.correct}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-neutral-950 border border-neutral-850 rounded-3xl p-6 space-y-4 shadow-2xl h-fit">
              <h3 className="text-base font-black text-white border-b border-neutral-900 pb-3">
                Grade Status
              </h3>

              <div className="space-y-2.5">
                {GRADE_OPTIONS.map((g) => {
                  const secret = realPapersMap[g.id];
                  const model = customPapersMap[g.id];
                  return (
                    <div
                      key={g.id}
                      className="bg-black border border-neutral-850 rounded-xl p-3 space-y-1.5 text-xs"
                    >
                      <span className="font-bold text-white block">{g.label}</span>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className={secret ? "text-red-400 font-semibold" : "text-neutral-500"}>
                          Real Exam: {secret ? `${secret.questions.length} MCQs` : "Not Uploaded"}
                        </span>
                        {secret && (
                          <button
                            type="button"
                            onClick={() => handleResetGradePaper(g.id, "real_exam_papers")}
                            className="text-[10px] font-bold text-red-400 hover:text-red-300 underline cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className={model ? "text-amber-400 font-semibold" : "text-neutral-500"}>
                          Model Paper: {model ? `${model.questions.length} MCQs` : "Default"}
                        </span>
                        {model && (
                          <button
                            type="button"
                            onClick={() => handleResetGradePaper(g.id, "custom_papers")}
                            className="text-[10px] font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SYLLABUS */}
        {activeTab === "syllabus" && (
          <div className="space-y-6 text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-white">Subjects &amp; Syllabus</h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Update syllabus topics for each subject here.
                </p>
              </div>

              {syllabusSaved && (
                <span className="text-xs text-green-400 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Syllabus Saved!
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {disciplines.map((cat) => (
                <div
                  key={cat.id}
                  className="bg-neutral-950 border border-neutral-850 rounded-2xl p-6 space-y-4 shadow-xl flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-neutral-900 pb-3">
                      <h3 className="text-base font-black text-white">{cat.name}</h3>
                      <button
                        type="button"
                        onClick={() => handleOpenDisciplineEdit(cat)}
                        className="px-3 py-1 bg-neutral-900 hover:bg-neutral-850 border border-neutral-800 text-amber-400 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>

                    <div>
                      <span className="text-[10px] font-mono text-red-400 uppercase font-bold block mb-1">
                        Grades 1-5: {cat.primaryTitle}
                      </span>
                      <ul className="space-y-1 text-xs text-neutral-400 list-disc pl-4">
                        {cat.primaryPoints.slice(0, 3).map((pt: string, idx: number) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-neutral-900">
                      <span className="text-[10px] font-mono text-amber-400 uppercase font-bold block mb-1">
                        Grades 6-10: {cat.secondaryTitle}
                      </span>
                      <ul className="space-y-1 text-xs text-neutral-400 list-disc pl-4">
                        {cat.secondaryPoints.slice(0, 3).map((pt: string, idx: number) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: SETTINGS & PIN */}
        {activeTab === "settings" && (
          <div className="bg-neutral-950 border border-neutral-850 rounded-3xl p-6 sm:p-8 max-w-2xl space-y-6 text-left shadow-2xl">
            <h2 className="text-xl font-black text-white">
              Contest Dates, Exam Time &amp; Admin PIN
            </h2>
            {settingsSaved && (
              <div className="bg-green-950/80 border border-green-800 text-green-300 p-3.5 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                <span>✓ Settings &amp; PIN saved!</span>
                <button
                  type="button"
                  onClick={() => handleAdminLogout(false)}
                  className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-black font-black rounded-lg text-[11px] cursor-pointer"
                >
                  Lock &amp; Test PIN
                </button>
              </div>
            )}
            <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    Registration Deadline
                  </label>
                  <input
                    type="text"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">Exam Date</label>
                  <input
                    type="text"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">Results Date</label>
                  <input
                    type="text"
                    value={resultsDate}
                    onChange={(e) => setResultsDate(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="bg-neutral-900/60 border border-amber-800/50 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-amber-400 font-bold text-xs flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    <span>Official Exam Time Limit</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-black border border-neutral-800 text-green-400">
                    {examDurationMinutes === 0
                      ? "No Time Limit"
                      : `${examDurationMinutes} Minutes`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "No Time Limit", val: 0 },
                    { label: "15 Mins", val: 15 },
                    { label: "30 Mins", val: 30 },
                    { label: "1 Hour", val: 60 },
                    { label: "2 Hours", val: 120 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setExamDurationMinutes(preset.val)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        examDurationMinutes === preset.val
                          ? "bg-amber-500 text-black border-amber-400"
                          : "bg-black text-neutral-300 border-neutral-800 hover:border-amber-600"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">
                    Custom Minutes (0 = No Time Limit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={examDurationMinutes}
                    onChange={(e) => setExamDurationMinutes(Math.max(0, Number(e.target.value)))}
                    className="w-full bg-black border border-amber-700/70 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">Entry Fee (PKR)</label>
                  <input
                    type="number"
                    value={fee}
                    onChange={(e) => setFee(Number(e.target.value))}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-300 font-bold mb-1">
                    WhatsApp Helpline
                  </label>
                  <input
                    type="text"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-300 font-bold mb-1">
                  New Admin PIN (Optional — Leave blank to keep current)
                </label>
                <input
                  type="text"
                  placeholder="Enter new PIN (min 4 chars)..."
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                  <KeyRound className="w-4 h-4" />
                  <span>PIN Recovery Question &amp; Answer</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-400 font-bold mb-1">
                      Security Question
                    </label>
                    <input
                      type="text"
                      value={recoveryQuestion}
                      onChange={(e) => setRecoveryQuestion(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-400 font-bold mb-1">
                      New Recovery Answer (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Leave blank to keep existing"
                      value={recoveryAnswer}
                      onChange={(e) => setRecoveryAnswer(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs uppercase cursor-pointer"
              >
                Save Settings
              </button>
            </form>
          </div>
        )}

        {/* COLLAPSIBLE OPTIONAL TOOLS */}
        <div className="pt-4 border-t border-neutral-900">
          <button
            type="button"
            onClick={() => setShowExtraTools((v) => !v)}
            className="px-4 py-2.5 bg-neutral-950 hover:bg-neutral-900 border border-neutral-800 rounded-xl text-xs font-bold text-neutral-400 hover:text-white inline-flex items-center gap-2 cursor-pointer transition"
          >
            {showExtraTools ? (
              <ChevronUp className="w-4 h-4 text-amber-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-amber-400" />
            )}
            <span>
              {showExtraTools
                ? "Hide Extra Site Tools (Gallery & Downloads)"
                : "Show Extra Site Tools (Gallery & Downloads)"}
            </span>
          </button>

          {showExtraTools && (
            <div className="mt-6 space-y-8">
              <GalleryPhotoManager />
              <DownloadsManager />
            </div>
          )}
        </div>
      </div>

      {/* VIEW BANK DEPOSIT SLIP MODAL */}
      {viewingSlip && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 max-w-lg w-full space-y-4 text-white relative shadow-2xl text-left">
            <button
              type="button"
              onClick={() => setViewingSlip(null)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-base font-black">
              Bank Slip — {viewingSlip.rollNo} ({viewingSlip.name})
            </h3>
            <p className="text-xs text-neutral-400">File: {viewingSlip.depositSlipName}</p>
            {viewingSlip.depositSlipData?.startsWith("data:image") ? (
              <img
                src={viewingSlip.depositSlipData}
                alt="Bank Deposit Slip"
                className="w-full max-h-96 object-contain rounded-xl border border-neutral-800 bg-black"
              />
            ) : (
              <a
                href={viewingSlip.depositSlipData}
                download={viewingSlip.depositSlipName || "deposit-slip.pdf"}
                className="inline-block px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold"
              >
                Download Deposit Slip PDF
              </a>
            )}
          </div>
        </div>
      )}

      {/* EDIT SYLLABUS MODAL */}
      {editingDiscipline && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-4 text-white relative shadow-2xl text-left my-8">
            <button
              type="button"
              onClick={() => setEditingDiscipline(null)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black">Edit Syllabus: {editingDiscipline.name}</h3>

            <form onSubmit={handleSaveDiscipline} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-neutral-300 mb-1">Subject Name</label>
                <input
                  type="text"
                  required
                  value={discForm.name}
                  onChange={(e) => setDiscForm({ ...discForm, name: e.target.value })}
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="bg-neutral-900/60 p-3 rounded-xl border border-neutral-850 space-y-2">
                <span className="text-[10px] font-mono text-red-400 uppercase font-bold block">
                  Grades 1-5
                </span>
                <input
                  type="text"
                  placeholder="Primary Title"
                  value={discForm.primaryTitle}
                  onChange={(e) => setDiscForm({ ...discForm, primaryTitle: e.target.value })}
                  className="w-full bg-black border border-neutral-800 rounded-lg px-2.5 py-1.5 text-white"
                />
                <textarea
                  rows={3}
                  placeholder="Points (1 line = 1 point)"
                  value={discForm.primaryPoints}
                  onChange={(e) => setDiscForm({ ...discForm, primaryPoints: e.target.value })}
                  className="w-full bg-black border border-neutral-800 rounded-lg px-2.5 py-1.5 text-white resize-none"
                />
              </div>

              <div className="bg-neutral-900/60 p-3 rounded-xl border border-neutral-850 space-y-2">
                <span className="text-[10px] font-mono text-amber-400 uppercase font-bold block">
                  Grades 6-10
                </span>
                <input
                  type="text"
                  placeholder="Secondary Title"
                  value={discForm.secondaryTitle}
                  onChange={(e) => setDiscForm({ ...discForm, secondaryTitle: e.target.value })}
                  className="w-full bg-black border border-neutral-800 rounded-lg px-2.5 py-1.5 text-white"
                />
                <textarea
                  rows={3}
                  placeholder="Points (1 line = 1 point)"
                  value={discForm.secondaryPoints}
                  onChange={(e) => setDiscForm({ ...discForm, secondaryPoints: e.target.value })}
                  className="w-full bg-black border border-neutral-800 rounded-lg px-2.5 py-1.5 text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDiscipline(null)}
                  className="px-4 py-2 bg-neutral-900 text-neutral-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT MODAL */}
      {editingCandidate && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-4 text-white relative shadow-2xl text-left my-8">
            <button
              type="button"
              onClick={() => setEditingCandidate(null)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black">Edit Student: {editingCandidate.rollNo}</h3>

            <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Student Name</label>
                  <input
                    type="text"
                    required
                    value={editFormData.name}
                    onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Father Name</label>
                  <input
                    type="text"
                    required
                    value={editFormData.fatherName}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, fatherName: e.target.value })
                    }
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-400 font-bold mb-1">School Name</label>
                <input
                  type="text"
                  required
                  value={editFormData.school}
                  onChange={(e) => setEditFormData({ ...editFormData, school: e.target.value })}
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-red-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Grade</label>
                  <select
                    value={editFormData.grade}
                    onChange={(e) => setEditFormData({ ...editFormData, grade: e.target.value })}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-red-600"
                  >
                    <option value="Grade 1">Grade 1</option>
                    <option value="Grade 2">Grade 2</option>
                    <option value="Grade 3">Grade 3</option>
                    <option value="Grade 4">Grade 4</option>
                    <option value="Grade 5">Grade 5</option>
                    <option value="Grade 6">Grade 6</option>
                    <option value="Grade 7">Grade 7</option>
                    <option value="Grade 8">Grade 8</option>
                    <option value="Grade 9">Grade 9</option>
                    <option value="Grade 10">Grade 10</option>
                    <option value="O Levels">O Levels</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Subject</label>
                  <select
                    value={editFormData.category}
                    onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-red-600"
                  >
                    {categoriesList.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-red-600 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Fee Status</label>
                  <select
                    value={editFormData.payment_status}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, payment_status: e.target.value })
                    }
                    className="w-full bg-black border border-neutral-800 rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-red-600 font-bold"
                  >
                    <option value="Approved">Approved</option>
                    <option value="Pending">Pending</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-neutral-400 font-bold mb-1">
                  Reset User Password (Optional — Min 6 chars)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to keep existing password"
                  value={editFormData.newPassword}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, newPassword: e.target.value })
                  }
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-red-600 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCandidate(null)}
                  className="px-4 py-2 bg-neutral-900 text-neutral-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
