import { NextResponse } from "next/server";
import { db } from "@/db";
import { payments } from "@/db/schema/payments";
import { leases } from "@/db/schema/leases";
import { eq } from "drizzle-orm";
import { autoVerifyPropertyByActivity } from "@/lib/auto-verify";

export async function POST(req: Request) {
  try {
    const data = await req.json();

    const callbackData = data.Body.stkCallback;
    const checkoutRequestId = callbackData.CheckoutRequestID;
    const resultCode = callbackData.ResultCode;
    const resultDesc = callbackData.ResultDesc;

    console.log("M-Pesa Callback Received:", {
      checkoutRequestId,
      resultCode,
      resultDesc,
    });

    if (resultCode === 0) {
      // 1. Payment was successful! Extract the M-Pesa receipt number.
      const callbackMetadata = callbackData.CallbackMetadata.Item;
      const mpesaReceiptObj = callbackMetadata.find(
        (item: any) => item.Name === "MpesaReceiptNumber"
      );
      const mpesaReceipt = mpesaReceiptObj?.Value;

      // 2. Mark payment as completed & retrieve its leaseId
      const updatedPayments = await db
        .update(payments)
        .set({
          status: "completed",
          referenceNumber: mpesaReceipt,
          updatedAt: new Date(),
        })
        .where(eq(payments.checkoutRequestId, checkoutRequestId))
        .returning({ leaseId: payments.leaseId });

      // 3. Auto-verify the property and any building sibling units
      const leaseId = updatedPayments[0]?.leaseId;
      if (leaseId) {
        const [lease] = await db
          .select({ propertyId: leases.propertyId })
          .from(leases)
          .where(eq(leases.id, leaseId))
          .limit(1);

        if (lease?.propertyId) {
          await autoVerifyPropertyByActivity(lease.propertyId);
        }
      }
    } else {
      // Payment failed (user cancelled, wrong PIN, timeout)
      await db
        .update(payments)
        .set({
          status: "failed",
          notes: resultDesc,
          updatedAt: new Date(),
        })
        .where(eq(payments.checkoutRequestId, checkoutRequestId));
    }

    // Safaricom ALWAYS expects a 200 OK response
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Success" });
  } catch (error) {
    console.error("Error processing M-Pesa Callback:", error);
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Success" });
  }
}