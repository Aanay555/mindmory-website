"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Search,
  AlertCircle,
  Laptop,
  ShieldCheck,
  Lock,
  UserCheck,
  LogOut,
  FileText,
  UserPlus,
  Mail,
  KeyRound,
  Building2,
  Phone,
  User,
} from "lucide-react";

interface PortalUser {
  id: string;
  fullName: string;
  email: string;
  schoolName?: string;
  phone?: string;
}

export default function StudentLoginPage() {
  const router = useRouter();

  // USER AUTHENTICATION STATE
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<PortalUser | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [signupSchool, setSignupSchool] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  // CANDIDATE DESK STATE
  const [rollInput, setRollInput] = useState("");
  const [candidate, setCandidate] = useState<any>(null);
  const [searchingRoll, setSearchingRoll] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const roll = new URLSearchParams(window.location.search).get("roll");
    if (roll) setRollInput(roll);

    fetch("/api/auth", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {})
      .finally(() => setAuthChecking(false));
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const payload =
        authMode === "login"
          ? { action: "login", email: loginEmail, password: loginPassword }
          : {
              action: "signup",
              fullName: signupName,
              schoolName: signupSchool,
              phone: signupPhone,
              email: signupEmail,
              password: signupPassword,
            };

      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.user) {
        setAuthError(data.error || "Authentication failed. Please check your credentials.");
      } else {
        setUser(data.user);
      }
    } catch {
      setAuthError("Network error while authenticating. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {}
    setUser(null);
    setCandidate(null);
    setErrorMsg("");
  };

  const handleSearchRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setCandidate(null);

    const query = rollInput.trim().toUpperCase();
    if (!query) return;

    setSearchingRoll(true);
    try {
      let allStudents: any[] = [];

      // 1. Fetch live from Supabase database
      try {
        const res = await fetch("/api/admin/students", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const apiList = Array.isArray(data) ? data : data?.students;
          if (Array.isArray(apiList)) {
            allStudents = apiList.map((st: any) => ({
              ...st,
              rollNo: st.rollNo || st.roll_no,
              fatherName: st.fatherName || st.father_name || "",
              payment_status: st.payment_status || "Pending",
            }));
          }
        }
      } catch {}

      // 2. Merge localStorage fallback if present
      const s1 = localStorage.getItem("mindmory_students");
      if (s1) {
        try {
          const parsed = JSON.parse(s1);
          if (Array.isArray(parsed)) allStudents = [...allStudents, ...parsed];
        } catch {}
      }

      const s2 = localStorage.getItem("mindmory_registered_students");
      if (s2) {
        try {
          const custom = JSON.parse(s2);
          if (Array.isArray(custom)) allStudents = [...allStudents, ...custom];
        } catch {}
      }

      const found = allStudents.find(
        (st: any) =>
          st.rollNo?.toUpperCase() === query ||
          st.rollNo?.replace(/\D/g, "") === query.replace(/\D/g, "")
      );

      if (found) {
        setCandidate(found);
      } else {
        setErrorMsg(
          `Roll Number "${query}" not found in database. Please register first or verify your institutional slip.`
        );
      }
    } catch {
      setErrorMsg("Error accessing candidate registry.");
    } finally {
      setSearchingRoll(false);
    }
  };

  const isFeeApproved =
    (candidate?.payment_status || "").toLowerCase() === "approved";

  const handleLaunchExam = () => {
    if (!candidate) return;

    if (!isFeeApproved) {
      setErrorMsg(
        "Fee Verification Pending: Your school's deposit slip has not been approved by the MINDMORY Secretariat yet."
      );
      return;
    }

    const candidateSession = {
      rollNo: candidate.rollNo,
      name: candidate.name,
      fatherName: candidate.fatherName || "",
      grade: candidate.grade || "Grade 1",
      category: candidate.category || "General Knowledge",
      school: candidate.school || "Registered School",
      payment_status: candidate.payment_status || "Approved",
    };

    localStorage.setItem(
      "mindmory_current_student",
      JSON.stringify(candidateSession)
    );
    router.push("/exam-terminal");
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-black text-neutral-300 flex items-center justify-center text-xs font-mono">
        Verifying Portal Session...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-neutral-100 font-sans pt-10 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-8 text-left">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-red-500"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </Link>

        {!user ? (
          /* STEP 1: USER LOGIN / SIGNUP AUTHENTICATION */
          <div className="bg-neutral-950 border border-neutral-850 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
            <div>
              <span className="text-[10px] font-mono text-red-500 uppercase font-bold tracking-widest block">
                MINDMORY PORTAL AUTHENTICATION
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
                {authMode === "login" ? "User Login" : "Create Portal Account"}
              </h1>
              <p className="text-xs text-neutral-400 mt-1">
                Sign in first to register candidates, practice model papers, open the candidate desk, and attempt the approved online exam.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-black p-1.5 rounded-2xl border border-neutral-850">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                }}
                className={`py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  authMode === "login"
                    ? "bg-red-600 text-white shadow-md"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError("");
                }}
                className={`py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  authMode === "signup"
                    ? "bg-red-600 text-white shadow-md"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div className="bg-red-950/80 border border-red-800 text-red-300 p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {authMode === "login" ? (
              <form onSubmit={handleAuthSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-red-500" />
                    <span>Email Address</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="user@school.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-white focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Password</span>
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-white focus:outline-none focus:border-red-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer shadow-lg shadow-red-600/30"
                >
                  {authLoading ? "Signing In..." : "Sign In to Candidate Desk →"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-red-500" />
                      <span>Full Name</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ayesha Khan"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-green-500" />
                      <span>Phone / WhatsApp</span>
                    </label>
                    <input
                      type="tel"
                      placeholder="03001234567"
                      value={signupPhone}
                      onChange={(e) => setSignupPhone(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>School / Institution Name</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. The City School"
                    value={signupSchool}
                    onChange={(e) => setSignupSchool(e.target.value)}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-300 font-bold mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="user@school.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-300 font-bold mb-1.5">
                      Password (min 6 chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Create password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer shadow-lg shadow-red-600/30"
                >
                  {authLoading ? "Creating Account..." : "Create Account & Continue →"}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* STEP 2: LOGGED-IN USER JOURNEY + CANDIDATE DESK */
          <>
            <div className="bg-neutral-950 border border-neutral-850 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-950 border border-green-800 text-green-400 flex items-center justify-center">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono text-green-400 uppercase font-bold block">
                    AUTHENTICATED PORTAL USER
                  </span>
                  <span className="text-sm font-black text-white block">{user.fullName}</span>
                  <span className="text-[11px] text-neutral-400">
                    {user.schoolName ? `${user.schoolName} • ` : ""}
                    {user.email}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="self-start sm:self-auto px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-red-400" />
                <span>Logout</span>
              </button>
            </div>

            {/* GUIDED WORKFLOW STEPS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/register"
                className="bg-neutral-950 border border-neutral-850 hover:border-red-600 rounded-2xl p-4 flex items-center gap-3 transition"
              >
                <div className="w-9 h-9 rounded-xl bg-red-950 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono text-amber-400 uppercase font-bold block">
                    Step 1
                  </span>
                  <span className="text-xs font-black text-white block">
                    Register New Candidate
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    Get official Roll Number &amp; upload slip
                  </span>
                </div>
              </Link>

              <Link
                href="/paper-pattern"
                className="bg-neutral-950 border border-neutral-850 hover:border-amber-500 rounded-2xl p-4 flex items-center gap-3 transition"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-950 border border-amber-800 text-amber-400 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono text-amber-400 uppercase font-bold block">
                    Step 2
                  </span>
                  <span className="text-xs font-black text-white block">
                    Practice Model Papers
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    Prepare Grade 1 to 10 English MCQs
                  </span>
                </div>
              </Link>
            </div>

            <div>
              <span className="text-[10px] font-mono text-red-500 uppercase font-bold tracking-widest block">
                STEP 3 • OFFICIAL CANDIDATE DESK
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
                Verify Roll Number &amp; Exam Launch
              </h1>
              <p className="text-xs text-neutral-400 mt-1">
                Enter your allotted Roll Number to verify your institutional enrollment, check fee approval status, and begin the online assessment.
              </p>
            </div>

            {/* SEARCH FORM */}
            <form onSubmit={handleSearchRoll} className="space-y-3">
              <label className="block text-xs font-bold text-neutral-300">
                Candidate Roll Number (e.g. MM-2026-1101)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Enter Roll Number..."
                  value={rollInput}
                  onChange={(e) => setRollInput(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-xs text-white uppercase font-mono tracking-wider focus:outline-none focus:border-red-600"
                />
                <button
                  type="submit"
                  disabled={searchingRoll}
                  className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-lg shadow-red-600/30"
                >
                  <Search className="w-4 h-4" />
                  <span>{searchingRoll ? "Checking..." : "Verify"}</span>
                </button>
              </div>
            </form>

            {errorMsg && (
              <div className="bg-red-950/80 border border-red-800 text-red-300 p-4 rounded-2xl text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* CANDIDATE VERIFIED CARD */}
            {candidate && (
              <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 space-y-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-neutral-900 pb-4">
                  <div className="flex items-center gap-2 text-green-400 text-xs font-bold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verified Official Candidate Record</span>
                  </div>
                  <span className="font-mono text-xs font-black text-red-400 bg-red-950 border border-red-900 px-2.5 py-1 rounded-lg">
                    {candidate.rollNo}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-neutral-500 block text-[10px] uppercase font-mono">
                      Candidate &amp; Father Name
                    </span>
                    <span className="font-bold text-white text-sm">{candidate.name}</span>
                    <span className="text-neutral-400 block text-[11px]">
                      Father: {candidate.fatherName || "—"}
                    </span>
                  </div>

                  <div>
                    <span className="text-neutral-500 block text-[10px] uppercase font-mono">
                      Allocated Grade &amp; Subject
                    </span>
                    <span className="font-bold text-amber-400 text-sm">{candidate.grade}</span>
                    <span className="text-neutral-400 block text-[11px]">{candidate.category}</span>
                  </div>

                  <div>
                    <span className="text-neutral-500 block text-[10px] uppercase font-mono">
                      School / Institution
                    </span>
                    <span className="text-neutral-300 font-medium">{candidate.school}</span>
                  </div>

                  <div>
                    <span className="text-neutral-500 block text-[10px] uppercase font-mono">
                      Fee Clearance Status
                    </span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        isFeeApproved
                          ? "bg-green-950 text-green-400 border border-green-800"
                          : "bg-amber-950 text-amber-400 border border-amber-800"
                      }`}
                    >
                      {candidate.payment_status || "Pending"}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-900">
                  {isFeeApproved ? (
                    <button
                      type="button"
                      onClick={handleLaunchExam}
                      className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-2xl text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg shadow-red-600/40 cursor-pointer"
                    >
                      <Laptop className="w-4 h-4" />
                      <span>Launch {candidate.grade} Online Exam Terminal →</span>
                    </button>
                  ) : (
                    <div className="bg-amber-950/40 border border-amber-800/70 p-4 rounded-2xl text-xs text-amber-200 flex items-center gap-2.5">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        Exam access is locked until your school&apos;s bank deposit slip is verified and approved by Admin.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
