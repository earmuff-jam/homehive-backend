const isDevEnv = process.env.DEV_ENV === "true";
const IntegrationApiKey = process.env.INTEGRATION_KEY;

export const validateRequest = (apiKey = "") => {
  if (isDevEnv) return true;
  if (!isDevEnv && apiKey === IntegrationApiKey) return true;
  return false;
};
