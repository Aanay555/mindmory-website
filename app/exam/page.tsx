"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";

export default function ExamRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/exam-terminal");
  }, [router]);

  return (
    <div className="min-h-screen bg-black text-neutral-100 flex flex-col items-center justify-center p-6 text-center space-y-4">
      <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
      <p className="text-xs text-neutral-300">Redirecting to Official Exam Terminal...</p>
      <Link
        href="/exam-terminal"
        className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition"
      >
        Open Exam Terminal →
      </Link>
    </div>
  );
}
