import { MailerSend, Sender } from "mailersend";

export const getSenderEmail = new Sender(process.env.MAILERSEND_FROM_EMAIL);

export const getEmailConfig = new MailerSend({
  apiKey: process.env.MAILERSEND_API_KEY,
});
