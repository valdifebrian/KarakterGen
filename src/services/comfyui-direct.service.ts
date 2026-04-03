/**
 * Direct ComfyUI Service
 * 
 * Connects to ComfyUI via Next.js API proxy for browser-based interaction
 */

const PROXY = '/api/comfyui';

export interface GenerationConfig {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  sampler: string;
  scheduler: string;
  seed: number;
  denoise: number;
  model: string;
  pixelArt?: boolean;
  batchCount?: number;
}

class ComfyUIDirectService {
  private clientId: string;

  constructor() {
    this.clientId = 'karaktergen-' + Date.now();
  }

  /**
   * Get available checkpoints
   */
  async getCheckpoints(): Promise<string[]> {
    try {
      const response = await fetch(`${PROXY}/object_info/CheckpointLoaderSimple`);
      const data = await response.json();
      return data.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || [];
    } catch (error) {
      console.error('Failed to get checkpoints:', error);
      return [];
    }
  }

  /**
   * Build the workflow JSON for image generation
   */
  private buildWorkflow(config: GenerationConfig): Record<string, unknown> {
    const seed = config.seed === -1 ? Math.floor(Math.random() * 2147483647) : config.seed;

    // Build quality/style tags based on pixelArt setting
    const styleTags = config.pixelArt
      ? '(pixel art, masterwork, masterpiece, best quality:1.3), (pixelated, retro game style, 16-bit art:1.2)'
      : '(masterwork, masterpiece, best quality, ultra-detailed:1.3)';

    const colorTags = config.pixelArt
      ? '(vibrant colors, colorful, full color:1.4), (detailed pixel art, clean pixels, sharp focus:1.2)'
      : '(vibrant colors, colorful, full color, rich colors:1.4), (detailed, high detail, very aesthetic, best lighting, detailed illustration:1.2)';

    // Wrap prompts with quality and style tags for clean game asset output
    const wrappedPositive = [
      styleTags,
      '(full body, head to toe, complete character, feet visible, standing pose:1.4)',
      '(game sprite, 2D character art, cel shaded, colored:1.3)',
      '(single character, one character only, solo:1.5)',
      config.prompt,
      colorTags,
      '(solid green background, chroma key green, #00FF00 background:1.4), clean colors, vibrant, sharp focus, high resolution',
    ].join(', ');

    const wrappedNegative = [
      '(worst quality, low quality:1.4)',
      '(cropped, cut off, partial body, head only, no legs, cut off at waist:1.5)',
      '(extra limbs, extra arms, extra legs, fused limbs, bad anatomy, bad proportions:1.4)',
      '(blurry, out of focus, depth of field:1.2)',
      '(text, watermark, signature, logo:1.3)',
      '(complex background, scenery, landscape, gradient background:1.3)',
      '(grayscale, monochrome, black and white, sketch, lineart only, pencil drawing:1.5)',
      '(multiple characters, chibi, mini character, small character, extra characters:1.5)',
      '(faded colors, dull colors, muted colors:1.3)',
      config.negativePrompt,
    ].join(', ');

    return {
      "1": {
        "inputs": {
          "ckpt_name": config.model
        },
        "class_type": "CheckpointLoaderSimple"
      },
      "2": {
        "inputs": {
          "text": wrappedPositive,
          "clip": ["1", 1]
        },
        "class_type": "CLIPTextEncode"
      },
      "3": {
        "inputs": {
          "text": wrappedNegative,
          "clip": ["1", 1]
        },
        "class_type": "CLIPTextEncode"
      },
      "4": {
        "inputs": {
          "width": config.width,
          "height": config.height,
          "batch_size": config.batchCount || 1
        },
        "class_type": "EmptyLatentImage"
      },
      "5": {
        "inputs": {
          "seed": seed,
          "steps": config.steps,
          "cfg": config.cfgScale,
          "sampler_name": config.sampler,
          "scheduler": config.scheduler,
          "denoise": config.denoise,
          "model": ["1", 0],
          "positive": ["2", 0],
          "negative": ["3", 0],
          "latent_image": ["4", 0],
          "disable_pbar": true
        },
        "class_type": "KSampler"
      },
      "6": {
        "inputs": {
          "samples": ["5", 0],
          "vae": ["1", 2]
        },
        "class_type": "VAEDecode"
      },
      "7": {
        "inputs": {
          "filename_prefix": "CharacterGen",
          "images": ["6", 0]
        },
        "class_type": "SaveImage"
      }
    };
  }

  /**
   * Queue a prompt for generation
   */
  async queuePrompt(workflow: Record<string, unknown>): Promise<{ prompt_id: string }> {
    const response = await fetch(`${PROXY}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: workflow,
        client_id: this.clientId,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to queue prompt: ${response.status} - ${errorText}`);
    }

    return response.json();
  }

  /**
   * Fetch a generated image by filename
   */
  async getImage(filename: string, subfolder: string = '', type: string = 'output'): Promise<Blob> {
    const params = new URLSearchParams({ filename, subfolder, type });
    const response = await fetch(`${PROXY}/view?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.statusText}`);
    }

    return response.blob();
  }

  /**
   * Check if a prompt is still executing (via history API)
   */
  async isPromptRunning(promptId: string): Promise<{ running: boolean; completed: boolean; error: string | null; image?: { filename: string; subfolder: string; type: string } }> {
    try {
      // Get history to check completion
      const response = await fetch(`${PROXY}/history/${promptId}`);
      const history = await response.json();
      
      if (history[promptId]) {
        const entry = history[promptId];
        const status = entry.status as { status_str: string; completed: boolean; messages: Array<[string, Record<string, unknown>]> };
        
        // Always check for outputs first - ComfyUI may mark errors for cosmetic issues
        // like unicode progress bars but the image may have been saved successfully
        const outputs = entry.outputs as Record<string, { images?: Array<{ filename: string; subfolder: string; type: string }> }>;
        const saveNode = outputs['7'];
        if (saveNode?.images && saveNode.images.length > 0) {
          return { running: false, completed: true, error: null, image: saveNode.images[0] };
        }
        
        // If no outputs and status is error, report the error
        if (status.status_str === 'error') {
          const errorMsg = status.messages?.find(m => m[0] === 'execution_error')?.[1];
          // Filter out cosmetic encoding errors (charmap/unicode progress bar issues)
          const errMsg = (errorMsg as Record<string, unknown>)?.exception_message as string || '';
          if (!errMsg.includes('charmap') && !errMsg.includes('codec')) {
            return { running: false, completed: true, error: errMsg || 'Unknown error' };
          }
          // If it's a charmap error, generation likely succeeded - continue polling
        }
        
        if (status.completed) {
          if (saveNode?.images && saveNode.images.length > 0) {
            return { running: false, completed: true, error: null, image: saveNode.images[0] };
          }
        }
      }

      // Check if still in queue
      const queueResponse = await fetch(`${PROXY}/queue`);
      const queue = await queueResponse.json();
      
      const stillInQueue = queue.queue_running?.some((item: string[]) => item[1] === promptId) ||
                           queue.queue_pending?.some((item: string[]) => item[1] === promptId);

      if (stillInQueue) {
        return { running: true, completed: false, error: null };
      }

      // If not in history and not in queue, it might be running
      return { running: !history[promptId]?.status?.completed, completed: false, error: null };
    } catch (error) {
      console.error('Failed to check prompt status:', error);
      return { running: true, completed: false, error: null };
    }
  }

  /**
   * Generate an image using ComfyUI
   */
  async generateImage(
    config: GenerationConfig,
    onProgress?: (progress: number) => void
  ): Promise<{ blob: Blob; width: number; height: number }> {
    // Build workflow
    const workflow = this.buildWorkflow(config);

    // Queue the generation
    const result = await this.queuePrompt(workflow);
    const promptId = result.prompt_id;

    onProgress?.(20);

    // Poll for completion
    const startTime = Date.now();
    let imageInfo: unknown = null;

    while (Date.now() - startTime < 180000) { // 3 minute timeout
      await new Promise(resolve => setTimeout(resolve, 2000));

      const status = await this.isPromptRunning(promptId);

      if (status.completed && status.image) {
        imageInfo = (status as unknown as Record<string, unknown>).image;
        onProgress?.(80);
        break;
      }

      if (status.error) {
        // Skip cosmetic charmap encoding errors
        if (!status.error.includes('charmap') && !status.error.includes('codec')) {
          throw new Error(`Generation failed: ${status.error}`);
        }
      }

      // Progress estimation based on elapsed time
      const elapsed = Date.now() - startTime;
      const estimatedProgress = Math.min(60, 20 + (elapsed / 180000) * 40);
      onProgress?.(estimatedProgress);
    }

    if (!imageInfo) {
      throw new Error('Generation timed out');
    }

    const image = imageInfo as { filename: string; subfolder?: string; type?: string };

    // Fetch the generated image
    const blob = await this.getImage(image.filename, image.subfolder || '', image.type || 'output');

    return { blob, width: config.width, height: config.height };
  }
}

export const comfyuiDirectService = new ComfyUIDirectService();