import { useState, useEffect } from "react";
import { useGenerationStore } from "@/stores/generation.store";
import { useUIStore } from "@/stores/ui.store";
import { useQueueStore } from "@/stores/queue.store";
import { toast } from "sonner";
import { comfyuiDirectService } from "@/services/comfyui-direct.service";
import { saveAsset } from "@/services/database.service";
import { generateThumbnail } from "@/lib/image-processing";
import { v4 as uuidv4 } from "uuid";
import type { Asset } from "@/types/asset.types";

// Batch generation result type
interface BatchResult {
  id: string;
  blob: Blob;
  url: string;
  seed: number;
  thumbnail: Blob | null;
}

export function GenerationPanel() {
  const {
    positivePrompt, negativePrompt, width, height, cfgScale, steps,
    sampler, scheduler, seed, batchCount, generationMode, denoise, model,
    isGenerating, hiresFix, pixelArt, setPositivePrompt, setNegativePrompt, setWidth, setHeight,
    setCfgScale, setSteps, setSampler, setScheduler, setSeed, randomizeSeed,
    setBatchCount, setDenoise, setModel, setIsGenerating, setHiresFix, toggleHiresFix, setPixelArt,
  } = useGenerationStore();

  const { setPreviewImage, setSelectedAssetId } = useUIStore();
  const { addItem, updateItem } = useQueueStore();

  const [progress, setProgress] = useState(0);
  const [connected, setConnected] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [selectedBatchIndex, setSelectedBatchIndex] = useState<number>(-1);

  // Check ComfyUI connection on mount
  useEffect(() => {
    const checkConnection = async () => {
      try {
        const checkpoints = await comfyuiDirectService.getCheckpoints();
        setConnected(checkpoints.length > 0);
        if (checkpoints.length > 0) {
          toast.success("ComfyUI Connected", {
            description: `${checkpoints.length} checkpoint(s) available`,
          });
        }
      } catch (error) {
        setConnected(false);
        toast.error("ComfyUI Connection Failed", {
          description: "Ensure ComfyUI is running on localhost:8188",
          duration: Infinity,
        });
      }
    };
    checkConnection();
  }, []);

  const generateSingleImage = async (
    config: typeof comfyuiDirectService extends { generateImage: (c: infer C, p?: (n: number) => void) => Promise<any> } ? C : any,
    progressStart: number,
    progressEnd: number,
    onProgress: (p: number) => void
  ) => {
    const result = await comfyuiDirectService.generateImage(config, (p) => {
      const mappedProgress = progressStart + (p / 100) * (progressEnd - progressStart);
      onProgress(mappedProgress);
    });
    return result;
  };

  const handleGenerate = async () => {
    if (!positivePrompt.trim()) {
      toast.error("Positive prompt cannot be empty");
      return;
    }

    setIsGenerating(true);
    setProgress(5);
    setBatchResults([]);
    setSelectedBatchIndex(-1);

    const queueItemId = uuidv4();
    const baseSeed = seed === -1 ? Math.floor(Math.random() * 2147483647) : seed;

    try {
      // Add to queue
      addItem({
        id: queueItemId,
        status: "running",
        prompt: positivePrompt,
        config: {
          positivePrompt,
          negativePrompt,
          width,
          height,
          seed: baseSeed,
          steps,
          cfgScale,
          sampler,
          scheduler,
          denoise,
          model,
          batchCount,
          generationMode,
          controlnetConfig: null,
          referenceImage: null,
        },
        comfyuiPromptId: null,
        progress: 10,
        currentStep: 0,
        totalSteps: steps,
        error: null,
        resultAssetId: null,
        retryCount: 0,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: null,
      });

      const results: BatchResult[] = [];
      const totalBatches = batchCount;

      // Generate each batch sequentially with different seeds
      for (let i = 0; i < totalBatches; i++) {
        const currentSeed = baseSeed + i * 1000; // Different seed for each batch
        const progressStart = 10 + (i / totalBatches) * 70;
        const progressEnd = 10 + ((i + 1) / totalBatches) * 70;

        toast.info(`Generating ${i + 1}/${totalBatches}...`, {
          description: `Seed: ${currentSeed}`,
        });

        const result = await generateSingleImage(
          {
            prompt: positivePrompt,
            negativePrompt,
            width,
            height,
            steps,
            cfgScale,
            sampler,
            scheduler,
            seed: currentSeed,
            denoise: 1.0, // Base KSampler always uses 1.0
            model,
            pixelArt,
            batchCount: 1,
            hiresFix: {
              enabled: hiresFix.enabled,
              upscaleModel: hiresFix.upscaleModel,
              hiresSteps: hiresFix.hiresSteps,
              hiresDenoise: hiresFix.hiresDenoise,
              hiresCfgScale: hiresFix.hiresCfgScale,
              hiresWidth: 1536,
              hiresHeight: 2304,
            },
          },
          progressStart,
          progressEnd,
          setProgress
        );

        // Generate thumbnail
        const thumbnail = result.blob.size < 10 * 1024 * 1024
          ? await generateThumbnail(result.blob)
          : null;

        results.push({
          id: uuidv4(),
          blob: result.blob,
          url: URL.createObjectURL(result.blob),
          seed: currentSeed,
          thumbnail,
        });
      }

      setProgress(90);

      // Dispatch batch results to page.tsx via custom event
      window.dispatchEvent(new CustomEvent('batchComplete', {
        detail: results.map(r => ({
          id: r.id,
          blob: r.blob,
          url: r.url,
          seed: r.seed,
          thumbnail: r.thumbnail,
        })),
      }));

      // Update queue item
      updateItem(queueItemId, {
        status: "completed",
        progress: 100,
        resultAssetId: null, // Not saved yet - user needs to pick
        completedAt: new Date().toISOString(),
      });

      setProgress(100);
      toast.success(`Generated ${results.length} variations!`, {
        description: "Pick the best one and click Save to DB",
      });
    } catch (error) {
      console.error("Generation failed:", error);
      toast.error("Generation failed", {
        description: error instanceof Error ? error.message : "Unknown error",
      });
      updateItem(queueItemId, {
        status: "failed",
        error: error instanceof Error ? error.message : "Unknown error",
        completedAt: new Date().toISOString(),
      });
    } finally {
      setIsGenerating(false);
      setProgress(0);
    }
  };


  return (
    <aside className="w-80 flex flex-col bg-[#0A0A0F] border-l border-[#1a1a2e] overflow-y-auto shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#1a1a2e]">
        <h2 className="text-sm font-semibold">Generation</h2>
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-[10px] text-[#8888A0]">ComfyUI</span>
        </div>
      </div>

      <div className="flex-1 p-4 space-y-4">
        {/* Positive Prompt */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs text-[#8888A0] font-medium">Positive Prompt</label>
            <button
              onClick={() => {
                const { resetToDefaults } = useGenerationStore.getState();
                const defaults = useGenerationStore.getState();
                setPositivePrompt(defaults.positivePrompt);
              }}
              className="text-[10px] text-[#555570] hover:text-[#8888A0] transition-colors"
              title="Reset to default prompt"
            >
              ↺ Reset
            </button>
          </div>
          <textarea
            value={positivePrompt}
            onChange={(e) => setPositivePrompt(e.target.value)}
            className="w-full h-24 bg-[#12121A] border border-[#1a1a2e] rounded-lg px-3 py-2 text-xs text-[#E8E8F0] placeholder:text-[#555570] focus:outline-none focus:border-[#7C3AED] resize-none font-mono"
            placeholder="Add your character description here... (default quality tags are pre-filled)"
          />
          <p className="text-[10px] text-[#555570]">Add character details after the base prompt (e.g., "warrior, blue armor, sword")</p>
        </div>

        {/* Negative Prompt */}
        <div className="space-y-2">
          <label className="text-xs text-[#8888A0] font-medium">Negative Prompt</label>
          <textarea
            value={negativePrompt}
            onChange={(e) => setNegativePrompt(e.target.value)}
            className="w-full h-16 bg-[#12121A] border border-[#1a1a2e] rounded-lg px-3 py-2 text-xs text-[#E8E8F0] placeholder:text-[#555570] focus:outline-none focus:border-[#7C3AED] resize-none font-mono"
            placeholder="Add things to exclude..."
          />
          <p className="text-[10px] text-[#555570]">Add things to exclude from generation</p>
        </div>

        {/* Resolution */}
        <div className="space-y-2">
          <label className="text-xs text-[#8888A0]">Resolution</label>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] text-[#555570]">Width</span>
              <select
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-[#12121A] border border-[#1a1a2e] rounded-lg px-2 py-1.5 text-sm text-[#E8E8F0] focus:outline-none focus:border-[#7C3AED]"
              >
                <option value={512}>512</option>
                <option value={768}>768</option>
                <option value={1024}>1024</option>
                <option value={1536}>1536</option>
              </select>
            </div>
            <div>
              <span className="text-[10px] text-[#555570]">Height</span>
              <select
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-[#12121A] border border-[#1a1a2e] rounded-lg px-2 py-1.5 text-sm text-[#E8E8F0] focus:outline-none focus:border-[#7C3AED]"
              >
                <option value={768}>768</option>
                <option value={1024}>1024</option>
                <option value={1536}>1536</option>
                <option value={2048}>2048</option>
              </select>
            </div>
          </div>
        </div>

        {/* Sliders Section */}
        <div className="space-y-4 pt-2">
          {/* Steps */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-xs text-[#8888A0]">Steps</span>
              <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{steps}</span>
            </div>
            <input
              type="range"
              min="10" max="50"
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* CFG Scale */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-xs text-[#8888A0]">CFG Scale</span>
              <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{cfgScale}</span>
            </div>
            <input
              type="range"
              min="1" max="20" step="0.5"
              value={cfgScale}
              onChange={(e) => setCfgScale(Number(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* Denoise */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-xs text-[#8888A0]">Denoise</span>
              <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{denoise}</span>
            </div>
            <input
              type="range"
              min="0" max="1" step="0.05"
              value={denoise}
              onChange={(e) => setDenoise(Number(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* Seed */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-xs text-[#8888A0]">Seed</span>
              <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{seed === -1 ? "Random" : seed}</span>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                className="flex-1 bg-[#12121A] border border-[#1a1a2e] rounded-lg px-2 py-1 text-sm text-[#E8E8F0] focus:outline-none focus:border-[#7C3AED]"
                placeholder="-1 for random"
              />
              <button
                onClick={randomizeSeed}
                className="px-3 py-1 bg-[#12121A] border border-[#1a1a2e] rounded text-xs text-[#8888A0] hover:text-[#E8E8F0] hover:border-[#7C3AED]"
              >
                🎲
              </button>
            </div>
          </div>

          {/* Sampler */}
          <div className="space-y-1">
            <label className="text-xs text-[#8888A0]">Sampler</label>
            <select
              value={sampler}
              onChange={(e) => setSampler(e.target.value)}
              className="w-full bg-[#12121A] border border-[#1a1a2e] rounded-lg px-3 py-2 text-sm text-[#E8E8F0] focus:outline-none focus:border-[#7C3AED]"
            >
              <option value="euler_ancestral">euler_ancestral</option>
              <option value="euler">euler</option>
              <option value="dpmpp_2m">dpmpp_2m</option>
              <option value="dpmpp_sde">dpmpp_sde</option>
              <option value="ddim">ddim</option>
            </select>
          </div>

          {/* Scheduler */}
          <div className="space-y-1">
            <label className="text-xs text-[#8888A0]">Scheduler</label>
            <select
              value={scheduler}
              onChange={(e) => setScheduler(e.target.value)}
              className="w-full bg-[#12121A] border border-[#1a1a2e] rounded-lg px-3 py-2 text-sm text-[#E8E8F0] focus:outline-none focus:border-[#7C3AED]"
            >
              <option value="normal">normal</option>
              <option value="karras">karras</option>
              <option value="exponential">exponential</option>
            </select>
          </div>

          {/* Batch Count */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-xs text-[#8888A0]">Batch Count</span>
              <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{batchCount}</span>
            </div>
            <input
              type="range"
              min="1" max="4"
              value={batchCount}
              onChange={(e) => setBatchCount(Number(e.target.value))}
              className="w-full accent-purple-600"
            />
            <p className="text-[10px] text-[#555570]">Generates {batchCount} separate images with different seeds</p>
          </div>
        </div>

        {/* Pixel Art Toggle */}
        <div className="pt-2 border-t border-[#1a1a2e]">
          <div className="flex items-center justify-between mb-3">
            <label className="text-xs text-[#8888A0] font-medium">Pixel Art Style</label>
            <button
              onClick={() => setPixelArt(!pixelArt)}
              className={`relative w-10 h-5 rounded-full transition-colors ${
                pixelArt ? 'bg-purple-600' : 'bg-[#1a1a2e]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                  pixelArt ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          {pixelArt && (
            <p className="text-[10px] text-[#555570]">Adds pixel art keywords to prompt for retro game style</p>
          )}
        </div>

        {/* Hires Fix Section */}
        <div className="pt-2 border-t border-[#1a1a2e]">
          <div className="flex items-center justify-between mb-3">
            <label className="text-xs text-[#8888A0] font-medium">Hires Fix</label>
            <button
              onClick={toggleHiresFix}
              className={`relative w-10 h-5 rounded-full transition-colors ${
                hiresFix.enabled ? 'bg-purple-600' : 'bg-[#1a1a2e]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                  hiresFix.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {hiresFix.enabled && (
            <div className="space-y-3">
              {/* Upscale Model */}
              <div className="space-y-1">
                <label className="text-xs text-[#8888A0]">Upscale Model</label>
                <select
                  value={hiresFix.upscaleModel}
                  onChange={(e) => setHiresFix({ upscaleModel: e.target.value })}
                  className="w-full bg-[#12121A] border border-[#1a1a2e] rounded-lg px-3 py-2 text-sm text-[#E8E8F0] focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="4x_foolhardy_Remacri.pth">4x-Remacri (Recommended)</option>
                  <option value="4x-UltraSharp.pth">4x-UltraSharp</option>
                  <option value="4x_NMKD-Superscale-SP_178000_G.pth">4x-NMKD</option>
                  <option value="RealESRGAN_x4plus.pth">RealESRGAN x4</option>
                  <option value="RealESRGAN_x4plus_anime_6B.pth">RealESRGAN Anime</option>
                </select>
              </div>

              {/* Hires Steps */}
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-xs text-[#8888A0]">Hires Steps</span>
                  <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{hiresFix.hiresSteps}</span>
                </div>
                <input
                  type="range"
                  min="10" max="40"
                  value={hiresFix.hiresSteps}
                  onChange={(e) => setHiresFix({ hiresSteps: Number(e.target.value) })}
                  className="w-full accent-purple-600"
                />
              </div>

              {/* Hires Denoise */}
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-xs text-[#8888A0]">Hires Denoise</span>
                  <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{hiresFix.hiresDenoise}</span>
                </div>
                <input
                  type="range"
                  min="0.1" max="0.8" step="0.05"
                  value={hiresFix.hiresDenoise}
                  onChange={(e) => setHiresFix({ hiresDenoise: Number(e.target.value) })}
                  className="w-full accent-purple-600"
                />
              </div>

              {/* Hires CFG */}
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-xs text-[#8888A0]">Hires CFG</span>
                  <span className="text-xs text-[#555570] bg-[#12121A] px-2 py-0.5 rounded">{hiresFix.hiresCfgScale}</span>
                </div>
                <input
                  type="range"
                  min="1" max="15" step="0.5"
                  value={hiresFix.hiresCfgScale}
                  onChange={(e) => setHiresFix({ hiresCfgScale: Number(e.target.value) })}
                  className="w-full accent-purple-600"
                />
              </div>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        {isGenerating && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-[#8888A0]">Progress</span>
              <span className="text-[#555570]">{progress}%</span>
            </div>
            <div className="h-2 bg-[#1a1a2e] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-600 to-purple-500 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={isGenerating || !connected}
          className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-purple-500 rounded-xl text-sm font-semibold text-white uppercase tracking-wide hover:from-purple-500 hover:to-purple-400 hover:shadow-[0_0_20px_rgba(124,58,237,0.4)] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isGenerating ? "Generating..." : !connected ? "Connecting..." : "GENERATE"}
        </button>
      </div>
    </aside>
  );
}