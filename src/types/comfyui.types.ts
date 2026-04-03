export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error' | 'reconnecting';

export interface ComfyUIProgress {
  value: number;
  max: number;
  percentage: number;
}

export interface ComfyUIImageOutput {
  filename: string;
  subfolder: string;
  type: string;
}

export interface ComfyUIPromptResult {
  prompt_id: string;
}

export interface ComfyUIQueueStatus {
  queue_running: ComfyUIQueueItem[];
  queue_pending: ComfyUIQueueItem[];
}

export interface ComfyUIQueueItem {
  prompt_id: string;
  prompt: unknown;
  extra_data: unknown;
  outputs_to_execute: string[];
}

export interface ComfyUISystemStats {
  system: {
    os: string;
    python_version: string;
    embedded_python: boolean;
  };
  devices: {
    name: string;
    type: string;
    index: number;
    vram_total: number;
    vram_free: number;
    torch_vram_total: number;
    torch_vram_free: number;
  }[];
}