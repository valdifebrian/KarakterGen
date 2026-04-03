import { create } from 'zustand';

interface UIState {
  selectedAssetId: string | null;
  previewImage: string | null;
  isExportDialogOpen: boolean;
  previewZoom: number;
  activeTab: 'generation' | 'settings';
  setSelectedAssetId: (id: string | null) => void;
  setPreviewImage: (url: string | null) => void;
  setIsExportDialogOpen: (isOpen: boolean) => void;
  setPreviewZoom: (zoom: number) => void;
  setActiveTab: (tab: 'generation' | 'settings') => void;
}

export const useUIStore = create<UIState>()((set) => ({
  selectedAssetId: null,
  previewImage: null,
  isExportDialogOpen: false,
  previewZoom: 1,
  activeTab: 'generation',
  setSelectedAssetId: (selectedAssetId) => set({ selectedAssetId }),
  setPreviewImage: (previewImage) => set({ previewImage }),
  setIsExportDialogOpen: (isExportDialogOpen) => set({ isExportDialogOpen }),
  setPreviewZoom: (previewZoom) => set({ previewZoom }),
  setActiveTab: (activeTab) => set({ activeTab }),
}));
