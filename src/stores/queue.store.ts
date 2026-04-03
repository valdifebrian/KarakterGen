import { create } from 'zustand';
import { QueueItem } from '@/types/queue.types';

interface QueueState {
  items: QueueItem[];
  currentJobId: string | null;
  isProcessing: boolean;
  addItem: (item: QueueItem) => void;
  updateItem: (id: string, updates: Partial<QueueItem>) => void;
  removeItem: (id: string) => void;
  setCurrentJobId: (id: string | null) => void;
  setIsProcessing: (isProcessing: boolean) => void;
  clearCompleted: () => void;
}

export const useQueueStore = create<QueueState>()((set) => ({
  items: [],
  currentJobId: null,
  isProcessing: false,
  addItem: (item) => set((state) => ({ items: [...state.items, item] })),
  updateItem: (id, updates) => set((state) => ({
    items: state.items.map((item) =>
      item.id === id ? { ...item, ...updates } : item
    ),
  })),
  removeItem: (id) => set((state) => ({
    items: state.items.filter((item) => item.id !== id),
  })),
  setCurrentJobId: (currentJobId) => set({ currentJobId }),
  setIsProcessing: (isProcessing) => set({ isProcessing }),
  clearCompleted: () => set((state) => ({
    items: state.items.filter((item) => item.status !== 'completed'),
  })),
}));