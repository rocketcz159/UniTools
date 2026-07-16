import { create } from "zustand";

export type NotificationLevel = "info" | "success" | "warning" | "error";

export interface AppNotification {
  id: string;
  level: NotificationLevel;
  title: string;
  message?: string;
  createdAt: number;
  read: boolean;
}

let n = 0;
const nextId = () => `ntf_${Date.now().toString(36)}_${(n++).toString(36)}`;

interface NotificationsState {
  items: AppNotification[];
  push: (input: Omit<AppNotification, "id" | "createdAt" | "read">) => void;
  markAllRead: () => void;
  remove: (id: string) => void;
  clear: () => void;
  unreadCount: () => number;
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  items: [],
  push: (input) =>
    set((s) => ({
      items: [
        { ...input, id: nextId(), createdAt: Date.now(), read: false },
        ...s.items,
      ].slice(0, 100),
    })),
  markAllRead: () =>
    set((s) => ({ items: s.items.map((i) => ({ ...i, read: true })) })),
  remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
  clear: () => set({ items: [] }),
  unreadCount: () => get().items.filter((i) => !i.read).length,
}));
