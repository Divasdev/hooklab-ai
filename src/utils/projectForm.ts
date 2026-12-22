import { z } from 'zod';

import { platforms } from '../types/hooks';
import {
  contentTypes,
  projectLimits,
  type ProjectFields,
} from '../types/projects';

/** The same limits as the database, with messages for the form. */
const projectSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Give the project a name.')
    .max(projectLimits.title, 'Shorten the name.'),
  description: z
    .string()
    .trim()
    .max(projectLimits.description, 'Shorten the description.'),
  platform: z.enum(platforms),
  contentType: z.enum(contentTypes),
  originalIdea: z.string().trim().max(projectLimits.idea, 'Shorten the idea.'),
  notes: z.string().trim().max(projectLimits.notes, 'Shorten the notes.'),
});

export type FormErrors<T> = Partial<Record<keyof T, string>>;

/** One message per field, the first thing wrong with it. */
export const errorsOf = <T>(error: z.ZodError): FormErrors<T> => {
  const errors: FormErrors<T> = {};
  for (const { path, message } of error.issues) {
    errors[path[0] as keyof T] ??= message;
  }
  return errors;
};

export const checkProject = (
  fields: ProjectFields,
):
  | { ok: true; fields: ProjectFields }
  | { ok: false; errors: FormErrors<ProjectFields> } => {
  const checked = projectSchema.safeParse(fields);
  return checked.success
    ? { ok: true, fields: checked.data }
    : { ok: false, errors: errorsOf(checked.error) };
};
