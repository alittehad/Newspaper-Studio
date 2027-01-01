"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function adminClient() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("कृपया लॉगिन करें।");
  const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (error || profile?.role !== "admin") throw new Error("यह सुविधा केवल Admin के लिए है।");
  return supabase;
}

export async function setUserPlan(userId: string, plan: string) {
  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_set_user_plan", { p_user_id: userId, p_plan: plan });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true, message: "यूजर का प्लान अपडेट हो गया।" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "प्लान अपडेट नहीं हुआ।" };
  }
}

export async function adjustUserCredits(userId: string, amount: number, reason: string) {
  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_adjust_credits", { p_user_id: userId, p_amount: amount, p_reason: reason });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true, message: "वीडियो क्रेडिट अपडेट हो गए।" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "क्रेडिट अपडेट नहीं हुए।" };
  }
}

export async function setUserActive(userId: string, active: boolean) {
  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_set_user_active", { p_user_id: userId, p_active: active });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true, message: active ? "यूजर अकाउंट सक्रिय कर दिया गया।" : "यूजर अकाउंट निष्क्रिय कर दिया गया।" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "यूजर स्थिति अपडेट नहीं हुई।" };
  }
}

export async function saveSiteSetting(key: string, value: string) {
  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_save_site_setting", { p_key: key, p_value: value });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true, message: "वेबसाइट सेटिंग सेव हो गई।" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "सेटिंग सेव नहीं हुई।" };
  }
}

export async function reviewPayment(paymentId: string, approve: boolean, note: string) {
  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_review_payment", { p_payment_id: paymentId, p_approve: approve, p_note: note });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true, message: approve ? "पेमेंट Approved किया गया।" : "पेमेंट Rejected किया गया।" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "पेमेंट अपडेट नहीं हुआ।" };
  }
}
