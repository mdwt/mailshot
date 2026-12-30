import { z } from "zod";
import type { SequenceDefinition, SequenceStep } from "@mailshot/shared";

export const subscriberMappingSchema = z.object({
  email: z.string().min(1),
  firstName: z.string().min(1),
  attributes: z.string().optional(),
});

export const senderSchema = z.object({
  fromEmail: z.string().min(1, "From email is required."),
  fromName: z.string().min(1, "From name is required."),
  replyToEmail: z.string().optional(),
  captureReplies: z.boolean().optional(),
  forwardRepliesTo: z.string().optional(),
  listUnsubscribe: z.boolean().optional(),
});

export const sendVariantSchema = z.object({
  templateKey: z.string().min(1),
  subject: z.string(),
});

export const sequenceStepSchema: z.ZodType<SequenceStep> = z.lazy(() =>
  z.union([
    z.object({
      type: z.literal("send"),
      templateKey: z.string().min(1),
      subject: z.string(),
      variants: z.undefined().optional(),
    }),
    z.object({
      type: z.literal("send"),
      variants: z.array(sendVariantSchema).min(1),
      templateKey: z.undefined().optional(),
      subject: z.undefined().optional(),
    }),
    z.object({
      type: z.literal("wait"),
      days: z.number().nonnegative().optional(),
      hours: z.number().nonnegative().optional(),
      minutes: z.number().nonnegative().optional(),
    }),
    z.discriminatedUnion("check", [
      z.object({
        type: z.literal("condition"),
        check: z.literal("subscriber_field_exists"),
        field: z.string().min(1),
        value: z.undefined().optional(),
        templateKey: z.undefined().optional(),
        then: z.array(sequenceStepSchema),
        else: z.array(sequenceStepSchema).optional(),
      }),
      z.object({
        type: z.literal("condition"),
        check: z.literal("subscriber_field_equals"),
        field: z.string().min(1),
        value: z.string(),
        templateKey: z.undefined().optional(),
        then: z.array(sequenceStepSchema),
        else: z.array(sequenceStepSchema).optional(),
      }),
      z.object({
        type: z.literal("condition"),
        check: z.literal("has_been_sent"),
        templateKey: z.string().min(1),
        field: z.undefined().optional(),
        value: z.undefined().optional(),
        then: z.array(sequenceStepSchema),
        else: z.array(sequenceStepSchema).optional(),
      }),
    ]),
    z.object({
      type: z.literal("choice"),
      field: z.string(),
      branches: z.array(
        z.object({
          value: z.string(),
          steps: z.array(sequenceStepSchema),
        }),
      ),
      default: z.array(sequenceStepSchema).optional(),
    }),
  ]),
);

export const sequenceDefinitionSchema: z.ZodType<SequenceDefinition> = z.object({
  id: z.string().min(1),
  sender: senderSchema,
  transactional: z.boolean().optional(),
  trigger: z.object({
    detailType: z.string().min(1, "Trigger detailType is required."),
    subscriberMapping: subscriberMappingSchema,
  }),
  timeoutMinutes: z.number().positive(),
  steps: z.array(sequenceStepSchema),
  events: z
    .array(
      z.object({
        detailType: z.string().min(1),
        templateKey: z.string().min(1),
        subject: z.string(),
        subscriberMapping: subscriberMappingSchema.optional(),
      }),
    )
    .optional(),
  exitOn: z
    .array(
      z.object({
        detailType: z.string().min(1),
        subscriberMapping: subscriberMappingSchema.optional(),
      }),
    )
    .optional(),
});
