/**
 * Direct ComfyUI Service
 * 
 * Uses the user's working workflow template: workflow/QWEN_PIXMANIA.json
 */

const PROXY = '/api/comfyui';

// Base workflow template from user's working workflow
const BASE_WORKFLOW = {
  "1": {
    "inputs": { "ckpt_name": "loxsMixPixmania_PixmaniaV30.safetensors" },
    "class_type": "CheckpointLoaderSimple",
    "_meta": { "title": "Load Checkpoint" }
  },
  "2": {
    "inputs": { "width": 1024, "height": 1536, "batch_size": 1 },
    "class_type": "EmptyLatentImage",
    "_meta": { "title": "Empty Latent Image" }
  },
  "3": {
    "inputs": { "text": "", "clip": ["1", 1] },
    "class_type": "CLIPTextEncode",
    "_meta": { "title": "CLIP Text Encode (Prompt)" }
  },
  "4": {
    "inputs": {
      "text": "blurry, realistic, 3d render, photograph, gradient background, watermark, text, signature, lowres, bad anatomy, deformed, extra limbs, nsfw",
      "clip": ["1", 1]
    },
    "class_type": "CLIPTextEncode",
    "_meta": { "title": "CLIP Text Encode (Prompt)" }
  },
  "5": {
    "inputs": {
      "seed": 0, "steps": 30, "cfg": 7, "sampler_name": "euler_ancestral",
      "scheduler": "normal", "denoise": 1,
      "model": ["1", 0], "positive": ["3", 0], "negative": ["4", 0], "latent_image": ["2", 0]
    },
    "class_type": "KSampler",
    "_meta": { "title": "KSampler" }
  },
  "6": {
    "inputs": { "samples": ["5", 0], "vae": ["1", 2] },
    "class_type": "VAEDecode",
    "_meta": { "title": "VAE Decode" }
  },
  "7": {
    "inputs": { "filename_prefix": "pixmania_sprite_base_", "images": ["6", 0] },
    "class_type": "SaveImage",
    "_meta": { "title": "Save Image" }
  },
  "8": {
    "inputs": { "model_name": "4x_foolhardy_Remacri.pth" },
    "class_type": "UpscaleModelLoader",
    "_meta": { "title": "Load Upscale Model" }
  },
  "9": {
    "inputs": { "upscale_model": ["8", 0], "image": ["6", 0] },
    "class_type": "ImageUpscaleWithModel",
    "_meta": { "title": "Upscale Image (using Model)" }
  },
  "10": {
    "inputs": {
      "upscale_method": "nearest-exact", "width": 1536, "height": 2304,
      "crop": "disabled", "image": ["9", 0]
    },
    "class_type": "ImageScale",
    "_meta": { "title": "Upscale Image" }
  },
  "11": {
    "inputs": { "pixels": ["10", 0], "vae": ["1", 2] },
    "class_type": "VAEEncode",
    "_meta": { "title": "VAE Encode" }
  },
  "12": {
    "inputs": {
      "seed": 0, "steps": 23, "cfg": 5.5, "sampler_name": "euler_ancestral",
      "scheduler": "normal", "denoise": 0.35,
      "model": ["1", 0], "positive": ["3", 0], "negative": ["4", 0], "latent_image": ["11", 0]
    },
    "class_type": "KSampler",
    "_meta": { "title": "KSampler" }
  },
  "13": {
    "inputs": { "samples": ["12", 0], "vae": ["1", 2] },
    "class_type": "VAEDecode",
    "_meta": { "title": "VAE Decode" }
  },
  "14": {
    "inputs": { "filename_prefix": "pixmania_sprite_hires_", "images": ["13", 0] },
    "class_type": "SaveImage",
    "_meta": { "title": "Save Image" }
  }
};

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
  hiresFix?: {
    enabled: boolean;
    upscaleModel: string;
    hiresSteps: number;
    hiresDenoise: number;
    hiresCfgScale: number;
    hiresWidth: number;
    hiresHeight: number;
  };
}

class ComfyUIDirectService {
  private clientId: string;

  constructor() {
    this.clientId = 'karaktergen-' + Date.now();
  }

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

  private buildWorkflow(config: GenerationConfig): Record<string, unknown> {
    console.log('=== BUILD WORKFLOW ===');
    console.log('hiresFix config:', JSON.stringify(config.hiresFix));
    console.log('hiresFix.enabled:', config.hiresFix?.enabled);
    
    const baseSeed = config.seed === -1 ? Math.floor(Math.random() * 2147483647) : config.seed;
    const hiresSeed = baseSeed + 1;
    const workflow = JSON.parse(JSON.stringify(BASE_WORKFLOW));

    // Update checkpoint
    workflow["1"].inputs.ckpt_name = config.model;

    // Update resolution
    workflow["2"].inputs.width = config.width;
    workflow["2"].inputs.height = config.height;
    workflow["2"].inputs.batch_size = config.batchCount || 1;

    // Use prompt as-is (no system additions)
    workflow["3"].inputs.text = config.prompt;

    // Update negative prompt if user provided one
    if (config.negativePrompt.trim()) {
      workflow["4"].inputs.text = config.negativePrompt;
    }

    // Base KSampler (node 5) - ALWAYS denoise 1.0
    workflow["5"].inputs.seed = baseSeed;
    workflow["5"].inputs.steps = config.steps;
    workflow["5"].inputs.cfg = config.cfgScale;
    workflow["5"].inputs.sampler_name = config.sampler;
    workflow["5"].inputs.scheduler = config.scheduler;
    workflow["5"].inputs.denoise = 1.0;

    if (config.hiresFix?.enabled) {
      // Hires fix ENABLED: keep nodes 8-13, final output from node 14 -> node 13
      // Always use correct model name - fallback if invalid
      const model = config.hiresFix.upscaleModel;
      const validModels = ['4x_foolhardy_Remacri.pth', '4x-UltraSharp.pth', '4x_NMKD-Siax_200k.pth'];
      workflow["8"].inputs.model_name = validModels.includes(model) ? model : "4x_foolhardy_Remacri.pth";
      workflow["10"].inputs.width = config.hiresFix.hiresWidth || 1536;
      workflow["10"].inputs.height = config.hiresFix.hiresHeight || 2304;
      workflow["12"].inputs.seed = hiresSeed;
      workflow["12"].inputs.steps = config.hiresFix.hiresSteps || 23;
      workflow["12"].inputs.cfg = config.hiresFix.hiresCfgScale || 5.5;
      workflow["12"].inputs.denoise = config.hiresFix.hiresDenoise || 0.35;
    } else {
      // Hires fix DISABLED: remove hires nodes 8-13, node 14 -> node 6
      delete workflow["8"];
      delete workflow["9"];
      delete workflow["10"];
      delete workflow["11"];
      delete workflow["12"];
      delete workflow["13"];
      workflow["14"].inputs = { filename_prefix: "pixmania_sprite_base_", images: ["6", 0] };
    }

    return workflow;
  }

  async queuePrompt(workflow: Record<string, unknown>): Promise<{ prompt_id: string }> {
    // Debug: log the workflow being sent
    console.log('=== WORKFLOW BEING SENT ===');
    console.log('Hires nodes present:', '8' in workflow, '12' in workflow, '14' in workflow);
    console.log('Node 14 inputs:', JSON.stringify((workflow as any)['14']?.inputs));
    console.log('Node 12 inputs:', JSON.stringify((workflow as any)['12']?.inputs));
    
    const response = await fetch(`${PROXY}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: this.clientId }),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to queue prompt: ${response.status} - ${errorText}`);
    }
    return response.json();
  }

  async getImage(filename: string, subfolder = '', type = 'output'): Promise<Blob> {
    const params = new URLSearchParams({ filename, subfolder, type });
    const response = await fetch(`${PROXY}/view?${params}`);
    if (!response.ok) throw new Error(`Failed to fetch image: ${response.statusText}`);
    return response.blob();
  }

  /**
   * Listen to ComfyUI WebSocket for real-time progress and completed images
   */
  private listenToWebSocket(promptId: string, onProgress: (p: number) => void): Promise<{ filename: string; subfolder: string; type: string } | null> {
    return new Promise((resolve) => {
      let resolved = false;
      const wsUrl = `ws://127.0.0.1:8188/ws?clientId=${this.clientId}`;
      const ws = new WebSocket(wsUrl);

      const timeout = setTimeout(() => { ws.close(); if (!resolved) resolve(null); }, 60000);

      ws.onopen = () => onProgress(25);

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data.toString());
          
          if (data.type === 'progress' && data.data?.max > 0) {
            const stepPct = (data.data.value / data.data.max) * 45;
            onProgress(25 + Math.round(stepPct));
          }

          if (data.type === 'executing') {
            if (data.data.node === null && data.data.prompt_id === promptId) {
              // Workflow done, fetch from history
              clearTimeout(timeout);
              ws.close();
              if (!resolved) resolve(null); // resolve null, caller will poll history
              resolved = true;
            }
          }

          if (data.type === 'execution_error') {
            clearTimeout(timeout);
            ws.close();
            console.error('ComfyUI execution error:', data.data?.exception_message);
            if (!resolved) resolve(null);
            resolved = true;
          }
        } catch (e) {
          // ignore parse errors
        }
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        ws.close();
        if (!resolved) resolve(null);
        resolved = true;
      };

      ws.onclose = () => {
        if (!resolved) resolve(null);
        resolved = true;
      };
    });
  }

  /**
   * Generate an image using ComfyUI with WebSocket progress tracking
   */
  async generateImage(
    config: GenerationConfig,
    onProgress?: (progress: number) => void
  ): Promise<{ blob: Blob; width: number; height: number }> {
    const workflow = this.buildWorkflow(config);
    const result = await this.queuePrompt(workflow);
    const promptId = result.prompt_id;

    onProgress?.(20);

    // Listen via WebSocket
    this.listenToWebSocket(promptId, (p) => onProgress?.(p)).then(() => {
      // WS completed, nothing to do here
    });

    // Poll history for completed images
    const startTime = Date.now();
    let imageInfo: { filename: string; subfolder: string; type: string } | null = null;

    while (Date.now() - startTime < 300000) {
      await new Promise(resolve => setTimeout(resolve, 2000));

      try {
        const historyResp = await fetch(`${PROXY}/history/${promptId}`);
        const history = await historyResp.json();

        if (history[promptId]) {
          const outputs = history[promptId].outputs;
          console.log('=== HISTORY OUTPUTS ===');
          console.log('All output nodes:', Object.keys(outputs || {}));
          console.log('Node 14:', JSON.stringify(outputs?.['14']));
          console.log('Node 13:', JSON.stringify(outputs?.['13']));
          console.log('Node 7:', JSON.stringify(outputs?.['7']));
          
          if (outputs) {
            // Priority: node 14 (hires save) > node 13 (hires VAE) > node 7 (base save)
            const node14 = outputs['14'];
            const node13 = outputs['13'];
            const node7 = outputs['7'];
            
            const saveNode = node14?.images?.length ? node14 
              : node13?.images?.length ? node13 
              : node7;
            
            console.log('Selected saveNode:', saveNode ? 'found' : 'none');
            
            if (saveNode?.images?.length > 0) {
              imageInfo = saveNode.images[0];
              console.log('Image found:', imageInfo);
              onProgress?.(90);
              break;
            }
          }
        }

        // Show estimated progress based on elapsed time
        const elapsed = Date.now() - startTime;
        const estProgress = Math.min(85, 25 + (elapsed / 60000) * 60);
        onProgress?.(Math.round(estProgress));
      } catch (e) {
        // ignore poll errors
      }
    }

    if (!imageInfo) {
      throw new Error('Generation timed out');
    }

    const blob = await this.getImage(imageInfo.filename, imageInfo.subfolder || '', imageInfo.type || 'output');
    const isHires = config.hiresFix?.enabled || false;
    const finalWidth = isHires ? (config.hiresFix?.hiresWidth || 1536) : config.width;
    const finalHeight = isHires ? (config.hiresFix?.hiresHeight || 2304) : config.height;

    return { blob, width: finalWidth, height: finalHeight };
  }
}

export const comfyuiDirectService = new ComfyUIDirectService();