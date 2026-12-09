import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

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

function verifyToken(token: string): any | null {
  try {
    const [data, sig] = token.split(".");
    if (!data || !sig) return null;
    const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(data).digest("base64url");
    if (sig !== expectedSig) return null;
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const adminSession = cookieStore.get("mindmory_admin_session")?.value;

  if (adminSession === "authenticated_super_admin") {
    return NextResponse.json({ user: null }, { headers: noCacheHeaders });
  }

  const token = cookieStore.get("mindmory_user_session")?.value;
  if (!token) {
    return NextResponse.json({ user: null }, { headers: noCacheHeaders });
  }

  const user = verifyToken(token);
  return NextResponse.json({ user: user || null }, { headers: noCacheHeaders });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (body.action === "logout") {
      const res = NextResponse.json({ success: true }, { headers: noCacheHeaders });
      res.cookies.set("mindmory_user_session", "", { path: "/", maxAge: 0 });
      return res;
    }

    if (body.action === "signup") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const fullName = String(body.fullName || "").trim();
      const schoolName = String(body.schoolName || "").trim();
      const phone = String(body.phone || "").trim();

      if (!fullName || !email || password.length < 6) {
        return NextResponse.json(
          { error: "Full name, valid email, and password (min 6 characters) are required." },
          { status: 400 }
        );
      }

      const { data: existing } = await supabase
        .from("portal_users")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please Sign In." },
          { status: 409 }
        );
      }

      const passwordHash = hashPassword(password);
      const { data, error } = await supabase
        .from("portal_users")
        .insert({
          full_name: fullName,
          email,
          password_hash: passwordHash,
          school_name: schoolName,
          phone,
        })
        .select("id, full_name, email, school_name, phone")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const userPayload = {
        id: data.id,
        fullName: data.full_name,
        email: data.email,
        schoolName: data.school_name,
        phone: data.phone,
      };

      const res = NextResponse.json({ success: true, user: userPayload }, { headers: noCacheHeaders });
      res.cookies.set("mindmory_user_session", signToken(userPayload), {
        httpOnly: true,
        path: "/",
        maxAge: 86400 * 7,
        sameSite: "lax",
      });
      res.cookies.set("mindmory_admin_session", "", { path: "/", maxAge: 0 });
      res.cookies.set("admin_session", "", { path: "/", maxAge: 0 });
      return res;
    }

    if (body.action === "login") {
      const identifier = String(body.identifier || body.email || "").trim();
      const password = String(body.password || "");

      if (!identifier || !password) {
        return NextResponse.json(
          { error: "Email (or Roll Number) and Password are required." },
          { status: 400 }
        );
      }

      let userPayload: any = null;

      if (identifier.includes("@")) {
        const cleanEmail = identifier.toLowerCase();
        const { data: pUser } = await supabase
          .from("portal_users")
          .select("id, full_name, email, school_name, phone, password_hash")
          .eq("email", cleanEmail)
          .maybeSingle();

        if (pUser && verifyPassword(password, pUser.password_hash)) {
          userPayload = {
            id: pUser.id,
            fullName: pUser.full_name,
            email: pUser.email,
            schoolName: pUser.school_name,
            phone: pUser.phone,
          };
        } else {
          // Fallback: check candidates table if registered directly with password
          const { data: candList } = await supabase
            .from("candidates")
            .select("*")
            .eq("email", cleanEmail)
            .order("id", { ascending: false });

          const matchedCand = (candList || []).find(
            (c: any) => c.password_hash && verifyPassword(password, c.password_hash)
          );
          if (matchedCand) {
            userPayload = {
              id: matchedCand.id,
              fullName: matchedCand.full_name || matchedCand.name || "Candidate",
              email: cleanEmail,
              schoolName: matchedCand.school_name || matchedCand.school || "",
              phone: matchedCand.phone || "",
              rollNo: matchedCand.roll_no,
            };
          }
        }
      } else {
        // Login via Roll Number + Password
        const cleanRoll = identifier.toUpperCase();
        const { data: cand } = await supabase
          .from("candidates")
          .select("*")
          .eq("roll_no", cleanRoll)
          .maybeSingle();

        if (cand) {
          let passwordValid = false;
          if (cand.password_hash) {
            passwordValid = verifyPassword(password, cand.password_hash);
          } else if (cand.email) {
            const { data: pUser } = await supabase
              .from("portal_users")
              .select("password_hash")
              .eq("email", String(cand.email).trim().toLowerCase())
              .maybeSingle();
            if (pUser) {
              passwordValid = verifyPassword(password, pUser.password_hash);
            }
          }

          if (passwordValid) {
            userPayload = {
              id: cand.id,
              fullName: cand.full_name || cand.name || "Candidate",
              email: String(cand.email || "").trim().toLowerCase(),
              schoolName: cand.school_name || cand.school || "",
              phone: cand.phone || "",
              rollNo: cand.roll_no,
            };
          }
        }
      }

      if (!userPayload) {
        return NextResponse.json(
          { error: "Invalid Email / Roll Number or Password." },
          { status: 401 }
        );
      }

      const res = NextResponse.json({ success: true, user: userPayload }, { headers: noCacheHeaders });
      res.cookies.set("mindmory_user_session", signToken(userPayload), {
        httpOnly: true,
        path: "/",
        maxAge: 86400 * 7,
        sameSite: "lax",
      });
      res.cookies.set("mindmory_admin_session", "", { path: "/", maxAge: 0 });
      res.cookies.set("admin_session", "", { path: "/", maxAge: 0 });
      return res;
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
