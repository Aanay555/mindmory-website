import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Supabase configuration missing on server." },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const body = await req.json();
    const { fullName, grade, schoolName, whatsapp, trxId, feeAmount } = body;

    if (!fullName || !grade || !schoolName || !whatsapp || !trxId) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 });
    }

    // Sequential Roll No above 1100 taake dummy range se na takraye
    const { data: existing } = await supabase.from("candidates").select("roll_no");
    let maxNum = 1100;
    if (Array.isArray(existing)) {
      existing.forEach((row: any) => {
        const m = String(row.roll_no || "").match(/MM-2026-(\d+)/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      });
    }

    const rollNo = `MM-2026-${maxNum + 1}`;
    const cleanName = fullName.trim();
    const cleanSchool = schoolName.trim();

    const { data, error } = await supabase
      .from("candidates")
      .insert([
        {
          roll_no: rollNo,
          full_name: cleanName,
          name: cleanName,
          grade: grade.trim(),
          school_name: cleanSchool,
          school: cleanSchool,
          phone: whatsapp.trim(),
          trx_id: trxId.trim().toUpperCase(),
          fee_amount: Number(feeAmount) || 1100,
          payment_status: "Pending",
          exam_status: "Pending",
        },
      ])
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "This Transaction ID (TRX) or Roll Number already exists." },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, student: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
