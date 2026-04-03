import { GenerationConfig, ControlNetConfig } from '@/types/generation.types';

// Node IDs matching ComfyUI workflow structure
const NODE = {
  // Base generation nodes
  CHECKPOINT: '1',
  LATENT: '2',
  CLIP_POSITIVE: '3',
  CLIP_NEGATIVE: '4',
  KSAMPLER_BASE: '5',
  VAE_DECODE_BASE: '6',
  
  // Hires Fix nodes
  UPSCALE_MODEL_LOADER: '7',
  IMAGE_UPSCALE: '8',
  VAE_ENCODE: '9',
  KSAMPLER_HIRES: '10',
  VAE_DECODE_FINAL: '11',
  SAVE_IMAGE: '12',
  
  // ControlNet nodes (optional)
  LOAD_REFERENCE: '20',
  CN_LOADER: '21',
  CN_APPLY: '22',
} as const;

// Base prompt template for Loxs Mix Pixmania - ensures full-body character sprites
const BASE_PROMPT =
  '1girl, pixelart style, 16bit aesthetic, clean lines, sharp edges, vibrant colors, full body character, A-pose, front view, solid green background, chroma key #00FF00, ';

// Default negative prompt
const DEFAULT_NEGATIVE =
  'blurry, realistic, 3d render, photograph, gradient background, watermark, text, signature, lowres, bad anatomy, deformed, extra limbs, nsfw';

export interface HiresFixConfig {
  enabled: boolean;
  upscaleModel: string;
  upscaleBy: number;
  hiresSteps: number;
  hiresDenoise: number;
  hiresCfgScale: number;
  hiresSampler: string;
  hiresScheduler: string;
}

const DEFAULT_HIRES_CONFIG: HiresFixConfig = {
  enabled: true,
  upscaleModel: '4x_foolhardy_Remacri.pth',
  upscaleBy: 1.5,
  hiresSteps: 23,
  hiresDenoise: 0.35,
  hiresCfgScale: 5.5,
  hiresSampler: 'euler_ancestral',
  hiresScheduler: 'normal',
};

/**
 * Build Text-to-Image workflow with Hires Fix (Remacri upscaler)
 * 
 * Pipeline:
 * 1. CheckpointLoader → Load Loxs Mix Pixmania model
 * 2. EmptyLatentImage → Create latent at base resolution
 * 3. CLIPTextEncode (positive) → Base prompt + user prompt
 * 4. CLIPTextEncode (negative) → Negative prompt
 * 5. KSampler (base) → First pass generation
 * 6. VAEDecode → Decode to image
 * 7. UpscaleModelLoader → Load Remacri upscaler
 * 8. ImageUpscaleWithModel → Upscale image by 1.5x
 * 9. VAEEncode → Re-encode to latent
 * 10. KSampler (hires) → Second pass with low denoise for detail
 * 11. VAEDecode → Final decode
 * 12. SaveImage → Output
 */
export function buildT2IWorkflow(
  config: GenerationConfig,
  hiresConfig: HiresFixConfig = DEFAULT_HIRES_CONFIG
): Record<string, unknown> {
  const seed = config.seed === -1
    ? Math.floor(Math.random() * 2147483647)
    : config.seed;

  const hiresSeed = seed; // Use same seed for consistency

  // Base generation workflow
  const workflow: Record<string, unknown> = {
    // Node 1: Load Checkpoint
    [NODE.CHECKPOINT]: {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: config.model || 'loxsMixPixmania_PixmaniaV30.safetensors' },
    },
    // Node 2: Empty Latent Image (base resolution)
    [NODE.LATENT]: {
      class_type: 'EmptyLatentImage',
      inputs: { width: config.width, height: config.height, batch_size: config.batchCount || 1 },
    },
    // Node 3: Positive Prompt
    [NODE.CLIP_POSITIVE]: {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: `${BASE_PROMPT}${config.positivePrompt}`,
        clip: [NODE.CHECKPOINT, 1],
      },
    },
    // Node 4: Negative Prompt
    [NODE.CLIP_NEGATIVE]: {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: config.negativePrompt || DEFAULT_NEGATIVE,
        clip: [NODE.CHECKPOINT, 1],
      },
    },
    // Node 5: KSampler (Base Pass)
    [NODE.KSAMPLER_BASE]: {
      class_type: 'KSampler',
      inputs: {
        model: [NODE.CHECKPOINT, 0],
        positive: [NODE.CLIP_POSITIVE, 0],
        negative: [NODE.CLIP_NEGATIVE, 0],
        latent_image: [NODE.LATENT, 0],
        seed,
        steps: config.steps || 30,
        cfg: config.cfgScale || 5.5,
        sampler_name: config.sampler || 'euler_ancestral',
        scheduler: config.scheduler || 'normal',
        denoise: 1.0,
      },
    },
  };

  if (hiresConfig.enabled) {
    // Hires Fix pipeline
    workflow[NODE.VAE_DECODE_BASE] = {
      class_type: 'VAEDecode',
      inputs: { samples: [NODE.KSAMPLER_BASE, 0], vae: [NODE.CHECKPOINT, 2] },
    };

    workflow[NODE.UPSCALE_MODEL_LOADER] = {
      class_type: 'UpscaleModelLoader',
      inputs: { model_name: hiresConfig.upscaleModel },
    };

    workflow[NODE.IMAGE_UPSCALE] = {
      class_type: 'ImageUpscaleWithModel',
      inputs: {
        upscale_model: [NODE.UPSCALE_MODEL_LOADER, 0],
        image: [NODE.VAE_DECODE_BASE, 0],
      },
    };

    workflow[NODE.VAE_ENCODE] = {
      class_type: 'VAEEncode',
      inputs: { pixels: [NODE.IMAGE_UPSCALE, 0], vae: [NODE.CHECKPOINT, 2] },
    };

    workflow[NODE.KSAMPLER_HIRES] = {
      class_type: 'KSampler',
      inputs: {
        model: [NODE.CHECKPOINT, 0],
        positive: [NODE.CLIP_POSITIVE, 0],
        negative: [NODE.CLIP_NEGATIVE, 0],
        latent_image: [NODE.VAE_ENCODE, 0],
        seed: hiresSeed,
        steps: hiresConfig.hiresSteps || 20,
        cfg: hiresConfig.hiresCfgScale || 5.5,
        sampler_name: hiresConfig.hiresSampler || 'euler_ancestral',
        scheduler: hiresConfig.hiresScheduler || 'normal',
        denoise: hiresConfig.hiresDenoise || 0.5,
      },
    };

    workflow[NODE.VAE_DECODE_FINAL] = {
      class_type: 'VAEDecode',
      inputs: { samples: [NODE.KSAMPLER_HIRES, 0], vae: [NODE.CHECKPOINT, 2] },
    };

    workflow[NODE.SAVE_IMAGE] = {
      class_type: 'SaveImage',
      inputs: { images: [NODE.VAE_DECODE_FINAL, 0], filename_prefix: 'pixmania_sprite_hires_' },
    };
  } else {
    // Simple pass-through without Hires Fix
    workflow[NODE.VAE_DECODE_BASE] = {
      class_type: 'VAEDecode',
      inputs: { samples: [NODE.KSAMPLER_BASE, 0], vae: [NODE.CHECKPOINT, 2] },
    };

    workflow[NODE.SAVE_IMAGE] = {
      class_type: 'SaveImage',
      inputs: { images: [NODE.VAE_DECODE_BASE, 0], filename_prefix: 'pixmania_sprite_base_' },
    };
  }

  return workflow;
}

/**
 * Build ControlNet + Hires Fix workflow
 * Adds ControlNet conditioning to the base pass
 */
export function buildControlNetWorkflow(
  config: GenerationConfig,
  cnConfig: ControlNetConfig,
  referenceFilename: string,
  hiresConfig: HiresFixConfig = DEFAULT_HIRES_CONFIG
): Record<string, unknown> {
  const baseWorkflow = buildT2IWorkflow(config, hiresConfig);

  // Add ControlNet nodes
  const workflow = {
    ...baseWorkflow,
    [NODE.LOAD_REFERENCE]: {
      class_type: 'LoadImage',
      inputs: { image: referenceFilename },
    },
    [NODE.CN_LOADER]: {
      class_type: 'ControlNetLoader',
      inputs: { control_net_name: cnConfig.model },
    },
    [NODE.CN_APPLY]: {
      class_type: 'ControlNetApplyAdvanced',
      inputs: {
        positive: [NODE.CLIP_POSITIVE, 0],
        negative: [NODE.CLIP_NEGATIVE, 0],
        control_net: [NODE.CN_LOADER, 0],
        image: [NODE.LOAD_REFERENCE, 0],
        strength: cnConfig.weight,
        start_percent: cnConfig.startPercent,
        end_percent: cnConfig.endPercent,
      },
    },
  };

  // Redirect KSampler inputs to use ControlNet outputs
  const workflowAny = workflow as Record<string, unknown>;
  const ksamplerBaseNode = workflowAny[NODE.KSAMPLER_BASE] as Record<string, unknown> | undefined;
  if (ksamplerBaseNode) {
    const inputs = ksamplerBaseNode.inputs as Record<string, unknown>;
    if (inputs) {
      inputs.positive = [NODE.CN_APPLY, 0];
      inputs.negative = [NODE.CN_APPLY, 1];
    }
  }

  // Also update Hires KSampler if exists
  if (hiresConfig.enabled) {
    const ksamplerHiresNode = workflowAny[NODE.KSAMPLER_HIRES] as Record<string, unknown> | undefined;
    if (ksamplerHiresNode) {
      const inputs = ksamplerHiresNode.inputs as Record<string, unknown>;
      if (inputs) {
        inputs.positive = [NODE.CN_APPLY, 0];
        inputs.negative = [NODE.CN_APPLY, 1];
      }
    }
  }

  return workflow;
}

/**
 * Upload reference image to ComfyUI input folder
 */
export async function uploadReferenceImage(
  imageBlob: Blob,
  baseUrl: string = 'http://localhost:8188'
): Promise<string> {
  const formData = new FormData();
  formData.append('image', imageBlob, 'reference.png');
  formData.append('type', 'input');
  formData.append('overwrite', 'true');

  const response = await fetch(`${baseUrl}/upload/image`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) throw new Error('Failed to upload reference image');

  const result = await response.json();
  return result.name;
}

/**
 * Get list of available upscaler models from ComfyUI
 */
export async function getAvailableUpscaleModels(
  baseUrl: string = 'http://localhost:8188'
): Promise<string[]> {
  try {
    const response = await fetch(`${baseUrl}/object_info/UpscaleModelLoader`);
    const data = await response.json();
    return data.UpscaleModelLoader.input.required.model_name[0] || [];
  } catch {
    // Fallback to common models
    return [
      '4x-UltraSharp.pth',
      '4x_NMKD-Superscale-SP_178000_G.pth',
      'Remacri.pth',
      'RealESRGAN_x4plus.pth',
      'RealESRGAN_x4plus_anime_6B.pth',
    ];
  }
}

export { DEFAULT_HIRES_CONFIG };
