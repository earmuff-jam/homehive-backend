/**
 * File : 0028_AddressOnetimePayment.js
 *
 * This file is used to allow the users to create one time payment from
 * the property owner to the tenant.
 *
 * Must have feature flags enabled
 */
import { Constants, STRIPE_ONETIME_PAYMENT_TYPE } from "./utils/constants";
import { getStripeConfig } from "./utils/getStripeConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { processEmailSvc } from "./utils/processEmailSvc";
import { validateRequest } from "./utils/validateRequest";

const stripe = getStripeConfig();

const populateEmailMsg = (cost, link) => {
  if (!cost || !link) {
    console.debug(Constants.MissingRequiredFields);
    return {
      subject: "",
      text: "",
    };
  }

  const draftText = `
  Hi there,
  
  Attached is your notification of one time charge for ${cost}. 
  
  Please ensure that all information is valid and correct.

  One time cost: $${cost}
  Payment Link: ${link}

  Please note that some transaction take couple of days to process fully.

  Thank you,
  Earmuffjam LLC

  This is an auto-generated email. Please do not reply to this email.
  `;

  return {
    subject: "One time payment request",
    text: draftText,
  };
};

export const handler = async (event) => {
  const isValidRequest = validateRequest(event.headers["x-api-key"]);
  if (!isValidRequest) {
    console.debug(Constants.MethodNotAuthorized);
    return {
      statusCode: 401,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ error: Constants.MethodNotAuthorized }),
    };
  }

  if (event.httpMethod !== "POST") {
    console.debug(Constants.MethodNotAllowed);
    return {
      statusCode: 405,
      headers: populateCorsHeaders(),
      body: JSON.stringify({ error: Constants.MethodNotAllowed }),
    };
  }

  try {
    const {
      propertyId,
      propertyOwnerId,
      stripeOwnerAccountId,
      paymentMethod,
      rentAmount,
      rentMonth,
      status,
      tenantEmail,
      tenantId,
      note,
      createdBy,
      createdOn,
    } = JSON.parse(event.body);

    if (
      !propertyId ||
      !propertyOwnerId ||
      !rentAmount ||
      !rentMonth ||
      !status ||
      !tenantEmail ||
      !tenantId ||
      !note ||
      !paymentMethod ||
      !createdBy ||
      !createdOn ||
      !stripeOwnerAccountId
    ) {
      console.debug(Constants.MissingRequiredFields);
      return {
        statusCode: 401,
        headers: populateCorsHeaders(),
        body: JSON.stringify({ error: Constants.MissingRequiredFields }),
      };
    }

    console.debug(
      Constants.StripeOneTimePaymentAllowedMethodMsg,
      paymentMethod,
    );

    // creates a session to send charge to the tenant
    // the tenant opens email and pays the amount
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: tenantEmail,
      payment_method_types: [paymentMethod],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "One Time Charge",
              description: note,
            },
            unit_amount: Math.round(Number(rentAmount) * 100),
          },
          quantity: 1,
        },
      ],
      success_url:
        process.env.BASE_SERVICE_URL +
        "/rent/rental?success=1" +
        "&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: process.env.BASE_SERVICE_URL + "/rent/rental?refresh=1",
      metadata: {
        customer_email: tenantEmail,
        tenantId,
        propertyId,
        propertyOwnerId,
        rentMonth,
        createdBy,
        rentAmount,
        note: note, // description of charge
        customEventType: STRIPE_ONETIME_PAYMENT_TYPE,
      },
      payment_intent_data: {
        transfer_data: {
          // transfer payment to correct owner
          destination: stripeOwnerAccountId,
        },
      },
    });

    console.debug(Constants.StripeOneTimePaymentMsgSuccess);

    if (session?.url) {
      const { subject, text } = populateEmailMsg(rentAmount, session.url);

      await processEmailSvc({
        toEmail: tenantEmail,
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
      body: JSON.stringify({ code: 200, message: "Ok" }),
    };
  } catch (err) {
    console.debug(Constants.FailedToCreateOnetimePaymentSession, err);
    return {
      statusCode: 500,
      headers: {
        ...populateCorsHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ error: err.message }),
    };
  }
};
