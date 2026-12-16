import { isAxiosError } from 'axios';

export function getErrorMessage(error: unknown, fallback: string): string {
  const data = isAxiosError(error) ? error.response?.data : undefined;
  const message = Array.isArray(data?.errors) && data.errors.length ? data.errors : data?.message;
  if (Array.isArray(message)) {
    return message.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).join('\n') || fallback;
  }
  return typeof message === 'string' && message.trim() ? message : fallback;
}
