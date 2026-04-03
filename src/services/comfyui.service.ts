import { ConnectionStatus, ComfyUIProgress, ComfyUIImageOutput, ComfyUIPromptResult } from '@/types/comfyui.types';

export interface ComfyUIConfig {
  baseUrl: string;
  wsUrl: string;
  clientId: string;
  heartbeatInterval: number;
  maxRetries: number;
  initialRetryDelay: number;
  maxRetryDelay: number;
  connectionTimeout: number;
}

const DEFAULT_CONFIG: ComfyUIConfig = {
  baseUrl: 'http://localhost:8188',
  wsUrl: 'ws://localhost:8188/ws',
  clientId: crypto.randomUUID(),
  heartbeatInterval: 30000,
  maxRetries: 10,
  initialRetryDelay: 1000,
  maxRetryDelay: 30000,
  connectionTimeout: 5000,
};

export class ComfyUIService {
  private ws: WebSocket | null = null;
  private config: ComfyUIConfig;
  private retryCount = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private status: ConnectionStatus = 'disconnected';

  // Event callbacks
  private onStatusChange: (status: ConnectionStatus) => void = () => {};
  private onProgress: (data: ComfyUIProgress & { promptId: string }) => void = () => {};
  private onImageComplete: (data: { promptId: string; images: ComfyUIImageOutput[] }) => void = () => {};
  private onError: (error: Error) => void = () => {};

  constructor(config: Partial<ComfyUIConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // ──── CONNECTION ────

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    this.setStatus('connecting');

    const wsUrl = `${this.config.wsUrl}?clientId=${this.config.clientId}`;
    this.ws = new WebSocket(wsUrl);

    const timeout = setTimeout(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) {
        this.ws?.close();
        this.handleConnectionError(new Error('Connection timeout'));
      }
    }, this.config.connectionTimeout);

    this.ws.onopen = () => {
      clearTimeout(timeout);
      this.retryCount = 0;
      this.setStatus('connected');
      this.startHeartbeat();
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleMessage(data);
      } catch (e) {
        console.error('Failed to parse WebSocket message:', e);
      }
    };

    this.ws.onclose = () => {
      clearTimeout(timeout);
      this.stopHeartbeat();
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      clearTimeout(timeout);
      this.handleConnectionError(new Error('WebSocket error'));
    };
  }

  disconnect(): void {
    this.stopHeartbeat();
    this.ws?.close();
    this.ws = null;
    this.setStatus('disconnected');
  }

  // ──── RECONNECTION ────

  private scheduleReconnect(): void {
    if (this.retryCount >= this.config.maxRetries) {
      this.setStatus('disconnected');
      return;
    }

    this.setStatus('reconnecting');
    this.retryCount++;

    const delay = Math.min(
      this.config.initialRetryDelay * Math.pow(2, this.retryCount - 1),
      this.config.maxRetryDelay
    );

    setTimeout(() => this.connect(), delay);
  }

  // ──── HEARTBEAT ────

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, this.config.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  // ──── REST API METHODS ────

  async queuePrompt(workflow: Record<string, unknown>): Promise<ComfyUIPromptResult> {
    const response = await fetch(`${this.config.baseUrl}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: workflow,
        client_id: this.config.clientId,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to queue prompt: ${response.statusText}`);
    }

    return response.json();
  }

  async getImage(
    filename: string,
    subfolder: string = '',
    type: string = 'output'
  ): Promise<Blob> {
    const params = new URLSearchParams({ filename, subfolder, type });
    const response = await fetch(`${this.config.baseUrl}/view?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.statusText}`);
    }

    return response.blob();
  }

  async getSystemStats() {
    const response = await fetch(`${this.config.baseUrl}/system_stats`);
    return response.json();
  }

  async getAvailableCheckpoints(): Promise<string[]> {
    const response = await fetch(`${this.config.baseUrl}/object_info/CheckpointLoaderSimple`);
    const data = await response.json();
    return data.CheckpointLoaderSimple.input.required.ckpt_name[0];
  }

  async cancelCurrentGeneration(): Promise<void> {
    await fetch(`${this.config.baseUrl}/interrupt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
  }

  async clearQueue(): Promise<void> {
    await fetch(`${this.config.baseUrl}/queue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clear: true }),
    });
  }

  // ──── WEBSOCKET MESSAGE HANDLING ────

  private handleMessage(data: { type: string; data: Record<string, unknown> }): void {
    switch (data.type) {
      case 'progress':
        this.onProgress({
          promptId: data.data.prompt_id as string,
          value: data.data.value as number,
          max: data.data.max as number,
          percentage: Math.round(((data.data.value as number) / (data.data.max as number)) * 100),
        });
        break;

      case 'executing':
        if (data.data.node === null) {
          // Generation complete
        }
        break;

      case 'executed':
        if ((data.data.output as Record<string, unknown>)?.images) {
          this.onImageComplete({
            promptId: data.data.prompt_id as string,
            images: (data.data.output as Record<string, unknown>).images as ComfyUIImageOutput[],
          });
        }
        break;

      case 'status':
        break;

      case 'execution_error':
        this.onError(new Error(data.data.exception_message as string));
        break;
    }
  }

  private handleConnectionError(error: Error): void {
    this.onError(error);
    this.scheduleReconnect();
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    this.onStatusChange(status);
  }

  // ──── GETTERS ────

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getClientId(): string {
    return this.config.clientId;
  }

  // ──── CALLBACKS ────

  onStatusChangeCallback(cb: (status: ConnectionStatus) => void): void {
    this.onStatusChange = cb;
  }

  onProgressCallback(cb: (data: ComfyUIProgress & { promptId: string }) => void): void {
    this.onProgress = cb;
  }

  onImageCompleteCallback(cb: (data: { promptId: string; images: ComfyUIImageOutput[] }) => void): void {
    this.onImageComplete = cb;
  }

  onErrorCallback(cb: (error: Error) => void): void {
    this.onError = cb;
  }
}

export const comfyuiService = new ComfyUIService();