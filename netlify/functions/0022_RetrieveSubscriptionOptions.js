/**
 * File : 0022_RetrieveSubscriptionOptions.js
 *
 * This file is used to retrieve subscription options for RentApp
 *
 * Must have feature flags enabled for this feature.
 */
import { APP_SUBSCRIPTION_TYPES, Constants } from "./utils/constants";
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
    console.debug(Constants.SubscriptionListInit);
    const prices = await stripe.prices.list({
      active: true,
      type: "recurring",
      expand: ["data.product"],
    });

    const plans = prices.data
      .filter(
        (price) =>
          price.product.active &&
          Object.values(APP_SUBSCRIPTION_TYPES.Monthly).includes(
            price.product.name,
          ),
      )
      .map((price) => ({
        productId: price.product.id,
        productName: price.product.name,
        description: price.product.description,
        priceId: price.id,
        amount: price.unit_amount,
        currency: price.currency,
        interval: price.recurring.interval,
      }));

    return {
      statusCode: 200,
      body: JSON.stringify(plans),
    };
  } catch (err) {
    console.debug(Constants.SubscriptionListError, err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
