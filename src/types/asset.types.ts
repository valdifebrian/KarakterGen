export interface Asset {
  id: string;
  name: string;
  slug: string;
  thumbnail: Blob | null;
  image: Blob | null;
  imageWidth: number;
  imageHeight: number;
  fileSizeBytes: number;
  positivePrompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  seed: number;
  cfgScale: number;
  steps: number;
  sampler: string;
  scheduler: string;
  denoise: number;
  model: string;
  vae: string;
  generationMode: 'text-to-image' | 'image-to-image';
  controlnetConfig: ControlNetConfig | null;
  referenceImage: Blob | null;
  version: number;
  parentAssetId: string | null;
  tags: string[];
  folder: string;
  isFavorite: boolean;
  rating: number;
  comfyuiPromptId: string;
  comfyuiOutputFilename: string;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, unknown>;
}

export interface ControlNetConfig {
  preprocessor: string;
  model: string;
  weight: number;
  startPercent: number;
  endPercent: number;
  resolution: number;
}

export type AssetFilter = 'all' | 'favorites' | 'text-to-image' | 'image-to-image';