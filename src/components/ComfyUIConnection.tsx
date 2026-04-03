"use client";

import { useEffect, useState } from "react";
import { mcpComfyuiService } from "@/services/mcp-comfyui.service";
import { toast } from "sonner";

export function ComfyUIConnection() {
  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkMCPConnection = async () => {
      setChecking(true);
      try {
        await mcpComfyuiService.initialize();
        setConnected(true);
      } catch (error) {
        setConnected(false);
        toast.error("MCP ComfyUI Not Available", {
          description: "Ensure MCP server is running on port 9000",
          duration: 5000,
        });
      } finally {
        setChecking(false);
      }
    };

    checkMCPConnection();
  }, []);

  if (checking) {
    return (
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
        <span className="text-xs text-[#8888A0]">Connecting...</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
      <span className="text-xs text-[#8888A0]">
        {connected ? 'MCP Connected' : 'MCP Disconnected'}
      </span>
    </div>
  );
}