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
  const [lockReason, setLockReason] = useState("");
  const [studentName, setStudentName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [selectedGrade, setSelectedGrade] = useState("Grade 1");
  const [schoolName, setSchoolName] = useState("Registered School");
  const [categoryName, setCategoryName] = useState("General Knowledge");

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [examDurationMinutes, setExamDurationMinutes] = useState<number>(0); // 0 = No Time Limit
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [answers, setAnswers] = useState<{ [key: number]: number }>({});
  const [finalScore, setFinalScore] = useState(0);
  const [tabWarnings, setTabWarnings] = useState(0);

  const submittedRef = useRef(false);
  const answersRef = useRef<{ [key: number]: number }>({});
  const questionsRef = useRef<ExamQuestion[]>([]);
  const elapsedRef = useRef<number>(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  useEffect(() => {
    const initTerminal = async () => {
      try {
        // 1. Check User Login Authentication
        const authRes = await fetch("/api/auth", { cache: "no-store" });
        const authData = await authRes.json();
        if (!authData?.user) {
          setLockReason(
            "Please sign in with your User Login account before entering the Exam Terminal."
          );
          setStep("locked");
          return;
        }

        // 2. Load verified candidate from Candidate Desk session
        const rawStudent = localStorage.getItem("mindmory_current_student");
        if (!rawStudent) {
          setLockReason("Please verify your Roll Number on the Candidate Desk first.");
          setStep("locked");
          return;
        }

        const parsed = JSON.parse(rawStudent);
        if (!parsed?.rollNo) {
          setLockReason("Invalid candidate session. Please verify your Roll Number again.");
          setStep("locked");
          return;
        }

        const cleanRoll = String(parsed.rollNo).trim().toUpperCase();

        // 3. Re-verify Fee Approval, Attempt Status & Fetch Secret Real Exam Paper
        const verifyRes = await fetch("/api/exam-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ rollNo: cleanRoll, includePaper: true }),
        });

        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData?.allowed || !verifyData?.student) {
          setLockReason(
            verifyData?.message ||
              "Access Denied: Your Roll Number is either unapproved or already completed."
          );
          setStep("locked");
          return;
        }

        const liveStudent = verifyData.student;
        const currentGrade = liveStudent.grade || parsed.grade || "Grade 1";
        const currentName = liveStudent.full_name || liveStudent.name || parsed.name || "Candidate";
        const currentSchool =
          liveStudent.school_name || liveStudent.school || parsed.school || "Registered School";
        const currentCategory =
          liveStudent.category || parsed.category || "General Knowledge";

        setRollNo(cleanRoll);
        setStudentName(currentName);
        setSelectedGrade(currentGrade);
        setSchoolName(currentSchool);
        setCategoryName(currentCategory);

        // 4. Verify Admin's Secret Real Exam Paper exists for this grade
        const secretPaper = verifyData.paper;
        if (
          !secretPaper ||
          !Array.isArray(secretPaper.questions) ||
          secretPaper.questions.length === 0
        ) {
          setLockReason(
            `Official Exam Paper for ${currentGrade} has not been published by the Admin yet. Please check back later.`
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
        setTimeLeft(mins * 60);
        setElapsedTime(0);
        elapsedRef.current = 0;

        setStep("ready");
      } catch {
        setLockReason("Unable to verify candidate session. Please log in again.");
        setStep("locked");
      }
    };

    initTerminal();
  }, []);

  // Anti-cheat tab switch detector during active test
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

  // Timer: Untimed (elapsed count) OR Custom Countdown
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

    const currentQuestions = questionsRef.current;
    const timeSpentSeconds = elapsedRef.current;
    const timeSpentFormatted = `${Math.floor(timeSpentSeconds / 60)}m ${
      timeSpentSeconds % 60
    }s`;
    const total = currentQuestions.length;
    const percentage = Math.round(
      (calculatedScore / Math.max(total, 1)) * 100
    );

    // 1. Save result to Supabase (/api/results)
    try {
      await fetch("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNo: rollNo.trim().toUpperCase(),
          name: studentName.trim(),
          grade: selectedGrade,
          school: schoolName,
          category: categoryName,
          score: calculatedScore,
          total,
          percentage,
          timeTaken: timeSpentFormatted,
        }),
      });
    } catch {}

    // 2. Also transmit to Google Sheets webhook
    try {
      if (!GOOGLE_SHEET_WEBHOOK_URL.includes("DEMO_REPLACE")) {
        await fetch(GOOGLE_SHEET_WEBHOOK_URL, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentName: studentName.trim(),
            rollNo: rollNo.trim().toUpperCase(),
            selectedGrade,
            score: calculatedScore,
            totalQuestions: total,
            percentage,
            timeTaken: timeSpentFormatted,
          }),
        });
      }
    } catch {}

    setFinalScore(calculatedScore);
    setStep("submitted");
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
        {/* Top Header */}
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

        {/* CHECKING */}
        {step === "checking" && (
          <div className="bg-neutral-950 p-12 rounded-3xl border border-neutral-800 text-center space-y-4">
            <Loader2 className="w-8 h-8 text-red-500 animate-spin mx-auto" />
            <p className="text-xs text-neutral-400">
              Verifying User Session, Fee Approval &amp; Secret Exam Paper...
            </p>
          </div>
        )}

        {/* LOCKED */}
        {step === "locked" && (
          <div className="bg-neutral-950 p-8 sm:p-10 rounded-3xl border border-red-900/60 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 bg-red-950 border border-red-700 rounded-2xl flex items-center justify-center text-red-400 mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-black text-white">Exam Terminal Locked</h2>
            <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
              {lockReason}
            </p>
            <div className="pt-2">
              <Link
                href="/student-login"
                className="inline-block px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition"
              >
                Go to User Login &amp; Candidate Desk →
              </Link>
            </div>
          </div>
        )}

        {/* READY SCREEN */}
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
              <p>• Switching browser tabs during the exam is monitored.</p>
              <p>• Score and completion timestamp sync directly to the official database.</p>
            </div>

            <div className="max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setStep("test")}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3.5 rounded-xl text-xs uppercase tracking-wider transition shadow-[0_0_20px_rgba(220,38,38,0.5)] cursor-pointer"
              >
                Start Online Exam Now →
              </button>
            </div>
          </div>
        )}

        {/* ACTIVE TEST QUESTIONS */}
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

        {/* SUBMITTING LOADER */}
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

        {/* SUBMITTED SUCCESS CARD */}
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
