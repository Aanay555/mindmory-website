import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (!url || (!serviceKey && !anonKey)) {
    return NextResponse.json(
      { ok: false, error: "Supabase environment variables missing!" },
      { status: 500 }
    );
  }

  const supabase = createClient(url, serviceKey || anonKey);

  const settingsTest = await supabase.from("site_settings").select("key").limit(1);
  const candidatesTest = await supabase.from("candidates").select("id").limit(1);
  const studentsTest = await supabase.from("students").select("id").limit(1);

  return NextResponse.json(
    {
      ok: !settingsTest.error && !candidatesTest.error,
      hasServiceRoleKey: Boolean(serviceKey),
      tables: {
        site_settings: settingsTest.error ? settingsTest.error.message : "Connected",
        candidates: candidatesTest.error ? candidatesTest.error.message : "Connected",
        students: studentsTest.error ? studentsTest.error.message : "Connected",
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
