"use client";

import { useState, useEffect } from "react";
import { useUIStore } from "@/stores/ui.store";
import { toast } from "sonner";
import { getAllAssetMetadata } from "@/services/database.service";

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
  createdAt: string;
}

export default function WorkspacePage() {
  const { selectedAssetId, setSelectedAssetId } = useUIStore();
  const [sprites, setSprites] = useState<SpriteItem[]>([]);
  const [selectedReference, setSelectedReference] = useState<SpriteItem | null>(null);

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
      />
      <GenerationPanel />
    </>
  );
}