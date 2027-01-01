import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {\n      const safeNext = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\\\") ? next : "/dashboard";\n      const destination = new URL(safeNext, origin);\n      if (destination.origin !== origin) return NextResponse.redirect(new URL("/dashboard", origin));\n      return NextResponse.redirect(destination);\n    }
  }
  return NextResponse.redirect(new URL("/login?error=confirmation", origin));
}
