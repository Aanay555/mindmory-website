import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";

function getAdminSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "placeholder-key";

  return createClient(supabaseUrl, serviceRoleKey);
}

async function isAdminAuthorized() {
  const cookieStore = await cookies();
  const newSession = cookieStore.get("mindmory_admin_session")?.value;
  const legacySession = cookieStore.get("admin_session")?.value;
  return (
    newSession === "authenticated_super_admin" ||
    legacySession === "authenticated"
  );
}

// 1. GET: Students list from Supabase (Cross-device sync)
export async function GET() {
  try {
    const supabase = getAdminSupabase();
    const { data: candidates, error } = await supabase
      .from("candidates")
      .select("*")
      .order("id", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { students: candidates || [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}

// 2. POST: Add new student to Supabase
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supabase = getAdminSupabase();

    const { data, error } = await supabase
      .from("candidates")
      .insert([body])
      .select();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, student: data?.[0] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}

// 3. PATCH: Update Student (Fee Status, Candidate Details) - Admin Protected
export async function PATCH(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await req.json();
    const { rollNo, ...rawUpdates } = body;

    if (!rollNo) {
      return NextResponse.json({ error: "Roll No is required" }, { status: 400 });
    }

    const cleanRoll = String(rollNo).trim().toUpperCase();
    const supabase = getAdminSupabase();

    // Check existing row in 'candidates' so we only update valid columns
    const { data: existingCand } = await supabase
      .from("candidates")
      .select("*")
      .eq("roll_no", cleanRoll)
      .maybeSingle();

    let updatedRow = null;

    if (existingCand) {
      const existingKeys = new Set(Object.keys(existingCand));
      const candidatePayload: Record<string, any> = {};

      const tryAssign = (possibleCols: string[], val: any) => {
        if (val === undefined) return;
        for (const col of possibleCols) {
          if (existingKeys.has(col)) {
            candidatePayload[col] = val;
            break;
          }
        }
      };

      tryAssign(["full_name", "name"], rawUpdates.name ?? rawUpdates.full_name);
      tryAssign(["father_name", "fatherName"], rawUpdates.fatherName ?? rawUpdates.father_name);
      tryAssign(["school_name", "school"], rawUpdates.school ?? rawUpdates.school_name);
      tryAssign(["grade"], rawUpdates.grade);
      tryAssign(["category"], rawUpdates.category);
      tryAssign(["phone"], rawUpdates.phone);
      tryAssign(["city"], rawUpdates.city);
      tryAssign(["payment_status"], rawUpdates.payment_status);

      if (Object.keys(candidatePayload).length > 0) {
        const { data, error } = await supabase
          .from("candidates")
          .update(candidatePayload)
          .eq("roll_no", cleanRoll)
          .select();

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
        updatedRow = data?.[0] || null;
      }
    } else if (rawUpdates.name || rawUpdates.payment_status) {
      // If base/local record wasn't in Supabase yet, create it so status syncs across devices
      const insertPayload: Record<string, any> = {
        roll_no: cleanRoll,
        full_name: rawUpdates.name || "Candidate",
        father_name: rawUpdates.fatherName || "",
        school_name: rawUpdates.school || "Registered School",
        grade: rawUpdates.grade || "Grade 1",
        category: rawUpdates.category || "General Knowledge",
        phone: rawUpdates.phone || "",
        city: rawUpdates.city || "Karachi",
        payment_status: rawUpdates.payment_status || "Pending",
      };
      const { data } = await supabase.from("candidates").insert([insertPayload]).select();
      updatedRow = data?.[0] || null;
    }

    // Keep 'students' table synced as well if a matching record exists
    if (rawUpdates.payment_status) {
      await supabase
        .from("students")
        .update({ payment_status: rawUpdates.payment_status })
        .eq("roll_no", cleanRoll);
    }

    return NextResponse.json({ success: true, updated: updatedRow });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}

// 4. DELETE: Remove Candidate from Supabase - Admin Protected
export async function DELETE(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    let rollNo = searchParams.get("rollNo");
    if (!rollNo) {
      try {
        const body = await req.json();
        rollNo = body.rollNo;
      } catch {}
    }

    if (!rollNo) {
      return NextResponse.json({ error: "Roll No is required" }, { status: 400 });
    }

    const cleanRoll = String(rollNo).trim().toUpperCase();
    const supabase = getAdminSupabase();

    const { error } = await supabase
      .from("candidates")
      .delete()
      .eq("roll_no", cleanRoll);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await supabase.from("students").delete().eq("roll_no", cleanRoll);

    return NextResponse.json({ success: true, deleted: cleanRoll });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}
