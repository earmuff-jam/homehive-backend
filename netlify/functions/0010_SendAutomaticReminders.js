/**
 * File : 0010_SendAutomaticReminder.js
 *
 * This file is used to send automatic reminders via email using Automatic Payment Reminder System (ARPS). Uses admin rights and privilidges.
 *
 * Must have feature flags enabled for this feature.
 */
import dayjs from "dayjs";

import { Constants } from "./utils/constants";
import {
  ARPSReminderSettings,
  initializeFirebase,
  populateCorsHeaders,
} from "./utils/utils";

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
    const reminders = ARPSReminderSettings.RentReminderDays;

    db = initializeFirebase(isDevEnv);

    const activeTenantSnapshots = await db
      .collection("tenants")
      .where("isActive", "==", true)
      .get();

    const totalActiveTenants = activeTenantSnapshots.size;
    console.debug(
      `Processing ${totalActiveTenants} at ${dayjs()} for email notification via ARPS handler`,
    );

    for (const activeTenant of activeTenantSnapshots.docs) {
      const tenant = activeTenant.data();
      const { propertyId, startDate, email } = tenant;

      if (!propertyId || !startDate || !email) {
        console.debug(Constants.ARPSMissingRequiredFields);
        break;
      }

      // prevent ARPS if tenant is in proration period
      if (dayjs(startDate).isAfter(dayjs())) {
        console.debug(Constants.ARPSTenantProrationPeriodMsg);
        break;
      }

      const upcommingDueDate = dayjs().date(dayjs(startDate).date());
      const diffDays = upcommingDueDate.diff(today, "day");

      const propertyDetails = await fetchPropertyDetails(propertyId, email);

      if (tenant?.isAutoRenewPolicySet) {
        console.debug(Constants.ARPSTenantAutoRenewPolicyDetected);

        const autoRenewOn = tenant?.autoRenewDays;
        const reminders = ARPSReminderSettings.AutoRenewLeaseReminderDays;
        // send notices at [7, 3, 0] days of autoRenew policy
        const shouldEmailLeaseOptions = [
          autoRenewOn,
          Math.abs(autoRenewOn + 7),
          Math.abs(autoRenewOn + 3),
        ].includes(diffDays);

        if (shouldEmailLeaseOptions) {
          console.debug(Constants.ARPSAutoRenewReminderInit);
          await processEmailSvcForLeaseOptions({
            tenantDetails: tenant,
            propertyDetails: propertyDetails,
          }).catch((err) => console.debug(Constants.EmailFailedResponse, err));
        }

        // email actual lease paperwork to tenant
        const shouldEmailLeasePaperwork = [...reminders].includes(diffDays);
        if (shouldEmailLeasePaperwork) {
          const savedLeasePaperwork = await fetchLeaseDocByPropertyCreatorId(
            propertyDetails?.createdBy,
          ).catch((err) =>
            console.debug(Constants.InvalidEsignDocumentFound, err),
          );
          console.debug(Constants.ARPSAutoRenewProcessPaperwork);
          await processEmailSvcForLeaseRenewal({
            tenantDetails: tenant,
            propertyDetails: propertyDetails,
            esignDoc: savedLeasePaperwork,
          }).catch((err) => console.debug(Constants.EmailFailedResponse, err));

          console.debug(Constants.ARPSAutoRenewPaperworkSubmitted);
        }
      }

      const isRentPaid = await isCurrentMonthRentPaid(
        propertyId,
        upcommingDueDate.format("MMMM"),
      );

      if (isRentPaid) {
        console.debug(Constants.ARPSRentRecordExists);
        continue;
      }

      let subject, text;
      if (reminders.includes(diffDays)) {
        // send reminder on specific days
        console.debug(Constants.ARPSRentDueDetected);
        const rentReminderData = generateRentReminder(
          diffDays,
          upcommingDueDate,
          tenant,
          propertyDetails,
        );
        subject = rentReminderData?.subject;
        text = rentReminderData?.text;
      } else if (diffDays < 0) {
        // -ve diff days means its past due; send overdue reminder emails
        console.debug(Constants.ARPSRentOverDueDetected);
        const rentOverdueReminderData = generateRentOverdueReminder(
          diffDays,
          upcommingDueDate,
          tenant,
          propertyDetails,
        );
        subject = rentOverdueReminderData?.subject;
        text = rentOverdueReminderData?.text;
      }

      if (subject && text) {
        console.debug(Constants.ARPSEmailServiceRequiredFieldsFound);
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

const fetchLeaseDocByPropertyCreatorId = async (creatorId) => {
  const esignSnapshots = await db
    .collection("esign")
    .where("createdBy", "==", creatorId)
    .orderBy("createdAt", "desc")
    .limit(1)
    .get();

  const esignDoc = esignSnapshots.docs[0];
  if (!esignDoc) {
    console.debug(Constants.InvalidEsignDocumentFound);
    throw new Error(Constants.InvalidEsignDocumentFound);
  }
  return esignDoc.data();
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

const processEmailSvcForLeaseRenewal = async ({
  tenantDetails,
  propertyDetails,
  esignDoc,
}) => {
  const {
    propertyAddress,
    leaseExpiryDate,
    rent,
    rentIncrement,
    emergencyContactNumber,
    ownerEmail,
  } = propertyDetails;

  const tenantEmail = tenantDetails?.email;
  const generatedLease = generateLeaseDocument({ esignDoc: esignDoc });

  const generatedMsg = generateMsgForLeaseRenewal({
    propertyAddress,
    leaseExpiryDate,
    rent,
    rentIncrement,
    emergencyContactNumber,
    ownerEmail,
  });

  try {
    await fetch(
      `${process.env.SITE_URL}/.netlify/functions/0001_SendCustomEmail`,
      {
        method: "POST",
        headers: {
          ...populateCorsHeaders(),
          "x-api-key": IntegrationKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: tenantEmail,
          subject: `Request of lease signature for property at ${propertyAddress}`,
          text: generatedMsg,
        }),
      },
    );
  } catch (err) {
    console.debug("unable to process email notification.", err);
    return;
  }

  try {
    const leaseNotificationResp = await fetch(
      `${process.env.SITE_URL}/.netlify/functions/0029_SendPreparedEsignDocument`,
      {
        method: "POST",
        headers: {
          ...populateCorsHeaders(),
          "x-api-key": IntegrationKey,
        },
        body: generatedLease,
      },
    );

    return {
      statusCode: leaseNotificationResp.status,
      body: "200 Ok",
    };
  } catch (err) {
    console.debug("unable to process requested lease paperwork.", err);
    return;
  }
};

const processEmailSvcForLeaseOptions = async ({
  tenantDetails,
  propertyDetails,
}) => {
  const response = await fetch(
    `${process.env.SITE_URL}/.netlify/functions/0001_SendCustomEmail`,
    {
      method: "POST",
      headers: {
        ...populateCorsHeaders(),
        "x-api-key": IntegrationKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: tenantDetails?.email,
        subject: "Notice of Expiration and Lease Renewal",
        text: generateMsgForLeaseOptions({
          rentalTerm: propertyDetails?.term,
          rentalStartDate: tenantDetails?.startDate,
          propertyAddress: propertyDetails?.propertyAddress,
          rent: propertyDetails?.rent,
          rentIncrement: propertyDetails?.rentIncrement,
          emergencyContactNumber: propertyDetails?.emergencyContactNumber,
          ownerEmail: propertyDetails?.ownerEmail,
        }),
      }),
    },
  );

  if (!response.ok) {
    console.debug(
      "unable to send email notification from stripe webhook handler.",
    );
    return;
  }
};

const generateLeaseDocument = ({ esignDoc }) => {
  console.log(esignDoc);
};

const generateMsgForLeaseRenewal = ({
  propertyAddress,
  leaseExpiryDate,
  rent,
  rentIncrement,
  emergencyContactNumber,
  ownerEmail,
}) => {
  const draftMessage = `
To the current tenants residing at property ${propertyAddress},

This letter is to inform you that your present rental residence at ${propertyAddress} is, as you may be aware, 
subject to a lease that is set to expire on ${leaseExpiryDate}.

Please review the changes in the lease option, as stipulated in your existing lease agreement.

● One-Year Lease Renewal:

Opting for a one-year lease renewal will result in change of rent to ${Number(rent) + Number(rentIncrement)}. 
This fixed-term option offers stability and predictability for the upcoming year.

Please contact the landlord at ${emergencyContactNumber} or via email ${ownerEmail} for any further queries.

Please be advised that all other terms of your original rental agreement remain in effect.

We value your tenancy and look forward to continuing our positive landlord-tenant relationship.

Regards,
ARPS Admin on behalf of ${ownerEmail}

This is an auto-generated email. Please do not reply to this email.

`;

  return draftMessage;
};

const generateMsgForLeaseOptions = ({
  rentalTerm,
  rentalStartDate,
  propertyAddress,
  rent,
  rentIncrement,
  emergencyContactNumber,
  ownerEmail,
}) => {
  const unit = rentalTerm.endsWith("y") ? "year" : "month";
  const leaseEndDate = dayjs(rentalStartDate)
    .add(parseInt(rentalTerm), unit)
    .format("MM-DD-YYYY");

  const responseDeadline = leaseEndDate.add(1, "M").format("MM-DD-YYYY");

  const draftMessage = `
To the current tenants residing at property ${propertyAddress},

This letter is to inform you that your present rental residence at ${propertyAddress} is, as you may be aware, subject to a lease that is set to expire on ${endDate}.

Please review the following renewal options, as stipulated in your existing lease agreement.

● Semi-Annual Lease:

If you choose to switch to a semi-annual lease, please be advised that the monthly rent will increase by ${Number(rentIncrement)}. This option provides flexibility but comes with a higher monthly cost.

● One-Year Lease Renewal:

Opting for a one-year lease renewal will result in change of rent to ${Number(rent) + Number(rentIncrement)}. This fixed-term option offers stability and predictability for the upcoming year.

Please carefully consider the above-mentioned terms and inform us of your decision by ${responseDeadline}. Please contact the landlord at ${emergencyContactNumber} or via email ${ownerEmail} for any further queries.

Please be advised that all other terms of your original rental agreement remain in effect.

We value your tenancy and look forward to continuing our positive landlord-tenant relationship.

Regards,
ARPS Admin on behalf of ${ownerEmail}

This is an auto-generated email. Please do not reply to this email.

`;

  return draftMessage;
};

const generateRentReminder = (
  diffDays,
  upcommingDueDate,
  tenant,
  propertyDetails,
) => {
  const propertyRent =
    Number(propertyDetails?.rent || 0) +
    Number(propertyDetails?.additionalRent || 0);

  const subject = `Rent Reminder: Due in ${diffDays} day(s)`;
  const text = `
Hi ${tenant?.email}, 

This email serves as a reminder to let you know that your rent of $${propertyRent.toFixed(2)} is due on ${upcommingDueDate.format("MMMM D, YYYY")}.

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

const generateRentOverdueReminder = (
  diffDays,
  upcommingDueDate,
  tenant,
  propertyDetails,
) => {
  const propertyRent =
    Number(propertyDetails?.rent || 0) +
    Number(propertyDetails?.additionalRent || 0);

  const subject = `Rent Reminder: Overdue for ${Math.abs(diffDays)} day(s)`;
  const text = `
Hi ${tenant?.email}, 

This email serves as a reminder to let you know that your rent of $${propertyRent.toFixed(2)} was due on ${upcommingDueDate.format("MMMM D, YYYY")}. 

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
