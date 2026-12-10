"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  UserCheck,
  ShieldAlert,
  CheckCircle2,
  Building2,
  Phone,
  Mail,
  User,
  PlusCircle,
  MessageCircle,
  Upload,
  FileCheck2,
  Laptop,
  Download,
  FileText,
  AlertCircle,
  KeyRound,
} from "lucide-react";

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        const maxWidth = 1000;
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(typeof reader.result === "string" ? reader.result : "");
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      if (typeof reader.result === "string") {
        img.src = reader.result;
      } else {
        reject(new Error("Unreadable file"));
      }
    };
    reader.readAsDataURL(file);
  });
}

export default function RegisterPage() {
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [issuedRollNo, setIssuedRollNo] = useState("");
  const [whatsappHelpline, setWhatsappHelpline] = useState("923333400000");
  const [feeAmount, setFeeAmount] = useState(1100);

  const [formData, setFormData] = useState({
    candidateName: "",
    fatherName: "",
    schoolName: "",
    grade: "Grade 1",
    discipline: "General Knowledge",
    countryCode: "+92",
    schoolPhone: "",
    schoolEmail: "",
    password: "",
    city: "Karachi",
  });

  const [depositSlipName, setDepositSlipName] = useState<string>("");
  const [depositSlipData, setDepositSlipData] = useState<string>("");

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((res) => res.json())
      .then((parsed) => {
        if (!parsed) return;
        if (parsed.whatsapp) setWhatsappHelpline(String(parsed.whatsapp).replace(/[^0-9]/g, ""));
        if (parsed.fee) {
          const parsedFee = Number(parsed.fee);
          setFeeAmount(parsedFee === 1500 ? 1100 : parsedFee);
        }
      })
      .catch(() => {});
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSlipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setDepositSlipName("");
      setDepositSlipData("");
      return;
    }

    if (file.type.startsWith("image/")) {
      if (file.size > 8 * 1024 * 1024) {
        alert("Please select an image smaller than 8MB.");
        e.target.value = "";
        return;
      }
      setDepositSlipName(file.name);
      try {
        const compressed = await compressImageToDataUrl(file);
        setDepositSlipData(compressed);
      } catch {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") setDepositSlipData(reader.result);
        };
        reader.readAsDataURL(file);
      }
      return;
    }

    if (file.size > 1.5 * 1024 * 1024) {
      alert("Please upload a PDF smaller than 1.5MB (or upload a photo/screenshot of the slip).");
      e.target.value = "";
      return;
    }

    setDepositSlipName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDepositSlipData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetFormForNext = () => {
    setFormData((prev) => ({
      ...prev,
      candidateName: "",
      fatherName: "",
      grade: "Grade 1",
      discipline: "General Knowledge",
    }));
    setDepositSlipName("");
    setDepositSlipData("");
    setSubmitted(false);
    setSubmitError("");
    setIssuedRollNo("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (formData.password.length < 6) {
      setSubmitError("Please create a login password of at least 6 characters.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const listRes = await fetch("/api/admin/students", { cache: "no-store" });
      if (!listRes.ok) {
        const errData = await listRes.json().catch(() => ({}));
        throw new Error(errData.error || "Unable to connect to database.");
      }

      const listData = await listRes.json();
      const allStudents = Array.isArray(listData?.students) ? listData.students : [];

      let maxNum = 1100;
      allStudents.forEach((st: any) => {
        const rNo = st.rollNo || st.roll_no || "";
        const m = rNo.match(/MM-2026-(\d+)/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      });

      const nextRollNumber = `MM-2026-${maxNum + 1}`;
      const fullSchoolWhatsApp = `${formData.countryCode} ${formData.schoolPhone.trim()}`;

      const dbPayload = {
        roll_no: nextRollNumber,
        name: formData.candidateName.trim(),
        father_name: formData.fatherName.trim(),
        grade: formData.grade,
        category: formData.discipline,
        school: formData.schoolName.trim(),
        phone: fullSchoolWhatsApp,
        email: formData.schoolEmail.trim().toLowerCase(),
        password: formData.password,
        requirePassword: true,
        autoLogin: true,
        city: formData.city.trim(),
        deposit_slip_name: depositSlipName || null,
        deposit_slip_data: depositSlipData || null,
        payment_status: "Pending",
      };

      const saveRes = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dbPayload),
      });

      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) {
        throw new Error(saveData.error || "Failed to save candidate into database.");
      }

      setIssuedRollNo(nextRollNumber);
      setSubmitted(true);
      window.dispatchEvent(new Event("mindmory-auth-change"));
    } catch (err: any) {
      setSubmitError(err.message || "Database error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const waMessage = `Hello MINDMORY Secretariat, our institution has registered a candidate:
Candidate Name: ${formData.candidateName}
Father Name: ${formData.fatherName}
Roll Number: ${issuedRollNo}
Discipline: ${formData.discipline} (${formData.grade})
School: ${formData.schoolName}
School WhatsApp: ${formData.countryCode}${formData.schoolPhone}
Fee Amount: PKR ${feeAmount}
Bank Deposit Slip: ${depositSlipName ? `Attached (${depositSlipName})` : "Attaching via WhatsApp"}`;

  return (
    <div className="min-h-screen bg-black text-neutral-100 font-sans selection:bg-red-600 selection:text-white pb-20">
      <section className="relative overflow-hidden border-b border-neutral-800">
        <img
          src="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1600&q=95"
          alt="MINDMORY School Registration"
          className="w-full h-56 sm:h-64 object-cover object-center brightness-95 contrast-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30 flex items-center">
          <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 space-y-2 text-left">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-bold text-neutral-300 hover:text-red-400 transition mb-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </Link>
            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight drop-shadow">
              New Student Registration &amp; Account Setup
            </h1>
            <p className="text-xs text-neutral-200 leading-relaxed max-w-2xl drop-shadow">
              No prior sign-up needed — submitting this form creates your Roll Number, Login Email, and Password automatically.
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        <div className="bg-gradient-to-r from-neutral-950 via-neutral-950 to-red-950/30 border border-neutral-800 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-left shadow-xl">
          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>OFFLINE / BULK SCHOOL FORM</span>
            </span>
            <h2 className="text-sm sm:text-base font-black text-white">
              Download Registration Form (PDF)
            </h2>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Schools registering multiple students can download the offline form and send it via WhatsApp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/downloads"
              className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-lg shadow-red-600/30"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Form (PDF)</span>
            </Link>
          </div>
        </div>

        <div className="bg-neutral-950 border border-neutral-850 rounded-3xl p-6 sm:p-8 shadow-2xl">
          {submitted ? (
            <div className="space-y-6 text-left">
              <div className="bg-green-950/40 border border-green-800 p-5 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-green-950 border border-green-700 text-green-400 rounded-xl flex items-center justify-center font-bold">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest font-bold block">
                      ACCOUNT CREATED &amp; LOGGED IN • FEE PENDING APPROVAL
                    </span>
                    <h3 className="text-base font-black text-white">
                      Registration Slip Issued
                    </h3>
                  </div>
                </div>
              </div>

              <div className="bg-black border border-neutral-800 p-6 rounded-2xl space-y-4">
                <div className="flex justify-between items-start border-b border-neutral-900 pb-3">
                  <div>
                    <span className="text-[10px] text-neutral-500 uppercase tracking-widest block font-mono">
                      OFFICIAL ROLL NUMBER
                    </span>
                    <span className="text-2xl sm:text-3xl font-black font-mono text-red-500 tracking-wider">
                      {issuedRollNo}
                    </span>
                  </div>
                  <span className="px-3 py-1 bg-amber-950/80 border border-amber-800 text-amber-400 text-[10px] font-bold uppercase rounded-full">
                    Awaiting Fee Approval
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-neutral-500 block">Student Name:</span>
                    <span className="font-bold text-white text-sm">{formData.candidateName}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Login Email (User ID):</span>
                    <span className="font-bold text-green-400">{formData.schoolEmail}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">School:</span>
                    <span className="font-bold text-neutral-200">{formData.schoolName}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Grade &amp; Subject:</span>
                    <span className="font-bold text-amber-400">
                      {formData.grade} — {formData.discipline}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">WhatsApp:</span>
                    <span className="font-bold text-neutral-200">
                      {formData.countryCode} {formData.schoolPhone}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Bank Slip:</span>
                    <span className="font-bold text-green-400">
                      {depositSlipName || "Pending WhatsApp"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-neutral-900/70 border border-neutral-800 p-5 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-white font-bold text-xs">
                  <FileCheck2 className="w-4 h-4 text-red-500" />
                  <span>Next Step: Fee Verification</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Save your Roll Number (<strong className="text-white">{issuedRollNo}</strong>), Email, and Password for future logins. Entry fee is <strong className="text-white">PKR {feeAmount}</strong>.
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <a
                    href={`https://wa.me/${whatsappHelpline}?text=${encodeURIComponent(waMessage)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-green-600/30"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send Slip on WhatsApp →</span>
                  </a>

                  <Link
                    href="/student-login"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-900 hover:bg-neutral-850 border border-neutral-700 text-neutral-200 rounded-xl text-xs font-bold transition"
                  >
                    <Laptop className="w-4 h-4 text-red-500" />
                    <span>Go to Candidate Desk</span>
                  </Link>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={resetFormForNext}
                  className="px-5 py-3 bg-neutral-900 hover:bg-neutral-850 border border-neutral-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 text-green-400" />
                  <span>Register Another Student</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5 text-xs text-left">
              {submitError && (
                <div className="bg-red-950/80 border border-red-700 text-red-200 p-4 rounded-2xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-red-500" />
                    <span>Student Full Name</span>
                  </label>
                  <input
                    type="text"
                    name="candidateName"
                    required
                    placeholder="e.g. Muhammad Rayyan"
                    value={formData.candidateName}
                    onChange={handleChange}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5">Father Name</label>
                  <input
                    type="text"
                    name="fatherName"
                    required
                    placeholder="e.g. Tariq Mehmood"
                    value={formData.fatherName}
                    onChange={handleChange}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-amber-500" />
                  <span>School / Institution Name</span>
                </label>
                <input
                  type="text"
                  name="schoolName"
                  required
                  placeholder="e.g. Beaconhouse / The City School / Army Public School"
                  value={formData.schoolName}
                  onChange={handleChange}
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5">Class / Grade</label>
                  <select
                    name="grade"
                    value={formData.grade}
                    onChange={handleChange}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-red-600"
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
                  <label className="block text-neutral-300 font-bold mb-1.5">Subject</label>
                  <select
                    name="discipline"
                    value={formData.discipline}
                    onChange={handleChange}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-red-600"
                  >
                    <option value="General Knowledge">General Knowledge</option>
                    <option value="Art & Creative Expression">Art &amp; Creative Expression</option>
                    <option value="Science & Discovery">Science &amp; Discovery</option>
                    <option value="Mathematics Olympiad">Mathematics Olympiad</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5">City</label>
                  <input
                    type="text"
                    name="city"
                    required
                    placeholder="e.g. Karachi / Lahore"
                    value={formData.city}
                    onChange={handleChange}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-green-500" />
                    <span>WhatsApp Number</span>
                  </label>
                  <div className="flex items-center">
                    <select
                      name="countryCode"
                      aria-label="Country Code"
                      value={formData.countryCode}
                      onChange={handleChange}
                      className="bg-neutral-900 border border-neutral-800 border-r-0 rounded-l-xl px-2.5 py-2.5 text-white font-mono focus:outline-none focus:border-red-600"
                    >
                      <option value="+92">+92 (PK)</option>
                      <option value="+971">+971 (UAE)</option>
                      <option value="+966">+966 (KSA)</option>
                      <option value="+44">+44 (UK)</option>
                      <option value="+1">+1 (US)</option>
                    </select>
                    <input
                      type="tel"
                      name="schoolPhone"
                      required
                      placeholder="3001234567"
                      value={formData.schoolPhone}
                      onChange={handleChange}
                      className="w-full bg-black border border-neutral-800 rounded-r-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-amber-400" />
                    <span>Your Email Address (Creates Login ID)</span>
                  </label>
                  <input
                    type="email"
                    name="schoolEmail"
                    required
                    placeholder="e.g. student@gmail.com"
                    value={formData.schoolEmail}
                    onChange={handleChange}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                  />
                  <p className="text-[10px] text-neutral-500 mt-1">
                    Enter any active email — this automatically becomes your Login User ID.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Create a New Password (For Future Logins)</span>
                </label>
                <input
                  type="password"
                  name="password"
                  required
                  minLength={6}
                  placeholder="Choose a password (minimum 6 characters)"
                  value={formData.password}
                  onChange={handleChange}
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label className="block text-neutral-300 font-bold mb-1.5 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-amber-500" />
                  <span>Bank Deposit Slip (JPG, PNG, or PDF)</span>
                </label>
                <div className="bg-black border border-dashed border-neutral-700 hover:border-red-600 rounded-xl p-4 transition">
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleSlipUpload}
                    className="w-full text-xs text-neutral-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-red-600 file:text-white hover:file:bg-red-700 file:cursor-pointer cursor-pointer"
                  />
                  {depositSlipName && (
                    <p className="mt-2 text-[11px] text-green-400 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Selected: {depositSlipName}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-neutral-900/60 border border-neutral-850 p-4 rounded-2xl flex items-start gap-3">
                <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Entry fee is <span className="text-white font-bold">PKR {feeAmount}</span>. Once Admin approves your fee slip, you can launch the online exam.
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer shadow-lg shadow-red-600/30 flex items-center justify-center gap-2"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? "Creating Account & Saving..."
                    : "Confirm Registration & Create Account"}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
