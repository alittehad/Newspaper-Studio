import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    const protectedPaths = ["/studio", "/dashboard", "/admin", "/live-studio", "/newspaper-editor"];
    if (protectedPaths.some((path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(path + "/"))) {
      const destination = new URL("/login", request.url);
      destination.searchParams.set("error", "auth-config");
      return NextResponse.redirect(destination);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();
  const maintenanceResult = await supabase.from("site_settings").select("value").eq("key", "maintenance_mode").maybeSingle();
  const maintenanceOn = maintenanceResult.data?.value === "true" || maintenanceResult.data?.value === true;
  if (maintenanceOn && request.nextUrl.pathname !== "/maintenance" && request.nextUrl.pathname !== "/login") {
    let isAdmin = false;
    if (user) {
      const { data: currentProfile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      isAdmin = currentProfile?.role === "admin";
    }
    if (!isAdmin) {
      const destination = request.nextUrl.clone();
      destination.pathname = "/maintenance";
      destination.search = "";
      return NextResponse.redirect(destination);
    }
  }
  const liveStudioPath = request.nextUrl.pathname === "/live-studio" || request.nextUrl.pathname.startsWith("/live-studio/");
  const protectedPath = ["/studio", "/dashboard", "/admin", "/live-studio", "/newspaper-editor"].some((path) => request.nextUrl.pathname.startsWith(path));
  if (protectedPath && !user) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/login";
    destination.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(destination);
  }

  if (protectedPath && user) {
    const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
    if (profile?.is_active === false) {
      const destination = request.nextUrl.clone();
      destination.pathname = "/account-disabled";
      destination.search = "";
      return NextResponse.redirect(destination);
    }
    if (liveStudioPath && profile?.role !== "admin") {
      const destination = request.nextUrl.clone();
      destination.pathname = "/dashboard";
      destination.search = "";
      return NextResponse.redirect(destination);
    }
  }

  if (request.nextUrl.pathname === "/login" && user) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/dashboard";
    destination.search = "";
    return NextResponse.redirect(destination);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
