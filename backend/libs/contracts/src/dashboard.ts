import { z } from 'zod';
import { ConversationSchema } from './conversations';

export const RunsByDayEntrySchema = z.object({
  /** Calendar date in YYYY-MM-DD. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  runs: z.number().int(),
});
export type RunsByDayEntry = z.infer<typeof RunsByDayEntrySchema>;

export const DashboardStatsSchema = z.object({
  agents: z.number().int(),
  conversations: z.number().int(),
  documentsReady: z.number().int(),
  messagesToday: z.number().int(),
  /** Exactly 30 entries, one per day, oldest first, zero-filled for empty days. */
  runsByDay: z.array(RunsByDayEntrySchema).length(30),
  recentConversations: z.array(ConversationSchema),
});
export type DashboardStats = z.infer<typeof DashboardStatsSchema>;
