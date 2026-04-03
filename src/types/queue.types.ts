import { GenerationConfig } from './generation.types';

export type QueueStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface QueueItem {
  id: string;
  status: QueueStatus;
  prompt: string;
  config: GenerationConfig;
  comfyuiPromptId: string | null;
  progress: number;
  currentStep: number;
  totalSteps: number;
  error: string | null;
  resultAssetId: string | null;
  retryCount: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}