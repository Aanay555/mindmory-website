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
  HelpCircle,
} from "lucide-react";

interface PortalUser {
  id: string;
  fullName: string;
  email: string;
  schoolName?: string;
  phone?: string;
  rollNo?: string;
}

export default function StudentLoginPage() {
  const router = useRouter();

  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<PortalUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [myCandidates, setMyCandidates] = useState<any[]>([]);
  const [rollInput, setRollInput] = useState("");
  const [candidate, setCandidate] = useState<any>(null);
  const [searchingRoll, setSearchingRoll] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const loadUserCandidates = async (currentUser: PortalUser) => {
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const apiList = Array.isArray(data) ? data : data?.students || [];

      const owned = apiList
        .map((st: any) => ({
          ...st,
          rollNo: st.rollNo || st.roll_no,
          fatherName: st.fatherName || st.father_name || "",
          payment_status: st.payment_status || "Pending",
        }))
        .filter((st: any) => {
          const emailMatch =
            currentUser.email &&
            st.email &&
            String(st.email).trim().toLowerCase() ===
              String(currentUser.email).trim().toLowerCase();
          const rollMatch =
            currentUser.rollNo &&
            st.rollNo &&
            String(st.rollNo).trim().toUpperCase() ===
              String(currentUser.rollNo).trim().toUpperCase();
          return Boolean(emailMatch || rollMatch);
        });

      setMyCandidates(owned);
      if (owned.length === 1) {
        setCandidate(owned[0]);
        setRollInput(owned[0].rollNo);
      }
    } catch {}
  };

  useEffect(() => {
    const roll = new URLSearchParams(window.location.search).get("roll");
    if (roll) setRollInput(roll);

    fetch("/api/auth", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          loadUserCandidates(data.user);
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecking(false));
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.user) {
        setAuthError(
          data.error || "Invalid Email / Roll Number or Password."
        );
      } else {
        setUser(data.user);
        await loadUserCandidates(data.user);
        window.dispatchEvent(new Event("mindmory-auth-change"));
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
    localStorage.removeItem("mindmory_current_student");
    setUser(null);
    setMyCandidates([]);
    setCandidate(null);
    setErrorMsg("");
    window.dispatchEvent(new Event("mindmory-auth-change"));
  };

  const handleSearchRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg("");
    setCandidate(null);

    const query = rollInput.trim().toUpperCase();
    if (!query) return;

    setSearchingRoll(true);
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      if (!res.ok) {
        setErrorMsg("Unable to connect to database. Please try again.");
        return;
      }

      const data = await res.json();
      const apiList = Array.isArray(data) ? data : data?.students || [];
      const allStudents = apiList.map((st: any) => ({
        ...st,
        rollNo: st.rollNo || st.roll_no,
        fatherName: st.fatherName || st.father_name || "",
        payment_status: st.payment_status || "Pending",
      }));

      const found = allStudents.find(
        (st: any) =>
          st.rollNo?.toUpperCase() === query ||
          st.rollNo?.replace(/\D/g, "") === query.replace(/\D/g, "")
      );

      if (!found) {
        setErrorMsg(
          `Roll Number "${query}" not found in database. Please register first.`
        );
        return;
      }

      const ownsByEmail =
        user.email &&
        found.email &&
        String(found.email).trim().toLowerCase() ===
          String(user.email).trim().toLowerCase();
      const ownsByRoll =
        user.rollNo &&
        found.rollNo &&
        String(found.rollNo).trim().toUpperCase() ===
          String(user.rollNo).trim().toUpperCase();

      if (!ownsByEmail && !ownsByRoll) {
        setErrorMsg(
          `Access Denied: Roll Number "${found.rollNo}" belongs to a different account. Please Logout and sign in with that candidate's Email/Roll Number and Password.`
        );
        return;
      }

      setCandidate(found);
    } catch {
      setErrorMsg("Error accessing candidate registry.");
    } finally {
      setSearchingRoll(false);
    }
  };

  const isFeeApproved =
    (candidate?.payment_status || "").toLowerCase() === "approved";

  const launchSpecificCandidate = (targetCand: any) => {
    if (!targetCand) return;
    const approved =
      (targetCand.payment_status || "").toLowerCase() === "approved";

    if (!approved) {
      setErrorMsg(
        "Fee Verification Pending: Your deposit slip has not been approved by Admin yet."
      );
      return;
    }

    const candidateSession = {
      rollNo: targetCand.rollNo,
      name: targetCand.name,
      fatherName: targetCand.fatherName || "",
      grade: targetCand.grade || "Grade 1",
      category: targetCand.category || "General Knowledge",
      school: targetCand.school || "Registered School",
      payment_status: targetCand.payment_status || "Approved",
    };

    sessionStorage.setItem(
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
          <div className="space-y-5">
            {/* CLEAR NEW USER CALLOUT */}
            <div className="bg-amber-950/30 border border-amber-700/60 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-amber-400 uppercase font-bold tracking-widest block">
                  NEW STUDENT / FIRST TIME HERE?
                </span>
                <p className="text-xs text-neutral-200 leading-relaxed">
                  First register to get your <strong className="text-white">Roll Number</strong> and create your <strong className="text-white">Email &amp; Password</strong>.
                </p>
              </div>
              <Link
                href="/register"
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shrink-0 transition shadow-lg shadow-red-600/30"
              >
                <UserPlus className="w-4 h-4" />
                <span>Register New Account →</span>
              </Link>
            </div>

            {/* SECURE PASSWORD LOGIN */}
            <div className="bg-neutral-950 border border-neutral-850 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
              <div>
                <span className="text-[10px] font-mono text-red-500 uppercase font-bold tracking-widest block">
                  ALREADY REGISTERED?
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
                  User Login
                </h1>
                <p className="text-xs text-neutral-400 mt-1">
                  Sign in with the Email (or Roll Number) and Password you created during registration.
                </p>
              </div>

              {authError && (
                <div className="bg-red-950/80 border border-red-800 text-red-300 p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-red-500" />
                    <span>Registered Email or Roll Number</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. student@gmail.com or MM-2026-1101"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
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
                  {authLoading ? "Verifying Credentials..." : "Sign In to Candidate Desk →"}
                </button>
              </form>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-neutral-900 text-xs">
                <button
                  type="button"
                  onClick={() => setShowForgotHelp((v) => !v)}
                  className="text-amber-400 hover:text-amber-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Forgot Password?</span>
                </button>

                <Link
                  href="/register"
                  className="text-neutral-300 hover:text-white font-bold inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5 text-red-500" />
                  <span>Not Registered? Register Now →</span>
                </Link>
              </div>

              {showForgotHelp && (
                <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 text-xs text-neutral-300 space-y-1.5">
                  <p className="font-bold text-amber-400">Password Reset Assistance</p>
                  <p className="leading-relaxed">
                    To reset a forgotten password, please contact the MINDMORY Secretariat via the{" "}
                    <Link href="/contact" className="text-red-400 underline font-semibold">
                      Contact Helpdesk
                    </Link>{" "}
                    or email with your Roll Number and School Name. The Admin can set a new password for your account immediately.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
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
                    {user.email || user.rollNo}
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

            {myCandidates.length > 0 && (
              <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-6 space-y-3">
                <span className="text-[10px] font-mono text-amber-400 uppercase font-bold tracking-widest block">
                  YOUR REGISTERED CANDIDATES ({myCandidates.length})
                </span>
                <div className="space-y-2.5">
                  {myCandidates.map((mc) => {
                    const approved =
                      (mc.payment_status || "").toLowerCase() === "approved";
                    return (
                      <div
                        key={mc.rollNo}
                        className="bg-black border border-neutral-850 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-red-400 mr-2">
                            {mc.rollNo}
                          </span>
                          <span className="font-bold text-white">{mc.name}</span>
                          <span className="text-neutral-400 block text-[11px] mt-0.5">
                            {mc.grade} • {mc.category} • Fee:{" "}
                            <strong
                              className={approved ? "text-green-400" : "text-amber-400"}
                            >
                              {mc.payment_status}
                            </strong>
                          </span>
                        </div>

                        {approved ? (
                          <button
                            type="button"
                            onClick={() => launchSpecificCandidate(mc)}
                            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <Laptop className="w-3.5 h-3.5" />
                            <span>Launch Exam →</span>
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 bg-amber-950/60 border border-amber-800 text-amber-300 rounded-xl text-[11px] font-bold shrink-0">
                            Pending Admin Fee Approval
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <span className="text-[10px] font-mono text-red-500 uppercase font-bold tracking-widest block">
                STEP 3 • VERIFY YOUR ROLL NUMBER
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
                Candidate Verification &amp; Exam Launch
              </h1>
              <p className="text-xs text-neutral-400 mt-1">
                Only Roll Numbers registered under your authenticated account can be launched here.
              </p>
            </div>

            <form onSubmit={handleSearchRoll} className="space-y-3">
              <label className="block text-xs font-bold text-neutral-300">
                Your Candidate Roll Number (e.g. MM-2026-1101)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Enter Your Roll Number..."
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
                      onClick={() => launchSpecificCandidate(candidate)}
                      className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-2xl text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg shadow-red-600/40 cursor-pointer"
                    >
                      <Laptop className="w-4 h-4" />
                      <span>Launch {candidate.grade} Online Exam Terminal →</span>
                    </button>
                  ) : (
                    <div className="bg-amber-950/40 border border-amber-800/70 p-4 rounded-2xl text-xs text-amber-200 flex items-center gap-2.5">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        Exam access is locked until your bank deposit slip is verified and approved by Admin.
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
