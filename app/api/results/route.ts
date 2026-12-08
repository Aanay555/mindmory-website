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

// 1. GET: Fetch all completed results ONLY from 'candidates'
export async function GET() {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from("candidates")
      .select("*")
      .order("id", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: error.message, results: [] },
        { status: 500, headers: noCacheHeaders }
      );
    }

    const resultsList = (data || [])
      .filter(
        (cand: any) =>
          cand.exam_status === "Completed" ||
          (cand.obtained_marks !== null && cand.obtained_marks !== undefined)
      )
      .map((cand: any) => {
        const total = Number(cand.total_marks) || 30;
        const obtained = Number(cand.obtained_marks) || 0;
        const pct =
          cand.percentage ?? Math.round((obtained / Math.max(total, 1)) * 100);
        return {
          rollNo: cand.roll_no,
          name: cand.full_name || cand.name || "Candidate",
          fatherName: cand.father_name || "",
          school: cand.school_name || cand.school || "Registered School",
          grade: cand.grade || "Grade 1",
          category: cand.category || "General Knowledge",
          score: obtained,
          total,
          scoreText: `${obtained}/${total}`,
          percentage: pct,
          timeTaken: cand.time_taken || null,
          awardTitle: cand.award_title || null,
          status: "Completed",
          submittedAt: cand.created_at || new Date().toISOString(),
        };
      });

    return NextResponse.json(
      { success: true, results: resultsList },
      { headers: noCacheHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load results", results: [] },
      { status: 500, headers: noCacheHeaders }
    );
  }
}

// 2. POST: Save Exam Score to 'candidates' OR Lookup single candidate
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { rollNo } = body;

    if (!rollNo || !String(rollNo).trim()) {
      return NextResponse.json({ error: "Roll Number is required." }, { status: 400 });
    }

    const cleanRoll = String(rollNo).trim().toUpperCase();
    const supabase = getSupabase();

    // CASE A: Save submitted exam score
    if (body.score !== undefined && body.total !== undefined) {
      const obtained = Number(body.score);
      const total = Number(body.total);
      const pct =
        body.percentage !== undefined
          ? Number(body.percentage)
          : Math.round((obtained / Math.max(total, 1)) * 100);
      const awardTitle =
        pct >= 90
          ? "National Gold Distinction Medalist"
          : pct >= 75
          ? "Silver Merit Distinction Certificate"
          : pct >= 50
          ? "Bronze Achiever Certificate"
          : "Official Certificate of Participation";

      const { data: updatedCand, error: updateErr } = await supabase
        .from("candidates")
        .update({
          exam_status: "Completed",
          obtained_marks: obtained,
          total_marks: total,
          percentage: pct,
          time_taken: body.timeTaken || null,
          award_title: awardTitle,
        })
        .eq("roll_no", cleanRoll)
        .select();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      if (!updatedCand || updatedCand.length === 0) {
        const cleanName = body.name || "Verified Candidate";
        const cleanSchool = body.school || "Registered School";
        await supabase.from("candidates").upsert(
          {
            roll_no: cleanRoll,
            full_name: cleanName,
            name: cleanName,
            grade: body.grade || "Grade 1",
            category: body.category || "General Knowledge",
            school_name: cleanSchool,
            school: cleanSchool,
            payment_status: "Approved",
            exam_status: "Completed",
            obtained_marks: obtained,
            total_marks: total,
            percentage: pct,
            time_taken: body.timeTaken || null,
            award_title: awardTitle,
          },
          { onConflict: "roll_no" }
        );
      }

      return NextResponse.json(
        {
          success: true,
          saved: true,
          rollNo: cleanRoll,
          obtained_marks: obtained,
          total_marks: total,
          percentage: pct,
          award_title: awardTitle,
        },
        { headers: noCacheHeaders }
      );
    }

    // CASE B: Lookup single candidate from 'candidates'
    const { data: cand, error } = await supabase
      .from("candidates")
      .select("*")
      .eq("roll_no", cleanRoll)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!cand) {
      return NextResponse.json(
        { error: "No registration found with this Roll Number. Please check and try again." },
        { status: 404, headers: noCacheHeaders }
      );
    }

    return NextResponse.json(
      {
        success: true,
        student: {
          roll_no: cand.roll_no,
          full_name: cand.full_name || cand.name || "Candidate",
          grade: cand.grade || "Grade 1",
          category: cand.category || "General Knowledge",
          school_name: cand.school_name || cand.school || "Registered School",
          payment_status: cand.payment_status || "Pending",
          exam_status: cand.exam_status || "Pending",
          total_marks: cand.total_marks ?? null,
          obtained_marks: cand.obtained_marks ?? null,
          percentage: cand.percentage ?? null,
          award_title: cand.award_title ?? null,
        },
      },
      { headers: noCacheHeaders }
    );
  } catch {
    return NextResponse.json({ error: "Server connection failed." }, { status: 500 });
  }
}
