/**
 * File : 0024_UpdateUserSubscription.js
 *
 * This file is used to update firestore as user subscription changes
 * over the course of time. This function is responsible to update user subscription.
 * Must have feature flags enabled for this feature.
 */
import { APP_ROLES, Constants } from "./utils/constants";
import { getFirebaseConfig } from "./utils/getFirebaseConfig";
import { sanitizeApiFields } from "./utils/getSantizedApiFields";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { processEmailSvc } from "./utils/processEmailSvc";

const isDevEnv = process.env.DEV_ENV === "true";

export const populateEmailMsg = (productName, productCost) => {
  if (!productName || !productCost) {
    console.debug(Constants.MissingRequiredFields);
    return {
      subject: "",
      text: "",
    };
  }

  const draftText = `
  Hi there,
  
  Attached is your notification of payment for Rent App with Earmuffjam LLC. 
  
  Please ensure that all information is valid and correct.

  Subscription Term: ${productName}
  Subscription Cost (per month): $${productCost}

  Please note that some transaction take couple of days to process fully.

  Thank you,
  
  This is an auto-generated email. Please do not reply to this email.
  `;

  return {
    subject: "Subscription Notification for Rent App",
    text: draftText,
  };
};

export const handler = async (event) => {
  try {
    const data = JSON.parse(event.body);
    // other values can be non-existent
    if (
      !data?.stripeEventType ||
      !data?.stripeCustomerId ||
      !data?.stripeSubscriptionId
    ) {
      console.debug(Constants.MissingRequiredFields);
      return false;
    }

    const draftSubscriptionData = {
      stripeEventType: data?.stripeEventType,
      stripeSubscriptionId: data?.stripeSubscriptionId,
      subscriptionProductName: data?.subscriptionProductName,
      subscriptionAmount: data?.subscriptionAmount,
      subscriptionStatus: data?.subscriptionStatus,
      stripeInvoiceId: data?.stripeInvoiceId,
      stripeCustomerId: data?.stripeCustomerId,
      stripeCustomerEmail: data?.stripeCustomerEmail,
      createdOn: data?.createdOn, // resembles the time user attempted to checkout
      updatedOn: data?.updatedOn, // resembles the time user bank approved payment
    };

    const sanitizedSubscriptionData = sanitizeApiFields(draftSubscriptionData);

    const db = getFirebaseConfig(isDevEnv);
    const shouldPublishEmailNotification = isDevEnv
      ? false
      : ["invoice.payment_failed", "checkout.session.completed"].includes(
          sanitizedSubscriptionData?.stripeEventType,
        );

    const docRef = db
      .collection("subscriptionPayments")
      .doc(sanitizedSubscriptionData.stripeCustomerId);

    await docRef.set(sanitizedSubscriptionData, { merge: true });

    // only update other collections if valid email and db is present
    if (data?.stripeCustomerEmail && data?.updateExtraCollection?.length > 0) {
      const userCollection = data?.updateExtraCollection[0];
      console.debug(
        "Updating extra collections because of relevant changes.",
        userCollection,
      );
      const usersRef = db.collection(userCollection);
      const snapshot = await usersRef
        .where("email", "==", data?.stripeCustomerEmail)
        .limit(1)
        .get();

      if (!snapshot.empty) {
        console.debug(
          "Found existing user with provided email. Updating user access",
        );
        const userDoc = snapshot.docs[0];
        const userData = userDoc.data();

        if (userData.role !== APP_ROLES.Owner) {
          // update ROLE if user has valid subscription for property
          await userDoc.ref.update({ role: APP_ROLES.Owner });
          console.debug("Updated existing user with proper user access.");
        }
      }
    }

    if (shouldPublishEmailNotification) {
      const { subject, text } = populateEmailMsg(
        sanitizedSubscriptionData?.subscriptionProductName,
        sanitizedSubscriptionData?.subscriptionAmount,
      );

      await processEmailSvc({
        toEmail: sanitizedSubscriptionData?.stripeCustomerEmail,
        subject: subject,
        bodyMsgText: text,
      });
    }

    return {
      statusCode: 200,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: Constants.SubscriptionNotificationSuccessMsg,
    };
  } catch (err) {
    console.debug(Constants.SubscriptionFailureMessage, err);
    return {
      statusCode: 500,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: Constants.SubscriptionFailureMessage,
    };
  }
};
