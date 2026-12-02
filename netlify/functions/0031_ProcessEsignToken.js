/**
 * File : 0031_ProcessEsignToken.js
 *
 * This file is used to process the response from the webhook handler after the ETSS payment has been completed. Instead of reusing the 0012_UpdateStripePayments, we are using a new handler, to process the data safely and securely.
 *
 */
import dayjs from "dayjs";

import { Constants } from "./utils/constants";
import { getFirebaseConfig } from "./utils/getFirebaseConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { processEmailSvc } from "./utils/processEmailSvc";

const isDevEnv = process.env.DEV_ENV === "true";

export const handler = async (event) => {
  try {
    const data = JSON.parse(event.body);
    console.debug(Constants.StripeETSSCollectionInit);

    const db = getFirebaseConfig(isDevEnv);
    const docRef = db
      .collection("etssPayments")
      .doc(data?.stripePaymentIntentID);

    await docRef.set(data, { merge: true });

    console.debug(Constants.StripePaymentNotificationSuccess);

    const bodyMsgText = populateBodyMsg(
      data?.derievedPurchaseCost,
      data?.status,
    );

    await processEmailSvc({
      toEmail: data?.stripeCustomerEmail,
      bodyMsgText: bodyMsgText,
    });

    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ message: Constants.SuccessResponse }),
    };
  } catch (err) {
    console.debug(Constants.StripeFailedToCreateETSSSession, err);
    return {
      statusCode: 400,
      headers: populateCorsHeaders(),
      body: JSON.stringify({
        error: Constants.StripeFailedToCreateETSSSession,
        errorDetails: err.message,
      }),
    };
  }
};

const populateBodyMsg = (amount, status) => {
  const draftMessage = `
Dear customer,

Attached is your notification of payment.

  Payment Date: ${dayjs().format("DD-MM-YYYY")}
  Payment Amount: $${amount}

  Current payment status: ${status}

  Thank you,

This is an auto-generated email. Please do not reply to this email.
  `;

  return draftMessage;
};
