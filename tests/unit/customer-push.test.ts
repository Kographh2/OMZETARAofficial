import { it, expect } from "vitest";
import { subscriptionSchema } from "@/lib/customer-push";
const keys = { auth: "a".repeat(22), p256dh: "b".repeat(87) };
it.each(["https://fcm.googleapis.com/fcm/send/abc","https://updates.push.services.mozilla.com/wpush/v2/abc","https://web.push.apple.com/abc"])("menerima layanan push %s", endpoint=>{
 expect(subscriptionSchema.safeParse({ endpoint, keys }).success).toBe(true);
});
it.each(["http://fcm.googleapis.com/token","https://fcm.googleapis.com.invalid/abc","https://localhost/abc","https://fcm.googleapis.com:8080/token"])("menolak endpoint %s",endpoint=>{
 expect(subscriptionSchema.safeParse({endpoint,keys}).success).toBe(false);
});
