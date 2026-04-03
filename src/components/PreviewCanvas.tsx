import { useState } from "react";
import { useUIStore } from "@/stores/ui.store";
import { SpriteItem } from "@/app/page";
import { removeGreenBackground } from "@/lib/image-processing";
import { saveAsset, getAsset } from "@/services/database.service";
import { toast } from "sonner";

interface BatchResult {
  id: string;
  url: string;
  seed: number;
  thumbnail: Blob | null;
}

interface PreviewCanvasProps {
  selectedReference: SpriteItem | null;
  onClearReference: () => void;
  batchResults?: BatchResult[];
  selectedBatchIndex?: number;
  onSelectBatchResult?: (index: number) => void;
  onSaveSelected?: () => void;
  onDiscardAll?: () => void;
}

export function PreviewCanvas({ 
  selectedReference, 
  onClearReference,
  batchResults = [],
  selectedBatchIndex = -1,
  onSelectBatchResult,
  onSaveSelected,
  onDiscardAll,
}: PreviewCanvasProps) {
  const { previewImage, setPreviewImage, selectedAssetId } = useUIStore();
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [bgRemoved, setBgRemoved] = useState(false);

  const handleRemoveGreenBackground = async () => {
    if (!previewImage) return;
    
    setIsRemovingBg(true);
    try {
      // Fetch the current image as blob
      const response = await fetch(previewImage);
      const blob = await response.blob();
      
      // Remove green background
      const transparentBlob = await removeGreenBackground(blob);
      
      // Update preview with transparent version
      const newUrl = URL.createObjectURL(transparentBlob);
      setPreviewImage(newUrl);
      setBgRemoved(true);
      
      // Save back to database if we have a selected asset
      if (selectedAssetId) {
        const existingAsset = await getAsset(selectedAssetId);
        if (existingAsset) {
          existingAsset.image = transparentBlob;
          await saveAsset(existingAsset);
        }
      }
      
      toast.success("Green background removed!", {
        description: "Image now has transparent background for Godot",
      });
    } catch (error) {
      console.error("Failed to remove background:", error);
      toast.error("Failed to remove background");
    } finally {
      setIsRemovingBg(false);
    }
  };

  return (
    <section className="flex-1 flex flex-col bg-[#0A0A0F] p-2">
      {/* Preview Canvas */}
      <div className="flex-1 relative rounded-xl overflow-hidden bg-[#12121A] checkerboard">
        {previewImage ? (
          <img
            src={previewImage}
            alt="Generated character"
            className="relative z-10 w-full h-full object-contain"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="text-center">
              <div className="text-6xl mb-4">🎨</div>
              <p className="text-[#8888A0] text-sm">No character generated yet</p>
              <p className="text-[#555570] text-xs mt-1">Fill in the prompt and click Generate</p>
            </div>
          </div>
        )}

        {/* Reference indicator */}
        {selectedReference && (
          <div className="absolute top-3 left-3 z-20 bg-black/70 backdrop-blur-sm rounded-lg px-3 py-2 flex items-center gap-2">
            <span className="text-xs text-[#8888A0]">Reference:</span>
            <span className="text-xs text-[#E8E8F0]">{selectedReference.name}</span>
            <button
              onClick={onClearReference}
              className="text-[#555570] hover:text-[#E8E8F0]"
            >
              ✕
            </button>
          </div>
        )}

        {/* Action buttons overlay */}
        {previewImage && (
          <div className="absolute bottom-3 right-3 z-20 flex gap-2">
            <button
              onClick={handleRemoveGreenBackground}
              disabled={isRemovingBg}
              className={`rounded-lg px-3 py-2 text-xs transition-colors disabled:opacity-50 ${
                bgRemoved 
                  ? 'bg-green-600/80 text-white' 
                  : 'bg-black/70 backdrop-blur-sm text-[#E8E8F0] hover:bg-black/80'
              }`}
              title="Remove green background for Godot"
            >
              {isRemovingBg ? "⏳ Processing..." : bgRemoved ? "✓ BG Removed" : " Remove Green BG"}
            </button>
          </div>
        )}
      </div>

      {/* Batch Results / Variations Strip */}
      {batchResults.length > 0 && (
        <div className="mt-2 px-2">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-[#555570]">Variations ({batchResults.length})</p>
            <div className="flex gap-2">
              <button
                onClick={onSaveSelected}
                disabled={selectedBatchIndex < 0}
                className="text-[10px] px-2 py-1 rounded bg-green-600/80 hover:bg-green-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                💾 Save Selected
              </button>
              <button
                onClick={onDiscardAll}
                className="text-[10px] px-2 py-1 rounded bg-red-600/80 hover:bg-red-600 text-white"
              >
                🗑️ Discard All
              </button>
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {batchResults.map((result, i) => (
              <button
                key={result.id}
                onClick={() => onSelectBatchResult?.(i)}
                className={`w-16 h-16 rounded-lg flex-shrink-0 overflow-hidden transition-all ${
                  i === selectedBatchIndex
                    ? "ring-2 ring-[#8B5CF6] ring-offset-2 ring-offset-[#0A0A0F]"
                    : "ring-1 ring-[#1a1a2e] hover:ring-[#2a2a3e]"
                }`}
              >
                <img
                  src={result.url}
                  alt={`Variation ${i + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
          <p className="text-[10px] text-[#555570] mt-1">
            Seed: {batchResults[selectedBatchIndex]?.seed ?? '-'}
          </p>
        </div>
      )}
    </section>
  );
}
