/**
 * MCP ComfyUI Service
 * 
 * Connects to the ComfyUI MCP server running at http://127.0.0.1:9000/mcp
 * Uses HTTP-based MCP protocol (streamable-http transport)
 */

const MCP_SERVER_URL = '/api/mcp';

export interface MCPGenerateImageArgs {
  prompt: string;
  negative_prompt?: string;
  seed?: number;
  steps?: number;
  cfg?: number;
  sampler_name?: string;
  scheduler?: string;
  denoise?: number;
  model?: string;
  width?: number;
  height?: number;
}

export interface MCPAsset {
  asset_id: string;
  filename: string;
  subfolder: string;
  type: string;
  prompt: string;
  negative_prompt: string;
  seed: number;
  steps: number;
  cfg: number;
  sampler_name: string;
  scheduler: string;
  denoise: number;
  model: string;
  width: number;
  height: number;
  created_at: string;
  workflow: Record<string, unknown>;
}

export interface MCPJobStatus {
  prompt_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress?: number;
  current_node?: string;
  error?: string;
  result?: MCPAsset;
}

export interface MCPQueueStatus {
  running: Array<{ prompt_id: string; node: string }>;
  pending: Array<{ prompt_id: string }>;
}

class MCPComfyUIService {
  private sessionId: string | null = null;

  /**
   * Initialize MCP session
   */
  async initialize(): Promise<void> {
    const response = await fetch(MCP_SERVER_URL, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Mcp-Session-Id': 'init'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'KarakterGen', version: '0.1.0' },
        },
        id: 1,
      }),
    });

    const data = await response.json();
    if (data.result?.sessionId) {
      this.sessionId = data.result.sessionId;
    }
  }

  /**
   * Call an MCP tool
   */
  private async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    const body: Record<string, unknown> = {
      jsonrpc: '2.0',
      method: 'tools/call',
      params: { name, arguments: args },
      id: Date.now(),
    };

    if (this.sessionId) {
      body.sessionId = this.sessionId;
    }

    const response = await fetch(MCP_SERVER_URL, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Mcp-Session-Id': this.sessionId || 'init'
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    
    if (data.error) {
      throw new Error(data.error.message || 'MCP tool call failed');
    }

    return data.result;
  }

  /**
   * Generate an image using the MCP server
   */
  async generateImage(args: MCPGenerateImageArgs): Promise<MCPAsset> {
    const result = await this.callTool('generate_image', args as unknown as Record<string, unknown>);
    
    // Parse the result - MCP returns content array
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        return JSON.parse(textContent.text) as MCPAsset;
      }
    }
    
    throw new Error('Failed to parse generate_image result');
  }

  /**
   * Get job status by prompt_id
   */
  async getJobStatus(promptId: string): Promise<MCPJobStatus> {
    const result = await this.callTool('get_job', { prompt_id: promptId });
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        return JSON.parse(textContent.text) as MCPJobStatus;
      }
    }
    
    throw new Error('Failed to parse get_job result');
  }

  /**
   * Get queue status
   */
  async getQueueStatus(): Promise<MCPQueueStatus> {
    const result = await this.callTool('get_queue_status', {});
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        return JSON.parse(textContent.text) as MCPQueueStatus;
      }
    }
    
    throw new Error('Failed to parse get_queue_status result');
  }

  /**
   * List available models
   */
  async listModels(): Promise<string[]> {
    const result = await this.callTool('list_models', {});
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        const data = JSON.parse(textContent.text);
        return data.checkpoints || [];
      }
    }
    
    return [];
  }

  /**
   * Get server defaults
   */
  async getDefaults(): Promise<Record<string, unknown>> {
    const result = await this.callTool('get_defaults', {});
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        return JSON.parse(textContent.text);
      }
    }
    
    return {};
  }

  /**
   * Set server defaults
   */
  async setDefaults(defaults: Record<string, unknown>): Promise<void> {
    await this.callTool('set_defaults', defaults);
  }

  /**
   * View an image (returns base64 for display)
   */
  async viewImage(assetId: string): Promise<string> {
    const result = await this.callTool('view_image', { asset_id: assetId });
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; data?: string; text?: string }>;
      const imageContent = content.find(c => c.type === 'image');
      if (imageContent?.data) {
        return imageContent.data;
      }
    }
    
    throw new Error('Failed to view image');
  }

  /**
   * List assets
   */
  async listAssets(limit?: number): Promise<MCPAsset[]> {
    const result = await this.callTool('list_assets', limit ? { limit } : {});
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        return JSON.parse(textContent.text) as MCPAsset[];
      }
    }
    
    return [];
  }

  /**
   * Get asset metadata
   */
  async getAssetMetadata(assetId: string): Promise<MCPAsset> {
    const result = await this.callTool('get_asset_metadata', { asset_id: assetId });
    
    if (result && typeof result === 'object' && 'content' in result) {
      const content = result.content as Array<{ type: string; text: string }>;
      const textContent = content.find(c => c.type === 'text');
      if (textContent) {
        return JSON.parse(textContent.text) as MCPAsset;
      }
    }
    
    throw new Error('Failed to get asset metadata');
  }

  /**
   * Cancel a job
   */
  async cancelJob(promptId: string): Promise<void> {
    await this.callTool('cancel_job', { prompt_id: promptId });
  }
}

export const mcpComfyuiService = new MCPComfyUIService();