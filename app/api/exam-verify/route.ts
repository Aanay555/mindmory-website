import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

const noCacheHeaders = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function mapGradeToId(gradeLabel: string): string {
  const numMatch = String(gradeLabel || "").match(/\d+/);
  if (numMatch) {
    const num = Math.min(Math.max(parseInt(numMatch[0], 10), 1), 10);
    return `grade-${num}`;
  }
  if (String(gradeLabel || "").toLowerCase().includes("o level")) return "grade-10";
  return "grade-1";
}

export async function POST(req: Request) {
  try {
    const { rollNo, includePaper } = await req.json();

    if (!rollNo || !String(rollNo).trim()) {
      return NextResponse.json({ error: "Roll number is required" }, { status: 400 });
    }

    const cleanRoll = String(rollNo).trim().toUpperCase();
    const supabase = getSupabase();

    const { data: student, error } = await supabase
      .from("candidates")
      .select("*")
      .eq("roll_no", cleanRoll)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ allowed: false, message: error.message }, { status: 500 });
    }

    if (!student) {
      return NextResponse.json(
        { allowed: false, message: "Invalid Roll Number. No candidate found with this ID." },
        { status: 404, headers: noCacheHeaders }
      );
    }

    const payStatus = String(student.payment_status || "Pending").trim().toLowerCase();
    const examStatus = String(student.exam_status || "Pending").trim().toLowerCase();

    if (payStatus === "rejected") {
      return NextResponse.json(
        {
          allowed: false,
          message:
            "Payment Rejected: Your fee slip could not be verified. Please contact Secretariat support.",
        },
        { status: 403, headers: noCacheHeaders }
      );
    }

    if (payStatus !== "approved") {
      return NextResponse.json(
        {
          allowed: false,
          message:
            "Payment Pending: Your fee verification is under review by admin. Exam desk will unlock once approved.",
        },
        { status: 403, headers: noCacheHeaders }
      );
    }

    if (examStatus === "completed") {
      return NextResponse.json(
        {
          allowed: false,
          message: "Exam already submitted. Multiple attempts are not permitted.",
        },
        { status: 403, headers: noCacheHeaders }
      );
    }

    let secretGradePaper = null;
    if (includePaper === true) {
      const gradeId = mapGradeToId(student.grade || "Grade 1");
      const { data: paperRow } = await supabase
        .from("site_settings")
        .select("value")
        .eq("key", "real_exam_papers")
        .maybeSingle();

      if (paperRow?.value && typeof paperRow.value === "object") {
        secretGradePaper = (paperRow.value as Record<string, any>)[gradeId] || null;
      }
    }

    return NextResponse.json(
      { allowed: true, student, paper: secretGradePaper },
      { headers: noCacheHeaders }
    );
  } catch {
    return NextResponse.json({ error: "Failed to verify access" }, { status: 500 });
  }
}
