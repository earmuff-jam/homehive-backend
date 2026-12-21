/**
 * File : 0012_UpdateStripePayments.js
 *
 * This file is used to update the database with new stripe payment
 * information once the payment has been completed. This is an
 * automatic process that uses the webhook workflow to update
 * the firestore database
 *
 */
import dayjs from "dayjs";

import { Constants, STRIPE_ONETIME_PAYMENT_TYPE } from "./utils/constants";
import { getFirebaseConfig } from "./utils/getFirebaseConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { processEmailSvc } from "./utils/processEmailSvc";

const isDevEnv = process.env.DEV_ENV === "true";

const populateEmailMsg = (isOnetimePayment, data) => {
  if (isOnetimePayment) {
    return {
      text: `
Hi there,
      
  Attached is your notification of payment.

      Payment Date: ${dayjs().format("DD-MM-YYYY")}
      Payment Amount: $${data?.rentAmount}
      Current payment status: ${data?.status}

Thank you,

This is an auto-generated email. Please do not reply to this email.
      `,
      subject: "Notification of payment attached.",
    };
  } else {
    return {
      text: `
Hi there,
      
  Attached is your notification of payment.

      Rent Month: ${data?.rentMonth}
      Rent Amount: $${data?.rentAmount}
      Additional Charges: $${data?.additionalCharges}
      Initial Late Fee: $${data?.initialLateFee}
      Daily Late Fee: $${data?.dailyLateFee}


      Current payment status: ${data?.status}

Thank you,

This is an auto-generated email. Please do not reply to this email.
      `,
      subject: "Notification of payment attached.",
    };
  }
};

export const handler = async (event) => {
  try {
    // If the "createdBy" column exists, we assume that the webhook request contained metadata which needs to be stored and processed differently. This allows us to have idempotency over rental payments that are marked as complete vs payments that are not fully completed.
    const data = JSON.parse(event.body);
    const containsMetadata = Boolean(data?.createdBy);
    const isOnetimePayment =
      data?.customEventType === STRIPE_ONETIME_PAYMENT_TYPE;

    const draftCollection = "rents";
    console.debug(Constants.StripeSelectedCollectionInit);
    if (containsMetadata) {
      console.debug(Constants.StripeUpdateSelectedCollection);
    }

    const db = getFirebaseConfig(isDevEnv);
    const docRef = db
      .collection(draftCollection)
      .doc(data.stripePaymentIntentID);

    if (isOnetimePayment) {
      console.debug(Constants.StripeOneTimePaymentUpdateDbMsg);
      await docRef.set(data, { merge: true });
    } else {
      console.debug(Constants.StripeRegularRentPaymentUpdateDbMsg);
      await docRef.set(data, { merge: true });
    }

    const { subject, text } = populateEmailMsg(isOnetimePayment, data);
    await processEmailSvc({
      toEmail: data?.tenantEmail,
      subject: subject,
      bodyMsgText: text,
    });

    return {
      statusCode: 200,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ success: true, id: docRef.id }),
    };
  } catch (err) {
    console.debug(Constants.StripeWebhookHandlerError, err);

    return {
      statusCode: 500,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: Constants.StripeWebhookHandlerError,
    };
  }
};
