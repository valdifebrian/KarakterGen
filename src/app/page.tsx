"use client";

import { useState, useEffect, useCallback } from "react";
import { useUIStore } from "@/stores/ui.store";
import { toast } from "sonner";
import { getAllAssetMetadata, saveAsset } from "@/services/database.service";
import { generateThumbnail } from "@/lib/image-processing";
import { v4 as uuidv4 } from "uuid";
import type { Asset } from "@/types/asset.types";

import { SpritesGallery } from "@/components/SpritesGallery";
import { PreviewCanvas } from "@/components/PreviewCanvas";
import { GenerationPanel } from "@/components/GenerationPanel";

export interface SpriteItem {
  id: string;
  name: string;
  thumbnail: Blob | null;
  thumbnailUrl: string;
  prompt: string;
  seed: number;
  width: number;
  height: number;
  createdAt: string;
}

export interface BatchResult {
  id: string;
  blob: Blob;
  url: string;
  seed: number;
  thumbnail: Blob | null;
}

export default function WorkspacePage() {
  const { selectedAssetId, setSelectedAssetId, setPreviewImage } = useUIStore();
  const [sprites, setSprites] = useState<SpriteItem[]>([]);
  const [selectedReference, setSelectedReference] = useState<SpriteItem | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [selectedBatchIndex, setSelectedBatchIndex] = useState<number>(-1);

  // Load sprites from database on mount
  useEffect(() => {
    loadSprites();

    // Listen for spritesUpdated event from GenerationPanel
    const handleSpritesUpdate = () => loadSprites();
    window.addEventListener('spritesUpdated', handleSpritesUpdate);

    return () => window.removeEventListener('spritesUpdated', handleSpritesUpdate);
  }, []);

  const loadSprites = async () => {
    try {
      const metadata = await getAllAssetMetadata();
      const spriteItems: SpriteItem[] = metadata.map((asset) => ({
        id: asset.id,
        name: asset.name,
        thumbnail: asset.thumbnail,
        thumbnailUrl: asset.thumbnail ? URL.createObjectURL(asset.thumbnail) : "",
        prompt: (asset as any).positivePrompt || "",
        seed: asset.seed,
        width: (asset as any).width || 1024,
        height: (asset as any).height || 1536,
        createdAt: asset.createdAt,
      }));
      setSprites(spriteItems);
    } catch (error) {
      console.error("Failed to load sprites:", error);
    }
  };

  const handleSelectReference = (sprite: SpriteItem) => {
    setSelectedReference(sprite);
    setSelectedAssetId(sprite.id);
    toast.info(`Selected reference: ${sprite.name}`);
  };

  const handleClearReference = () => {
    setSelectedReference(null);
    setSelectedAssetId(null);
  };

  const handleSelectBatchResult = useCallback((index: number) => {
    setSelectedBatchIndex(index);
    setPreviewImage(batchResults[index].url);
  }, [batchResults, setPreviewImage]);

  const handleSaveSelected = useCallback(async () => {
    if (selectedBatchIndex < 0 || !batchResults[selectedBatchIndex]) {
      toast.error("No image selected");
      return;
    }

    const selected = batchResults[selectedBatchIndex];
    try {
      const assetId = uuidv4();
      const dbAsset: Asset = {
        id: assetId,
        name: `Sprite_${Date.now()}`,
        slug: `sprite-${Date.now()}`,
        thumbnail: selected.thumbnail,
        image: selected.blob,
        imageWidth: 1536,
        imageHeight: 2304,
        fileSizeBytes: selected.blob.size,
        positivePrompt: selectedReference?.prompt || "",
        negativePrompt: "",
        width: 1536,
        height: 2304,
        seed: selected.seed,
        cfgScale: 5.5,
        steps: 30,
        sampler: "euler_ancestral",
        scheduler: "normal",
        denoise: 1.0,
        model: "loxsMixPixmania_PixmaniaV30.safetensors",
        vae: "default",
        generationMode: "text-to-image",
        controlnetConfig: null,
        referenceImage: null,
        version: 1,
        parentAssetId: null,
        tags: [],
        folder: "default",
        isFavorite: false,
        rating: 0,
        comfyuiPromptId: "",
        comfyuiOutputFilename: "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        metadata: {},
      };

      await saveAsset(dbAsset);
      setSelectedAssetId(assetId);
      window.dispatchEvent(new CustomEvent('spritesUpdated'));

      toast.success("Saved to database!", {
        description: `Saved as ${dbAsset.name}`,
      });

      // Clear batch results after saving
      setBatchResults([]);
      setSelectedBatchIndex(-1);
      setPreviewImage(null);
    } catch (error) {
      console.error("Save failed:", error);
      toast.error("Failed to save");
    }
  }, [selectedBatchIndex, batchResults, selectedReference, setSelectedAssetId, setPreviewImage]);

  const handleDiscardAll = useCallback(() => {
    batchResults.forEach(r => URL.revokeObjectURL(r.url));
    setBatchResults([]);
    setSelectedBatchIndex(-1);
    setPreviewImage(null);
    toast.info("Discarded all variations");
  }, [batchResults, setPreviewImage]);

  // Expose batch functions to GenerationPanel via custom events
  useEffect(() => {
    const handleBatchComplete = (e: CustomEvent<BatchResult[]>) => {
      setBatchResults(e.detail);
      setSelectedBatchIndex(0);
      if (e.detail.length > 0) {
        setPreviewImage(e.detail[0].url);
      }
    };
    window.addEventListener('batchComplete', handleBatchComplete as EventListener);
    return () => window.removeEventListener('batchComplete', handleBatchComplete as EventListener);
  }, [setPreviewImage]);

  return (
    <>
      <SpritesGallery 
        sprites={sprites} 
        selectedAssetId={selectedAssetId} 
        onSelectReference={handleSelectReference}
        onUnselect={handleClearReference}
        onRefresh={loadSprites}
      />
      <PreviewCanvas 
        selectedReference={selectedReference} 
        onClearReference={handleClearReference}
        batchResults={batchResults}
        selectedBatchIndex={selectedBatchIndex}
        onSelectBatchResult={handleSelectBatchResult}
        onSaveSelected={handleSaveSelected}
        onDiscardAll={handleDiscardAll}
      />
      <GenerationPanel />
    </>
  );
}
