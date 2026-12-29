import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { createLogger } from "./logger.js";

const logger = createLogger("ses-sender");
const ses = new SESv2Client({});

export interface SendEmailParams {
  from: string;
  to: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  configurationSetName: string;
  unsubscribeUrl: string;
  replyToAddress?: string;
  templateKey: string;
  sequenceId: string;
  listUnsubscribe?: boolean;
}

export async function sendEmail(params: SendEmailParams): Promise<string> {
  logger.debug("Sending email via SES", {
    email: params.to,
    subject: params.subject,
    templateKey: params.templateKey,
    sequenceId: params.sequenceId,
  });

  const emitListUnsubscribe = params.listUnsubscribe !== false && Boolean(params.unsubscribeUrl);

  const result = await ses.send(
    new SendEmailCommand({
      FromEmailAddress: params.from,
      Destination: { ToAddresses: [params.to] },
      ...(params.replyToAddress ? { ReplyToAddresses: [params.replyToAddress] } : {}),
      Content: {
        Simple: {
          Subject: { Data: params.subject, Charset: "UTF-8" },
          Body: {
            Html: { Data: params.htmlBody, Charset: "UTF-8" },
            ...(params.textBody ? { Text: { Data: params.textBody, Charset: "UTF-8" } } : {}),
          },
          Headers: [
            ...(emitListUnsubscribe
              ? [
                  {
                    Name: "List-Unsubscribe",
                    Value: `<${params.unsubscribeUrl}>`,
                  },
                  {
                    Name: "List-Unsubscribe-Post",
                    Value: "List-Unsubscribe=One-Click",
                  },
                ]
              : []),
            {
              Name: "X-Template-Key",
              Value: params.templateKey,
            },
            {
              Name: "X-Sequence-Id",
              Value: params.sequenceId,
            },
          ],
        },
      },
      ConfigurationSetName: params.configurationSetName,
      EmailTags: [
        { Name: "templateKey", Value: params.templateKey.replace(/\//g, "--") },
        { Name: "sequenceId", Value: params.sequenceId },
      ],
    }),
  );

  const messageId = result.MessageId ?? "unknown";
  logger.debug("SES send succeeded", {
    sesMessageId: messageId,
    email: params.to,
    templateKey: params.templateKey,
  });
  return messageId;
}
