/** Short messages about something that already happened, shown by <Toaster>. */
export interface Toast {
  id: number;
  message: string;
  tone: 'done' | 'problem';
  action?: { label: string; run: () => void };
}

let toasts: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: readonly Toast[]): void => {
  toasts = next;
  listeners.forEach((listener) => listener());
};

export const getToasts = (): readonly Toast[] => toasts;
export const subscribeToasts = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const dismissToast = (id: number): void =>
  set(toasts.filter((toast) => toast.id !== id));

export const clearToasts = (): void => set([]);

export const showToast = (
  message: string,
  options: Partial<Pick<Toast, 'tone' | 'action'>> = {},
): number => {
  const toast: Toast = { id: nextId, message, tone: 'done', ...options };
  nextId += 1;
  // The same message twice in a row is one message.
  set([...toasts.filter((item) => item.message !== message), toast].slice(-3));
  return toast.id;
};
