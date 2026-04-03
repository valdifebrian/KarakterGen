import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { GenerationConfig } from '@/types/generation.types';
import { HiresFixConfig, DEFAULT_HIRES_CONFIG } from '@/services/workflow-builder';

// Default prompts matching user's working workflow (QWEN_PIXMANIA.json)
const DEFAULT_POSITIVE = `1girl, pixelart style, 16bit aesthetic, clean lines, wuxia armor, sharp edges, vibrant colors, full body character, A-pose, front view, solid green background, chroma key #00FF00, `;

const DEFAULT_NEGATIVE = `blurry, realistic, 3d render, photograph, gradient background, watermark, text, signature, lowres, bad anatomy, deformed, extra limbs, nsfw`;

interface GenerationState extends Omit<GenerationConfig, 'controlnetConfig' | 'referenceImage'> {
  isGenerating: boolean;
  hiresFix: HiresFixConfig;
  pixelArt: boolean;
  setPositivePrompt: (prompt: string) => void;
  setNegativePrompt: (prompt: string) => void;
  setWidth: (width: number) => void;
  setHeight: (height: number) => void;
  setSeed: (seed: number) => void;
  randomizeSeed: () => void;
  setSteps: (value: number) => void;
  setCfgScale: (value: number) => void;
  setSampler: (sampler: string) => void;
  setScheduler: (scheduler: string) => void;
  setDenoise: (value: number) => void;
  setModel: (model: string) => void;
  setBatchCount: (count: number) => void;
  setGenerationMode: (mode: 'text-to-image' | 'image-to-image') => void;
  setIsGenerating: (isGenerating: boolean) => void;
  setHiresFix: (config: Partial<HiresFixConfig>) => void;
  toggleHiresFix: () => void;
  setPixelArt: (enabled: boolean) => void;
  resetToDefaults: () => void;
}

const DEFAULTS = {
  positivePrompt: DEFAULT_POSITIVE,
  negativePrompt: DEFAULT_NEGATIVE,
  width: 1024,
  height: 1536,
  seed: -1,
  steps: 30,
  cfgScale: 5.5,
  sampler: 'euler_ancestral',
  scheduler: 'normal',
  denoise: 1.0,
  model: 'loxsMixPixmania_PixmaniaV30.safetensors',
  batchCount: 1,
  generationMode: 'text-to-image' as const,
  isGenerating: false,
  hiresFix: DEFAULT_HIRES_CONFIG,
  pixelArt: false,
};

export const useGenerationStore = create<GenerationState>()(
  persist(
    (set) => ({
      ...DEFAULTS,

      setPositivePrompt: (positivePrompt) => set({ positivePrompt }),
      setNegativePrompt: (negativePrompt) => set({ negativePrompt }),
      setWidth: (width) => set({ width }),
      setHeight: (height) => set({ height }),
      setSeed: (seed) => set({ seed }),
      randomizeSeed: () => set({ seed: Math.floor(Math.random() * 2147483647) }),
      setSteps: (steps) => set({ steps }),
      setCfgScale: (cfgScale) => set({ cfgScale }),
      setSampler: (sampler) => set({ sampler }),
      setScheduler: (scheduler) => set({ scheduler }),
      setDenoise: (denoise) => set({ denoise }),
      setModel: (model) => set({ model }),
  setBatchCount: (batchCount) => set({ batchCount: Math.min(4, Math.max(1, batchCount)) }),
      setGenerationMode: (generationMode) => set({ generationMode }),
      setIsGenerating: (isGenerating) => set({ isGenerating }),
      setHiresFix: (config) => set((state) => ({
        hiresFix: { ...state.hiresFix, ...config },
      })),
      toggleHiresFix: () => set((state) => ({
        hiresFix: { ...state.hiresFix, enabled: !state.hiresFix.enabled },
      })),
      setPixelArt: (pixelArt) => set({ pixelArt }),
      resetToDefaults: () => set(DEFAULTS),
    }),
    {
      name: 'generation-config',
      partialize: (state) => ({
        positivePrompt: state.positivePrompt,
        negativePrompt: state.negativePrompt,
        width: state.width,
        height: state.height,
        steps: state.steps,
        cfgScale: state.cfgScale,
        sampler: state.sampler,
        scheduler: state.scheduler,
        denoise: state.denoise,
        model: state.model,
        batchCount: state.batchCount,
        generationMode: state.generationMode,
        hiresFix: state.hiresFix,
        pixelArt: state.pixelArt,
      }),
    }
  )
);
