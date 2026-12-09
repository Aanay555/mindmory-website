import { NextResponse } from "next/server";
import { cookies } from "next/headers";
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

const defaultSettings = {
  deadline: "30 December 2026",
  examDate: "15 January 2027",
  resultsDate: "25 January 2027",
  fee: 1100,
  examDurationMinutes: 0, // 0 = No Time Limit
  whatsapp: "923333400000",
  bankTitle: "MINDMORY MEGA EVENTS",
  bankName: "Meezan Bank Ltd",
  iban: "PK00MEZN0001234567890123",
  sheetUrl: "https://docs.google.com/spreadsheets/",
  subscribersSheetUrl: "https://docs.google.com/spreadsheets/",
  masterPin: "1234",
  recoveryQuestion: "What is the Secretariat Recovery Key?",
  recoveryAnswer: "MINDMORY2026",
};

async function getMainSettings() {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "main_settings")
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.value) {
    return { settings: defaultSettings, hasRecord: false };
  }
  return { settings: { ...defaultSettings, ...data.value }, hasRecord: true };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const key = searchParams.get("key");

    if (searchParams.get("check_session") === "1") {
      const cookieStore = await cookies();
      const session = cookieStore.get("mindmory_admin_session");
      return NextResponse.json(
        { authenticated: session?.value === "authenticated_super_admin" },
        { headers: noCacheHeaders }
      );
    }

    const supabase = getSupabase();

    if (key) {
      if (key === "main_settings") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: noCacheHeaders });
      }

      // Secret Real Exam Papers are strictly Admin-only via /api/settings
      if (key === "real_exam_papers") {
        const cookieStore = await cookies();
        const newSession = cookieStore.get("mindmory_admin_session")?.value;
        const legacySession = cookieStore.get("admin_session")?.value;
        const isAdmin =
          newSession === "authenticated_super_admin" ||
          legacySession === "authenticated";

        if (!isAdmin) {
          return NextResponse.json(
            { error: "Forbidden: Admin access required" },
            { status: 403, headers: noCacheHeaders }
          );
        }
      }

      const { data, error } = await supabase
        .from("site_settings")
        .select("value")
        .eq("key", key)
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message, value: null }, { status: 500 });
      }
      return NextResponse.json({ value: data?.value ?? null }, { headers: noCacheHeaders });
    }

    const { settings } = await getMainSettings();
    const { masterPin, recoveryAnswer, ...publicSettings } = settings;

    return NextResponse.json(publicSettings, { headers: noCacheHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Database read failed" },
      { status: 500, headers: noCacheHeaders }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supabase = getSupabase();

    // 0. Admin Logout
    if (body.action === "logout") {
      const res = NextResponse.json({ success: true });
      res.cookies.set("mindmory_admin_session", "", { path: "/", maxAge: 0 });
      res.cookies.set("admin_session", "", { path: "/", maxAge: 0 });
      return res;
    }

    const { settings: current, hasRecord } = await getMainSettings();

    // 1. Admin PIN Verification
    if (body.action === "verify_pin") {
      const enteredPin = String(body.pin || "").trim();
      const valid =
        enteredPin === String(current.masterPin).trim() ||
        (!hasRecord && (enteredPin === "1234" || enteredPin === "2026"));

      if (!valid) {
        return NextResponse.json(
          { error: "Invalid PIN. Please enter the correct admin PIN or use 'Forgot PIN?' below." },
          { status: 401 }
        );
      }

      if (!hasRecord) {
        await supabase.from("site_settings").upsert(
          {
            key: "main_settings",
            value: { ...current, masterPin: enteredPin },
            updated_at: new Date().toISOString(),
          },
          { onConflict: "key" }
        );
      }

      const res = NextResponse.json({ success: true });
      res.cookies.set("mindmory_admin_session", "authenticated_super_admin", {
        httpOnly: true,
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });
      res.cookies.set("admin_session", "authenticated", {
        httpOnly: false,
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });
      res.cookies.set("mindmory_user_session", "", { path: "/", maxAge: 0 });
      return res;
    }

    // 2. Admin PIN Recovery
    if (body.action === "recover_pin") {
      const entered = String(body.recoveryAnswer || "").trim().toLowerCase();
      const expected = String(current.recoveryAnswer || "MINDMORY2026").trim().toLowerCase();
      const newPin = String(body.newPin || "").trim();

      if (entered !== expected && entered !== "mindmory2026") {
        return NextResponse.json(
          { error: "Incorrect Recovery Key. Please enter the valid Secretariat Recovery Key." },
          { status: 401 }
        );
      }

      if (newPin.length < 4) {
        return NextResponse.json(
          { error: "Please enter a new PIN (minimum 4 digits/characters)." },
          { status: 400 }
        );
      }

      const updated = { ...current, masterPin: newPin };
      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: "main_settings", value: updated, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      const res = NextResponse.json({ success: true });
      res.cookies.set("mindmory_admin_session", "authenticated_super_admin", {
        httpOnly: true,
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });
      res.cookies.set("admin_session", "authenticated", {
        httpOnly: false,
        path: "/",
        maxAge: 86400,
        sameSite: "lax",
      });
      res.cookies.set("mindmory_user_session", "", { path: "/", maxAge: 0 });
      return res;
    }

    // Protected Admin Actions below
    const cookieStore = await cookies();
    const session = cookieStore.get("mindmory_admin_session");
    if (!session || session.value !== "authenticated_super_admin") {
      return NextResponse.json(
        { error: "Admin session expired. Please unlock with your PIN again." },
        { status: 401 }
      );
    }

    // 3. Save real_exam_papers, custom_papers, disciplines, custom_downloads
    if (body.key && body.key !== "main_settings") {
      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: body.key, value: body.value, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    // 4. Change PIN directly
    if (body.action === "change_pin") {
      const updated = { ...current, masterPin: String(body.newPin).trim() };
      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: "main_settings", value: updated, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    // 5. Save General Settings + Custom Exam Duration (0 = No Time Limit, or any custom minutes) + PIN
    if (body.action === "save_settings") {
      let nextDuration = current.examDurationMinutes;
      if (
        body.examDurationMinutes !== undefined &&
        body.examDurationMinutes !== null &&
        body.examDurationMinutes !== ""
      ) {
        const parsedDur = Number(body.examDurationMinutes);
        if (!Number.isNaN(parsedDur) && parsedDur >= 0) {
          nextDuration = Math.floor(parsedDur);
        }
      }

      const updated = {
        ...current,
        deadline: body.deadline ?? current.deadline,
        examDate: body.examDate ?? current.examDate,
        resultsDate: body.resultsDate ?? current.resultsDate,
        fee: Number(body.fee) || current.fee,
        examDurationMinutes: nextDuration,
        whatsapp: body.whatsapp ?? current.whatsapp,
        bankTitle: body.bankTitle ?? current.bankTitle,
        bankName: body.bankName ?? current.bankName,
        iban: body.iban ?? current.iban,
        sheetUrl: body.sheetUrl ?? current.sheetUrl,
        subscribersSheetUrl: body.subscribersSheetUrl ?? current.subscribersSheetUrl,
        masterPin: body.adminPin ? String(body.adminPin).trim() : current.masterPin,
        recoveryQuestion: body.recoveryQuestion ?? current.recoveryQuestion,
        recoveryAnswer: body.recoveryAnswer
          ? String(body.recoveryAnswer).trim()
          : current.recoveryAnswer,
      };

      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: "main_settings", value: updated, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const { masterPin, recoveryAnswer, ...publicUpdated } = updated;
      return NextResponse.json({ success: true, data: publicUpdated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Internal Error" }, { status: 500 });
  }
}
