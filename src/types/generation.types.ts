import type { ControlNetConfig } from './asset.types';

export type { ControlNetConfig };

export interface GenerationConfig {
  positivePrompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  seed: number;
  steps: number;
  cfgScale: number;
  sampler: string;
  scheduler: string;
  denoise: number;
  model: string;
  batchCount: number;
  generationMode: 'text-to-image' | 'image-to-image';
  controlnetConfig: ControlNetConfig | null;
  referenceImage: Blob | null;
}

export interface GenerationPreset {
  id: string;
  name: string;
  description: string;
  positivePrompt: string;
  negativePrompt: string;
  parameters: {
    width: number;
    height: number;
    steps: number;
    cfgScale: number;
    sampler: string;
    scheduler: string;
    batchCount: number;
  };
  isSystem: boolean;
  createdAt: string;
}
