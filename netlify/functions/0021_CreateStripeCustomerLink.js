/**
 * File : 0021_CreateStripeCustomerLink.js
 *
 * This file is used to create stripe customer link for RentApp product. This function allows customers to subscribe with the RentApp product. Subscribers select the price identifer and stripe handles the rest for us.
 *
 */
import { Constants, RENT_SETTINGS_BASE_URI } from "./utils/constants";
import { getStripeConfig } from "./utils/getStripeConfig";
import { populateCorsHeaders } from "./utils/populateCorsHeaders";
import { validateRequest } from "./utils/validateRequest";

const stripe = getStripeConfig();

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
      email,
      userId,
      productName,
      productCost,
      productPriceId,
      productInterval,
      stripeCustomerId = "",
    } = JSON.parse(event.body);

    if (!email || !userId || !productName || !productCost || !productPriceId) {
      console.debug(Constants.MissingRequiredFields);
      return {
        statusCode: 400,
        body: JSON.stringify({ error: Constants.MissingRequiredFields }),
      };
    }

    let customerId = stripeCustomerId;

    if (!customerId) {
      console.debug(Constants.StripeCreateCustomerLinkIdFailed);
      if (!email) {
        console.debug(Constants.StripeCreateCustomerLinkMissingEmail);
        return {
          statusCode: 400,
          body: JSON.stringify({
            error: Constants.StripeCreateCustomerLinkMissingEmail,
          }),
        };
      }

      const customer = await stripe.customers.create({
        email,
      });

      customerId = customer.id;
      console.debug(Constants.StripeCreateCustomerLinkIdSuccess, customerId);
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      payment_method_types: ["card", "us_bank_account"],
      line_items: [
        {
          price: productPriceId,
          quantity: 1,
        },
      ],
      success_url:
        process.env.BASE_SERVICE_URL + RENT_SETTINGS_BASE_URI.Success,
      cancel_url: process.env.BASE_SERVICE_URL + RENT_SETTINGS_BASE_URI.Refresh,
      metadata: {
        customer_email: email, // customer_email for stripe metadata
        userId,
        productName,
        productCost,
        productPriceId,
        productInterval: productInterval,
      },
    });

    console.debug(Constants.StripeCreateCustomerLinkSession);
    return {
      statusCode: 200,
      body: JSON.stringify({
        url: session.url,
      }),
    };
  } catch (err) {
    console.debug(Constants.StripeCreateCustomerLinkFailed, err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
