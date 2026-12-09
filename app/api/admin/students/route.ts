import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

function getAdminSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(supabaseUrl, serviceRoleKey);
}

const AUTH_SECRET =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "mindmory_portal_secret";

const noCacheHeaders = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = String(stored || "").split(":");
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signToken(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", AUTH_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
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

function normalizeCandidate(st: any) {
  return {
    id: st.id,
    rollNo: st.roll_no,
    roll_no: st.roll_no,
    name: st.full_name || st.name || "Candidate",
    full_name: st.full_name || st.name || "Candidate",
    fatherName: st.father_name || "",
    grade: st.grade || "Grade 1",
    category: st.category || "General Knowledge",
    school: st.school_name || st.school || "Registered School",
    school_name: st.school_name || st.school || "Registered School",
    phone: st.phone || "",
    email: st.email || "",
    city: st.city || "Karachi",
    depositSlipName: st.deposit_slip_name || "",
    depositSlipData: st.deposit_slip_data || null,
    payment_status: st.payment_status || "Pending",
    exam_status: st.exam_status || "Pending",
    obtained_marks: st.obtained_marks ?? null,
    total_marks: st.total_marks ?? null,
    percentage: st.percentage ?? null,
    time_taken: st.time_taken || null,
    award_title: st.award_title || null,
    testScore:
      st.obtained_marks !== null && st.obtained_marks !== undefined
        ? `${st.obtained_marks}/${st.total_marks || 30}`
        : null,
    testPercentage:
      st.percentage ??
      (st.obtained_marks !== null && st.obtained_marks !== undefined && Number(st.total_marks) > 0
        ? Math.round((Number(st.obtained_marks) / Number(st.total_marks)) * 100)
        : undefined),
    testStatus:
      st.exam_status === "Completed" ||
      (st.obtained_marks !== null && st.obtained_marks !== undefined)
        ? "Completed"
        : "Pending",
    registrationDate: st.created_at
      ? new Date(st.created_at).toLocaleDateString()
      : "Synced",
  };
}

// 1. GET: Fetch ONLY from 'candidates' table (password_hash is never returned)
export async function GET() {
  try {
    const supabase = getAdminSupabase();
    const { data, error } = await supabase
      .from("candidates")
      .select("*")
      .order("id", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: error.message, students: [] },
        { status: 500, headers: noCacheHeaders }
      );
    }

    return NextResponse.json(
      { students: (data || []).map(normalizeCandidate) },
      { headers: noCacheHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Server Error", students: [] },
      { status: 500, headers: noCacheHeaders }
    );
  }
}

// 2. POST: Save new candidate + password into 'candidates' and sync 'portal_users'
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supabase = getAdminSupabase();

    const rollNo = String(body.roll_no || body.rollNo || "").trim().toUpperCase();
    const fullName = String(body.full_name || body.name || "").trim();
    const schoolName = String(body.school_name || body.school || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");

    if (!rollNo || !fullName || !schoolName) {
      return NextResponse.json(
        { error: "Roll Number, Candidate Name, and School are required." },
        { status: 400 }
      );
    }

    if (body.requirePassword && password.length < 6) {
      return NextResponse.json(
        { error: "Please create a password (minimum 6 characters)." },
        { status: 400 }
      );
    }

    let passwordHash: string | null = null;
    let portalUserId: any = null;

    if (password.length >= 6) {
      passwordHash = hashPassword(password);

      if (email) {
        const { data: existingUser } = await supabase
          .from("portal_users")
          .select("id, full_name, email, school_name, phone, password_hash")
          .eq("email", email)
          .maybeSingle();

        if (existingUser) {
          if (!verifyPassword(password, existingUser.password_hash)) {
            return NextResponse.json(
              {
                error:
                  "This email already has an account with a different password. Please enter your existing account password or Sign In first.",
              },
              { status: 409 }
            );
          }
          portalUserId = existingUser.id;
        } else {
          const { data: createdUser } = await supabase
            .from("portal_users")
            .insert({
              full_name: fullName,
              email,
              password_hash: passwordHash,
              school_name: schoolName,
              phone,
            })
            .select("id")
            .maybeSingle();

          if (createdUser) portalUserId = createdUser.id;
        }
      }
    }

    const payload: Record<string, any> = {
      roll_no: rollNo,
      full_name: fullName,
      name: fullName,
      father_name: String(body.father_name || body.fatherName || "").trim(),
      grade: body.grade || "Grade 1",
      category: body.category || "General Knowledge",
      school_name: schoolName,
      school: schoolName,
      phone,
      email,
      city: String(body.city || "Karachi").trim(),
      deposit_slip_name: body.deposit_slip_name || null,
      deposit_slip_data: body.deposit_slip_data || null,
      payment_status: body.payment_status || "Pending",
      exam_status: "Pending",
    };

    if (passwordHash) {
      payload.password_hash = passwordHash;
    }

    const { data, error } = await supabase
      .from("candidates")
      .insert([payload])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const res = NextResponse.json({ success: true, student: normalizeCandidate(data) });

    // Auto-login user after registration and clear any Admin session (mutual exclusion)
    if (body.autoLogin && email && passwordHash) {
      const userPayload = {
        id: portalUserId || data.id,
        fullName,
        email,
        schoolName,
        phone,
        rollNo,
      };
      res.cookies.set("mindmory_user_session", signToken(userPayload), {
        httpOnly: true,
        path: "/",
        maxAge: 86400 * 7,
        sameSite: "lax",
      });
      res.cookies.set("mindmory_admin_session", "", { path: "/", maxAge: 0 });
      res.cookies.set("admin_session", "", { path: "/", maxAge: 0 });
    }

    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}

// 3. PATCH: Update Candidate (and optionally reset password) - Admin Protected
export async function PATCH(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json(
        { error: "Unauthorized. Please unlock Admin with PIN." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { rollNo, newPassword, ...rawUpdates } = body;

    if (!rollNo) {
      return NextResponse.json({ error: "Roll No is required" }, { status: 400 });
    }

    const cleanRoll = String(rollNo).trim().toUpperCase();
    const supabase = getAdminSupabase();

    const updatePayload: Record<string, any> = {};
    if (rawUpdates.name !== undefined || rawUpdates.full_name !== undefined) {
      const val = rawUpdates.name ?? rawUpdates.full_name;
      updatePayload.name = val;
      updatePayload.full_name = val;
    }
    if (rawUpdates.fatherName !== undefined || rawUpdates.father_name !== undefined) {
      updatePayload.father_name = rawUpdates.fatherName ?? rawUpdates.father_name;
    }
    if (rawUpdates.school !== undefined || rawUpdates.school_name !== undefined) {
      const val = rawUpdates.school ?? rawUpdates.school_name;
      updatePayload.school = val;
      updatePayload.school_name = val;
    }
    if (rawUpdates.grade !== undefined) updatePayload.grade = rawUpdates.grade;
    if (rawUpdates.category !== undefined) updatePayload.category = rawUpdates.category;
    if (rawUpdates.phone !== undefined) updatePayload.phone = rawUpdates.phone;
    if (rawUpdates.city !== undefined) updatePayload.city = rawUpdates.city;
    if (rawUpdates.payment_status !== undefined) {
      updatePayload.payment_status = rawUpdates.payment_status;
    }

    if (newPassword && String(newPassword).trim().length >= 6) {
      const newHash = hashPassword(String(newPassword).trim());
      updatePayload.password_hash = newHash;

      const { data: candRow } = await supabase
        .from("candidates")
        .select("email")
        .eq("roll_no", cleanRoll)
        .maybeSingle();

      if (candRow?.email) {
        await supabase
          .from("portal_users")
          .update({ password_hash: newHash })
          .eq("email", String(candRow.email).trim().toLowerCase());
      }
    }

    const { data, error } = await supabase
      .from("candidates")
      .update(updatePayload)
      .eq("roll_no", cleanRoll)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, updated: normalizeCandidate(data) });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}

// 4. DELETE: Remove Candidate from 'candidates' table - Admin Protected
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

    const { error } = await supabase.from("candidates").delete().eq("roll_no", cleanRoll);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, deleted: cleanRoll });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Server Error" }, { status: 500 });
  }
}
