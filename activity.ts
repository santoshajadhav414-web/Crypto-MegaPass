import { supabase } from "./supabase";

export async function logActivity(userId: string, activityType: string, details: Record<string, unknown> = {}) {
  if (!supabase) return;
  const { error } = await supabase.from("crypto_activities").insert({
    user_id: userId, activity_type: activityType, details
  });
  if (error) console.warn("Activity could not be saved:", error.message);
}
