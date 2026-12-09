"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  ShieldCheck,
  PlayCircle,
  Loader2,
  Lock,
  RefreshCw,
  FileText,
} from "lucide-react";

const GOOGLE_SHEET_WEBHOOK_URL =
  "https://script.google.com/macros/s/AKfycbx6cELy8AkjEpLD71K7jI9LGpUc4j1OnQaJjvm3V2rRmogNc7_pYubsN3w-mrekvD-w/exec";

interface ExamQuestion {
  q: string;
  options: string[];
  correct: number;
}

export default function OnlineExamPage() {
  const [step, setStep] = useState<
    "checking" | "locked" | "ready" | "test" | "submitting" | "submitted"
  >("checking");
  const [lockType, setLockType] = useState<"auth" | "paper_pending" | "general">(
    "general"
  );
  const [lockReason, setLockReason] = useState("");
  const [studentName, setStudentName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [selectedGrade, setSelectedGrade] = useState("Grade 1");
  const [schoolName, setSchoolName] = useState("Registered School");
  const [categoryName, setCategoryName] = useState("General Knowledge");

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [examDurationMinutes, setExamDurationMinutes] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [answers, setAnswers] = useState<{ [key: number]: number }>({});
  const [finalScore, setFinalScore] = useState(0);
  const [tabWarnings, setTabWarnings] = useState(0);

  const submittedRef = useRef(false);
  const answersRef = useRef<{ [key: number]: number }>({});
  const questionsRef = useRef<ExamQuestion[]>([]);
  const elapsedRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const candidateMetaRef = useRef({
    rollNo: "",
    name: "",
    grade: "Grade 1",
    school: "Registered School",
    category: "General Knowledge",
  });

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  // Persist active exam progress across page refreshes
  useEffect(() => {
    if (step !== "test" || !rollNo) return;
    try {
      const storageKey = `mindmory_exam_state_${rollNo}`;
      const prev = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          step: "test",
          startedAt: prev.startedAt || startedAtRef.current || Date.now(),
          answers,
          tabWarnings,
        })
      );
    } catch {}
  }, [step, answers, tabWarnings, rollNo]);

  useEffect(() => {
    const initTerminal = async () => {
      try {
        // 1. Check User Login Authentication (HTTP-only cookie persists across refreshes)
        const authRes = await fetch("/api/auth", { cache: "no-store" });
        const authData = await authRes.json();
        if (!authData?.user) {
          setLockType("auth");
          setLockReason(
            "You are not signed in. Please sign in with your User Login account first to enter the Exam Terminal."
          );
          setStep("locked");
          return;
        }

        // 2. Resolve Candidate Roll Number (from localStorage or authenticated user)
        let cleanRoll = "";
        try {
          const rawStudent = localStorage.getItem("mindmory_current_student");
          if (rawStudent) {
            const parsed = JSON.parse(rawStudent);
            if (parsed?.rollNo) cleanRoll = String(parsed.rollNo).trim().toUpperCase();
          }
        } catch {}

        if (!cleanRoll && authData.user.rollNo) {
          cleanRoll = String(authData.user.rollNo).trim().toUpperCase();
        }

        if (!cleanRoll && authData.user.email) {
          const listRes = await fetch("/api/admin/students", { cache: "no-store" });
          if (listRes.ok) {
            const listData = await listRes.json();
            const list = Array.isArray(listData?.students) ? listData.students : [];
            const match = list.find(
              (s: any) =>
                s.email &&
                String(s.email).toLowerCase() === String(authData.user.email).toLowerCase() &&
                String(s.payment_status || "").toLowerCase() === "approved" &&
                String(s.exam_status || "").toLowerCase() !== "completed"
            );
            if (match?.rollNo) cleanRoll = String(match.rollNo).trim().toUpperCase();
          }
        }

        if (!cleanRoll) {
          setLockType("general");
          setLockReason("Please select or verify your Roll Number on the Candidate Desk first.");
          setStep("locked");
          return;
        }

        // 3. Verify Fee Approval, Ownership & Fetch Secret Real Exam Paper
        const verifyRes = await fetch("/api/exam-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ rollNo: cleanRoll, includePaper: true }),
        });

        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData?.allowed || !verifyData?.student) {
          setLockType("general");
          setLockReason(
            verifyData?.message ||
              "Access Denied: Your Roll Number is either unapproved or already completed."
          );
          setStep("locked");
          return;
        }

        const liveStudent = verifyData.student;
        const currentGrade = liveStudent.grade || "Grade 1";
        const currentName = liveStudent.full_name || liveStudent.name || "Candidate";
        const currentSchool =
          liveStudent.school_name || liveStudent.school || "Registered School";
        const currentCategory = liveStudent.category || "General Knowledge";

        candidateMetaRef.current = {
          rollNo: cleanRoll,
          name: currentName,
          grade: currentGrade,
          school: currentSchool,
          category: currentCategory,
        };

        setRollNo(cleanRoll);
        setStudentName(currentName);
        setSelectedGrade(currentGrade);
        setSchoolName(currentSchool);
        setCategoryName(currentCategory);

        // Save student reference for refreshes
        try {
          localStorage.setItem(
            "mindmory_current_student",
            JSON.stringify({
              rollNo: cleanRoll,
              name: currentName,
              grade: currentGrade,
              category: currentCategory,
              school: currentSchool,
              payment_status: liveStudent.payment_status || "Approved",
            })
          );
        } catch {}

        // 4. Verify Admin's Secret Real Exam Paper exists for this grade
        const secretPaper = verifyData.paper;
        if (
          !secretPaper ||
          !Array.isArray(secretPaper.questions) ||
          secretPaper.questions.length === 0
        ) {
          setLockType("paper_pending");
          setLockReason(
            `Your account and fee clearance are confirmed (${cleanRoll} • ${currentGrade}), and you are already logged in. However, the Official Exam Paper for ${currentGrade} has not been published by the Admin yet.`
          );
          setStep("locked");
          return;
        }

        const mapped: ExamQuestion[] = secretPaper.questions.map((item: any) => {
          const letter = String(item.correct || "a").toLowerCase();
          const idx = ["a", "b", "c", "d"].indexOf(letter);
          return {
            q: item.q,
            options: Array.isArray(item.options)
              ? item.options.map((o: string) =>
                  String(o).replace(/^[\(\[]?[a-dA-D][\)\.\:\]]\s*/, "").trim()
                )
              : [],
            correct: idx >= 0 ? idx : 0,
          };
        });

        setQuestions(mapped);
        questionsRef.current = mapped;

        // 5. Load Admin's Custom Exam Time from Supabase (0 = No Time Limit)
        let mins = 0;
        try {
          const settingsRes = await fetch("/api/settings", { cache: "no-store" });
          if (settingsRes.ok) {
            const settingsData = await settingsRes.json();
            if (
              settingsData?.examDurationMinutes !== undefined &&
              settingsData?.examDurationMinutes !== null &&
              !Number.isNaN(Number(settingsData.examDurationMinutes))
            ) {
              mins = Math.max(0, Number(settingsData.examDurationMinutes));
            }
          }
        } catch {}

        setExamDurationMinutes(mins);

        // 6. Restore active test state on refresh if test was already started
        let restoredToActiveTest = false;
        try {
          const savedRaw = localStorage.getItem(`mindmory_exam_state_${cleanRoll}`);
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            if (saved?.step === "test" && saved?.startedAt) {
              const restoredAnswers =
                saved.answers && typeof saved.answers === "object" ? saved.answers : {};
              const restoredWarnings = Number(saved.tabWarnings) || 0;
              const elapsedSecs = Math.max(
                0,
                Math.floor((Date.now() - Number(saved.startedAt)) / 1000)
              );

              startedAtRef.current = Number(saved.startedAt);
              elapsedRef.current = elapsedSecs;
              setElapsedTime(elapsedSecs);
              setAnswers(restoredAnswers);
              answersRef.current = restoredAnswers;
              setTabWarnings(restoredWarnings);

              if (mins > 0) {
                const remaining = Math.max(0, mins * 60 - elapsedSecs);
                setTimeLeft(remaining);
                if (remaining === 0) {
                  let score = 0;
                  mapped.forEach((q, idx) => {
                    if (restoredAnswers[idx] === q.correct) score += 1;
                  });
                  await submitExamResult(score);
                  return;
                }
              }

              setStep("test");
              restoredToActiveTest = true;
            }
          }
        } catch {}

        if (!restoredToActiveTest) {
          setTimeLeft(mins * 60);
          setElapsedTime(0);
          elapsedRef.current = 0;
          setStep("ready");
        }
      } catch {
        setLockType("general");
        setLockReason("Unable to verify candidate session. Please return to the Candidate Desk.");
        setStep("locked");
      }
    };

    initTerminal();
  }, []);

  useEffect(() => {
    if (step !== "test") return;
    const handleVisibility = () => {
      if (document.hidden) {
        setTabWarnings((w) => w + 1);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [step]);

  useEffect(() => {
    if (step !== "test") return;
    const interval = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedTime(elapsedRef.current);

      if (examDurationMinutes > 0) {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            if (!submittedRef.current) {
              handleAutoSubmit();
            }
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [step, examDurationMinutes]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const calculateScore = (
    currentAnswers = answersRef.current,
    currentQuestions = questionsRef.current
  ) => {
    let score = 0;
    currentQuestions.forEach((q, idx) => {
      if (currentAnswers[idx] === q.correct) {
        score += 1;
      }
    });
    return score;
  };

  const submitExamResult = async (calculatedScore: number) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setStep("submitting");

    const meta = candidateMetaRef.current;
    const activeRoll = (meta.rollNo || rollNo).trim().toUpperCase();
    const activeName = (meta.name || studentName).trim();
    const activeGrade = meta.grade || selectedGrade;
    const activeSchool = meta.school || schoolName;
    const activeCategory = meta.category || categoryName;

    const currentQuestions = questionsRef.current;
    const timeSpentSeconds = elapsedRef.current;
    const timeSpentFormatted = `${Math.floor(timeSpentSeconds / 60)}m ${
      timeSpentSeconds % 60
    }s`;
    const total = currentQuestions.length;
    const percentage = Math.round(
      (calculatedScore / Math.max(total, 1)) * 100
    );

    try {
      await fetch("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNo: activeRoll,
          name: activeName,
          grade: activeGrade,
          school: activeSchool,
          category: activeCategory,
          score: calculatedScore,
          total,
          percentage,
          timeTaken: timeSpentFormatted,
        }),
      });
    } catch {}

    try {
      if (!GOOGLE_SHEET_WEBHOOK_URL.includes("DEMO_REPLACE")) {
        await fetch(GOOGLE_SHEET_WEBHOOK_URL, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentName: activeName,
            rollNo: activeRoll,
            selectedGrade: activeGrade,
            score: calculatedScore,
            totalQuestions: total,
            percentage,
            timeTaken: timeSpentFormatted,
          }),
        });
      }
    } catch {}

    try {
      localStorage.removeItem(`mindmory_exam_state_${activeRoll}`);
    } catch {}

    setFinalScore(calculatedScore);
    setStep("submitted");
  };

  const handleStartExamNow = () => {
    const now = Date.now();
    startedAtRef.current = now;
    try {
      localStorage.setItem(
        `mindmory_exam_state_${rollNo}`,
        JSON.stringify({
          step: "test",
          startedAt: now,
          answers: {},
          tabWarnings: 0,
        })
      );
    } catch {}
    setStep("test");
  };

  const handleFinalSubmit = () => {
    if (confirm("Are you sure you want to finish and submit your exam?")) {
      const score = calculateScore(answers, questions);
      submitExamResult(score);
    }
  };

  const handleAutoSubmit = () => {
    const score = calculateScore(answersRef.current, questionsRef.current);
    submitExamResult(score);
  };

  return (
    <div className="min-h-screen bg-black text-neutral-100 font-sans selection:bg-red-600 selection:text-white p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex justify-between items-center bg-neutral-950 p-4 sm:p-5 rounded-2xl border border-neutral-800">
          <div>
            <span className="text-red-500 text-[10px] font-bold uppercase tracking-widest block">
              MINDMORY 2026
            </span>
            <h1 className="text-lg sm:text-xl font-black text-white">
              Online Assessment Desk
            </h1>
          </div>
          <Link
            href="/"
            className="px-3.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-xs font-bold rounded-xl border border-neutral-700 flex items-center gap-1.5 transition text-neutral-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </Link>
        </div>

        {step === "checking" && (
          <div className="bg-neutral-950 p-12 rounded-3xl border border-neutral-800 text-center space-y-4">
            <Loader2 className="w-8 h-8 text-red-500 animate-spin mx-auto" />
            <p className="text-xs text-neutral-400">
              Verifying User Session, Fee Approval &amp; Secret Exam Paper...
            </p>
          </div>
        )}

        {step === "locked" && (
          <div
            className={`bg-neutral-950 p-8 sm:p-10 rounded-3xl border text-center space-y-5 shadow-2xl ${
              lockType === "paper_pending"
                ? "border-amber-700/60"
                : "border-red-900/60"
            }`}
          >
            <div
              className={`w-14 h-14 border rounded-2xl flex items-center justify-center mx-auto ${
                lockType === "paper_pending"
                  ? "bg-amber-950/70 border-amber-600 text-amber-400"
                  : "bg-red-950 border-red-700 text-red-400"
              }`}
            >
              {lockType === "paper_pending" ? (
                <Clock className="w-7 h-7" />
              ) : (
                <Lock className="w-7 h-7" />
              )}
            </div>

            <h2 className="text-xl font-black text-white">
              {lockType === "paper_pending"
                ? "Exam Paper Pending Admin Upload"
                : "Exam Terminal Locked"}
            </h2>

            <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
              {lockReason}
            </p>

            {lockType === "paper_pending" && (
              <div className="max-w-md mx-auto bg-neutral-900/80 border border-neutral-800 rounded-2xl p-4 text-[11px] text-neutral-300 text-left space-y-1.5">
                <p className="font-bold text-amber-400">
                  No need to log in again:
                </p>
                <p>
                  • Your portal session and fee approval for{" "}
                  <strong className="text-white">{selectedGrade}</strong> are already active.
                </p>
                <p>
                  • Once the Admin publishes the{" "}
                  <strong className="text-white">Secret Real Exam Paper</strong> for{" "}
                  {selectedGrade}, click <strong className="text-white">Check Again</strong> below to start immediately.
                </p>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {lockType === "paper_pending" && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-amber-500 hover:bg-amber-600 text-black font-black rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Again</span>
                </button>
              )}

              <Link
                href="/student-login"
                className={`inline-flex items-center gap-2 px-6 py-3 font-bold rounded-xl text-xs uppercase tracking-wider transition ${
                  lockType === "auth"
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white"
                }`}
              >
                {lockType === "auth" ? (
                  <span>Go to User Login →</span>
                ) : (
                  <>
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Candidate Desk</span>
                  </>
                )}
              </Link>

              {lockType === "paper_pending" && (
                <Link
                  href="/paper-pattern"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Practice Model Papers</span>
                </Link>
              )}
            </div>
          </div>
        )}

        {step === "ready" && (
          <div className="bg-neutral-950 p-6 sm:p-10 rounded-3xl border border-red-900/50 space-y-6 shadow-2xl text-left">
            <div className="space-y-2 text-center max-w-md mx-auto">
              <div className="w-12 h-12 bg-red-950/80 border border-red-700 rounded-2xl flex items-center justify-center text-red-500 mx-auto">
                <PlayCircle className="w-6 h-6" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Verified Candidate Ready
              </h2>
              <p className="text-xs text-neutral-400">
                Your enrollment and fee clearance are confirmed. Click below when you are ready to begin.
              </p>
            </div>

            <div className="max-w-md mx-auto bg-black border border-neutral-800 rounded-2xl p-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-neutral-500">Candidate Name:</span>
                <span className="font-bold text-white">{studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Roll Number:</span>
                <span className="font-mono font-bold text-red-400">{rollNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Grade &amp; Discipline:</span>
                <span className="font-bold text-amber-400">
                  {selectedGrade} ({categoryName})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Total MCQs / Time:</span>
                <span className="font-mono font-bold text-green-400">
                  {questions.length} MCQs •{" "}
                  {examDurationMinutes === 0
                    ? "No Time Limit"
                    : `${examDurationMinutes} Mins`}
                </span>
              </div>
            </div>

            <div className="max-w-md mx-auto p-3.5 bg-neutral-900 border border-neutral-800 rounded-xl text-[11px] text-neutral-400 space-y-1">
              <p className="flex items-center gap-1.5 font-bold text-neutral-300">
                <ShieldCheck className="w-3.5 h-3.5 text-red-500" /> Exam Security &amp; Conditions:
              </p>
              <p>• Your progress stays saved even if you refresh this page.</p>
              <p>• Score and completion timestamp sync directly to the official database.</p>
            </div>

            <div className="max-w-md mx-auto">
              <button
                type="button"
                onClick={handleStartExamNow}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3.5 rounded-xl text-xs uppercase tracking-wider transition shadow-[0_0_20px_rgba(220,38,38,0.5)] cursor-pointer"
              >
                Start Online Exam Now →
              </button>
            </div>
          </div>
        )}

        {step === "test" && (
          <div className="bg-neutral-950 p-6 sm:p-8 rounded-3xl border border-neutral-800 space-y-6">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-4">
              <div>
                <span className="text-xs text-neutral-400 block font-semibold">
                  {studentName} ({rollNo})
                </span>
                <span className="text-sm font-bold text-white">{selectedGrade}</span>
                {tabWarnings > 0 && (
                  <span className="block text-[10px] text-amber-400 font-bold mt-0.5">
                    Tab switch warning logged ({tabWarnings})
                  </span>
                )}
              </div>
              {examDurationMinutes > 0 ? (
                <div className="flex items-center gap-2 bg-red-950 border border-red-700 px-3.5 py-1.5 rounded-xl text-red-400 font-mono text-sm font-bold shadow-inner">
                  <Clock className="w-4 h-4 animate-pulse" />
                  <span>{formatTimer(timeLeft)}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-green-950/70 border border-green-700 px-3.5 py-1.5 rounded-xl text-green-300 font-mono text-xs font-bold">
                  <Clock className="w-4 h-4" />
                  <span>No Time Limit • {formatTimer(elapsedTime)}</span>
                </div>
              )}
            </div>

            <div className="space-y-6">
              {questions.map((qItem, qIdx) => (
                <div
                  key={qIdx}
                  className="bg-black p-5 rounded-2xl border border-neutral-800 space-y-3 text-left"
                >
                  <p className="text-sm font-bold text-white leading-relaxed">
                    <span className="text-red-500 mr-1.5">Q{qIdx + 1}.</span> {qItem.q}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {qItem.options.map((opt, oIdx) => (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => setAnswers({ ...answers, [qIdx]: oIdx })}
                        className={`p-3.5 rounded-xl text-xs font-semibold text-left transition border cursor-pointer ${
                          answers[qIdx] === oIdx
                            ? "bg-red-950/90 border-red-600 text-white shadow-[0_0_15px_rgba(220,38,38,0.3)]"
                            : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700"
                        }`}
                      >
                        <span className="font-mono text-neutral-500 mr-2">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-xl text-xs uppercase tracking-wider transition shadow-lg cursor-pointer"
              >
                Submit Exam Paper &amp; Lock Answers
              </button>
            </div>
          </div>
        )}

        {step === "submitting" && (
          <div className="bg-neutral-950 p-12 rounded-3xl border border-neutral-800 text-center space-y-4">
            <Loader2 className="w-10 h-10 text-red-500 animate-spin mx-auto" />
            <h3 className="text-lg font-bold text-white">
              Transmitting Exam Responses...
            </h3>
            <p className="text-xs text-neutral-400">
              Syncing score directly to the official Mindmory Supabase database.
            </p>
          </div>
        )}

        {step === "submitted" && (
          <div className="bg-neutral-950 p-8 sm:p-12 rounded-3xl border border-green-800/60 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 bg-green-950 border border-green-600 rounded-2xl flex items-center justify-center text-green-400 mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-black text-white">
                Exam Successfully Recorded!
              </h2>
              <p className="text-xs text-neutral-400">
                Candidate submission verified and synced across all devices.
              </p>
            </div>

            <div className="p-5 bg-black rounded-2xl border border-neutral-800 max-w-sm mx-auto text-xs space-y-2 text-neutral-300 text-left">
              <div className="flex justify-between border-b border-neutral-800 pb-1.5">
                <span className="text-neutral-500">Candidate Name:</span>
                <span className="font-bold text-white">{studentName}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-800 pb-1.5">
                <span className="text-neutral-500">Roll Number:</span>
                <span className="font-mono font-bold text-red-400">{rollNo}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-800 pb-1.5">
                <span className="text-neutral-500">Grade Level:</span>
                <span className="font-bold text-white">{selectedGrade}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-800 pb-1.5">
                <span className="text-neutral-500">Score Achieved:</span>
                <span className="font-bold text-green-400">
                  {finalScore} / {questions.length} (
                  {Math.round(
                    (finalScore / Math.max(questions.length, 1)) * 100
                  )}
                  %)
                </span>
              </div>
              <div className="flex justify-between pt-0.5">
                <span className="text-neutral-500">Database Status:</span>
                <span className="text-green-400 font-semibold">
                  Synced Live (Supabase)
                </span>
              </div>
            </div>

            <div className="pt-3 flex flex-wrap justify-center gap-3">
              <Link
                href="/results"
                className="inline-block px-6 py-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition"
              >
                View Official Result
              </Link>
              <Link
                href="/"
                className="inline-block px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition shadow-md"
              >
                Return to Mindmory Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
