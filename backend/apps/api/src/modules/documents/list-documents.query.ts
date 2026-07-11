import { z } from 'zod';
import { DocumentStatusSchema, PageQuerySchema } from '@forge/contracts';

/** Standard page query plus an optional document status filter. */
export const ListDocumentsQuerySchema = PageQuerySchema.extend({
  status: DocumentStatusSchema.optional(),
});

export type ListDocumentsQuery = z.infer<typeof ListDocumentsQuerySchema>;
