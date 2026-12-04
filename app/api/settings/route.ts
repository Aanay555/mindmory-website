import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const defaultSettings = {
  deadline: "30 November 2026",
  examDate: "15 December 2026",
  resultsDate: "25 December 2026",
  fee: 1100,
  whatsapp: "923097864722",
  bankTitle: "MINDMORY MEGA EVENTS",
  bankName: "Meezan Bank Ltd",
  iban: "PK00MEZN0001234567890123",
  sheetUrl: "https://docs.google.com/spreadsheets/",
  subscribersSheetUrl: "https://docs.google.com/spreadsheets/",
  masterPin: "2026",
};

async function getMainSettings() {
  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "main_settings")
      .single();

    if (error || !data?.value) return defaultSettings;
    return { ...defaultSettings, ...data.value };
  } catch {
    return defaultSettings;
  }
}

// 1. GET: Public dynamic settings OR specific key (e.g. ?key=custom_papers)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get("key");

  if (key) {
    const { data, error } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", key)
      .single();

    if (error) return NextResponse.json({ value: null });
    return NextResponse.json({ value: data?.value ?? null });
  }

  const settings = await getMainSettings();
  const { masterPin, ...publicSettings } = settings;

  return NextResponse.json(publicSettings, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

// 2. POST: Settings, PIN, aur Custom Papers ko Supabase mein save karta hai
export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get("mindmory_admin_session");

    if (!session || session.value !== "authenticated_super_admin") {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await req.json();

    // Generic key-value save (e.g., custom_papers)
    if (body.key) {
      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: body.key, value: body.value, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    const current = await getMainSettings();

    if (body.action === "change_pin") {
      const updated = { ...current, masterPin: String(body.newPin) };
      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: "main_settings", value: updated, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    if (body.action === "save_settings") {
      const updated = {
        ...current,
        deadline: body.deadline ?? current.deadline,
        examDate: body.examDate ?? current.examDate,
        resultsDate: body.resultsDate ?? current.resultsDate,
        fee: Number(body.fee) || current.fee,
        whatsapp: body.whatsapp ?? current.whatsapp,
        bankTitle: body.bankTitle ?? current.bankTitle,
        bankName: body.bankName ?? current.bankName,
        iban: body.iban ?? current.iban,
        sheetUrl: body.sheetUrl ?? current.sheetUrl,
        subscribersSheetUrl: body.subscribersSheetUrl ?? current.subscribersSheetUrl,
      };

      const { error } = await supabase
        .from("site_settings")
        .upsert(
          { key: "main_settings", value: updated, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
