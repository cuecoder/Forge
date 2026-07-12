import { z } from 'zod';
import { WidgetPositionSchema } from './agents';
import { zUuid } from './common';

/**
 * Public widget endpoints authenticate with the agent's public token, which
 * travels either as an `Authorization: Bearer pub_...` header or as a
 * `?token=pub_...` query parameter (for EventSource clients that cannot set
 * headers). No tenant credentials are ever exposed to the widget.
 */
export const PublicWidgetConfigResponseSchema = z.object({
  agentName: z.string(),
  title: z.string().nullable(),
  welcomeMessage: z.string().nullable(),
  inputPlaceholder: z.string().nullable(),
  primaryColor: z.string().nullable(),
  position: WidgetPositionSchema,
});
export type PublicWidgetConfigResponse = z.infer<
  typeof PublicWidgetConfigResponseSchema
>;

export const PublicChatRequestSchema = z.object({
  /** Omit to start a new conversation. */
  conversationId: zUuid.optional(),
  message: z.string().min(1).max(4000),
});
export type PublicChatRequest = z.infer<typeof PublicChatRequestSchema>;
