/**
 * File : 0010_SendAutomaticReminder.js
 *
 * This file is used to send automatic reminders via email using Automatic Payment Reminder System (ARPS). Requires admin rights.
 *
 * Must have feature flags enabled for this feature.
 */
import dayjs from "dayjs";

import { ARPS_CONFIG, Constants } from "./utils/constants";
import { getFirebaseConfig } from "./utils/getFirebaseConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";

let db;
const isDevEnv = process.env.DEV_ENV === "true";
const AdminAuthorizedKey = process.env.ADMIN_KEY;
const IntegrationKey = process.env.INTEGRATION_KEY;

export const handler = async (event) => {
  // ARPS validation occurs differently
  const { adminKey, integrationKey } = JSON.parse(event?.body || "{}");

  if (
    !isDevEnv &&
    (adminKey !== AdminAuthorizedKey || integrationKey !== IntegrationKey)
  ) {
    console.debug(Constants.MethodNotAuthorized);
    return { statusCode: 401, body: Constants.MethodNotAuthorized };
  }

  try {
    const today = dayjs();
    const emailPromises = [];
    const rentReminderDays = ARPS_CONFIG.RentReminderDays;

    db = getFirebaseConfig(isDevEnv);

    const activeTenantSnapshots = await db
      .collection("tenants")
      .where("isActive", "==", true)
      .get();

    const totalActiveTenants = activeTenantSnapshots.size;
    console.debug(
      `Processing ${totalActiveTenants} at ${dayjs()} for reminders via ARPS handler`,
    );

    for (const activeTenant of activeTenantSnapshots.docs) {
      const tenant = activeTenant.data();
      const { propertyId, startDate, email } = tenant;

      if (!propertyId || !startDate || !email) {
        console.debug(Constants.ARPSMissingRequiredFields);
        break;
      }

      const propertyDetails = await fetchPropertyDetails(propertyId, email);

      // prevent ARPS if tenant is in proration period
      if (dayjs(startDate).isAfter(today)) {
        console.debug(Constants.ARPSTenantProrationPeriod);
        break;
      }

      // prevent ARPS if tenant has paid rent
      const isRentPaid = await isCurrentMonthRentPaid(
        propertyId,
        today.format("MMMM"),
      );

      if (isRentPaid) {
        console.debug(Constants.ARPSRentRecordExists);
        continue;
      }

      const tenantStartDateInDay = dayjs(startDate).date();
      const tenantStartDayForCurrentMonth = dayjs().date(tenantStartDateInDay);
      const diffDays = tenantStartDayForCurrentMonth.diff(today, "day");

      let subject, text;
      if (rentReminderDays?.includes(diffDays)) {
        // email rental payment reminder on specific days
        console.debug(Constants.ARPSRentDueDetected);
        const reminder = populateRentReminderEmail(
          diffDays,
          tenantStartDayForCurrentMonth,
          tenant,
          propertyDetails,
        );
        subject = reminder?.subject;
        text = reminder?.text;
      } else if (diffDays < 0) {
        // -ve diff days means its past due; send overdue reminder emails
        console.debug(Constants.ARPSRentOverDueDetected);
        const reminder = populateRentOverdueReminderEmail(
          diffDays,
          tenantStartDayForCurrentMonth,
          tenant,
          propertyDetails,
        );
        subject = reminder?.subject;
        text = reminder?.text;
      }

      if (subject && text) {
        console.debug(Constants.ARPSProcessingEmailSvc);
        emailPromises.push(
          fetch(
            `${process.env.SITE_URL}/.netlify/functions/0001_SendCustomEmail`,
            {
              method: "POST",
              headers: {
                ...populateCorsHeaders(),
                "x-api-key": IntegrationKey,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                to: email,
                subject,
                text,
              }),
            },
          ),
        );
      }
    }

    // Wait for all emails to be sent
    const results = await Promise.allSettled(emailPromises);

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        console.debug(`Email ${index} sent successfully`, result.value);
      } else {
        console.debug(`Email ${index} failed`, result.reason);
      }
    });

    return {
      statusCode: 200,
      headers: populateCorsHeaders(),
      body: `Processed ${totalActiveTenants} tenants, sent ${emailPromises.length} reminders.\n`,
    };
  } catch (error) {
    console.debug("Error sending reminders:", error);
    return {
      statusCode: 500,
      headers: populateCorsHeaders(),
      body: `Error: ${error.message}`,
    };
  }
};

const fetchPropertyDetails = async (propertyId, activeTenantEmail) => {
  const propertySnapshots = await db
    .collection("properties")
    .where("isDeleted", "==", false)
    .where("id", "==", propertyId)
    .where("rentees", "array-contains", activeTenantEmail)
    .limit(1)
    .get();

  const propertyDoc = propertySnapshots.docs[0];
  if (!propertyDoc) {
    console.debug(Constants.ARPSEmailServiceInvalidPropertyFound);
    throw new Error(Constants.ARPSEmailServiceInvalidPropertyFound);
  }
  return propertyDoc.data();
};

const isCurrentMonthRentPaid = async (propertyId, nextMonthStr) => {
  const rentSnapshot = await db
    .collection("rents")
    .where("propertyId", "==", propertyId)
    .where("rentMonth", "==", nextMonthStr)
    .orderBy("createdOn", "desc")
    .get();

  if (rentSnapshot.empty) return false;

  const rentData = rentSnapshot.docs[0].data();
  if (
    rentData &&
    [
      Constants.StripePaymentStatusCompleted,
      Constants.StripePaymentStatusManualStatus,
      Constants.StripePaymentIntentStatusCompleted,
    ].includes(rentData.status)
  ) {
    return true;
  }
  return false;
};

const populateRentReminderEmail = (
  diffDays,
  tenantStartDayForCurrentMonth,
  tenant,
  propertyDetails,
) => {
  const propertyRent =
    Number(propertyDetails?.rent || 0) +
    Number(propertyDetails?.additionalRent || 0);

  const subject = `Rent Reminder: Due in ${diffDays} day(s)`;
  const text = `
Hi ${tenant?.email}, 

This email serves as a reminder to let you know that your rent of $${propertyRent.toFixed(2)} is due on ${tenantStartDayForCurrentMonth.format("MMMM D, YYYY")}.

Please ensure payments are made as soon as possible.

As directed in our contract, a one time initial late fee of $${Number(tenant?.initialLateFee || 0).toFixed(2)} will be automatically 
applied and daily late fee of $${Number(tenant?.dailyLateFee || 0).toFixed(2)} will be applied every day thereafter if the payment failed to reach us
within the allocated timeframe.

Thank you,
ARPS Admin on behalf of ${propertyDetails?.ownerEmail}

This is an auto-generated email. Please do not reply to this email.

`;

  return {
    subject: subject,
    text: text,
  };
};

const populateRentOverdueReminderEmail = (
  diffDays,
  tenantStartDayForCurrentMonth,
  tenant,
  propertyDetails,
) => {
  const propertyRent =
    Number(propertyDetails?.rent || 0) +
    Number(propertyDetails?.additionalRent || 0);

  const subject = `Rent Reminder: Overdue for ${Math.abs(diffDays)} day(s)`;
  const text = `
Hi ${tenant?.email}, 

This email serves as a reminder to let you know that your rent of $${propertyRent.toFixed(2)} was due on ${tenantStartDayForCurrentMonth.format("MMMM D, YYYY")}. 

Please ensure payments are made as soon as possible.

As directed in our contract, a one time initial late fee of $${Number(tenant?.initialLateFee || 0).toFixed(2)} will be automatically 
applied and daily late fee of $${Number(tenant?.dailyLateFee || 0).toFixed(2)} will be applied every day thereafter.

Thank you,
ARPS Admin on behalf of ${propertyDetails?.ownerEmail}

This is an auto-generated email. Please do not reply to this email.

`;

  return {
    subject: subject,
    text: text,
  };
};
