import { useState } from "react";
import { SpriteItem } from "@/app/page";
import { deleteAsset } from "@/services/database.service";
import { toast } from "sonner";

interface SpritesGalleryProps {
  sprites: SpriteItem[];
  selectedAssetId: string | null;
  onSelectReference: (sprite: SpriteItem) => void;
  onUnselect: () => void;
  onRefresh: () => void;
}

export function SpritesGallery({ sprites, selectedAssetId, onSelectReference, onUnselect, onRefresh }: SpritesGalleryProps) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; spriteId: string } | null>(null);
  const [importing, setImporting] = useState(false);

  const handleDelete = async (spriteId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete this sprite? This cannot be undone.")) {
      try {
        await deleteAsset(spriteId);
        toast.success("Sprite deleted");
        onRefresh();
      } catch (error) {
        toast.error("Failed to delete sprite");
      }
    }
    setContextMenu(null);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setImporting(true);
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;

        const blob = await file.arrayBuffer().then(buf => new Blob([buf], { type: file.type }));
        const id = crypto.randomUUID();
        const name = file.name.replace(/\.[^.]+$/, '');

        // Store in IndexedDB
        const assetStore = (await import('localforage')).default.createInstance({
          name: 'KarakterGenDB',
          storeName: 'assets',
        });
        const thumbnailStore = (await import('localforage')).default.createInstance({
          name: 'KarakterGenDB',
          storeName: 'thumbnails',
        });

        // Generate thumbnail
        const img = await createImageFromBlob(blob);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (ctx) {
          canvas.width = 256;
          canvas.height = 256;
          const scale = Math.max(256 / img.width, 256 / img.height);
          const x = (img.width - 256 / scale) / 2;
          const y = (img.height - 256 / scale) / 2;
          ctx.drawImage(img, x, y, 256 / scale, 256 / scale, 0, 0, 256, 256);
          const thumbBlob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.8));
          if (thumbBlob) await thumbnailStore.setItem(id, thumbBlob);
        }

        await assetStore.setItem(id, {
          id,
          name,
          hasImage: true,
          positivePrompt: 'Imported',
          negativePrompt: '',
          width: img.width,
          height: img.height,
          seed: 0,
          cfgScale: 0,
          steps: 0,
          sampler: '',
          scheduler: '',
          denoise: 0,
          model: 'imported',
          vae: 'default',
          generationMode: 'imported',
          controlnetConfig: null,
          referenceImage: null,
          version: 1,
          parentAssetId: null,
          tags: ['imported'],
          folder: 'default',
          isFavorite: false,
          rating: 0,
          comfyuiPromptId: '',
          comfyuiOutputFilename: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          metadata: {},
        });
        await assetStore.setItem(`${id}_image`, blob);
      }
      toast.success(`Imported ${files.length} image(s)`);
      onRefresh();
    } catch (error) {
      console.error('Import failed:', error);
      toast.error('Failed to import images');
    } finally {
      setImporting(false);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, spriteId: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, spriteId });
  };

  const closeContextMenu = () => setContextMenu(null);

  return (
    <aside className="w-80 flex flex-col bg-[#0A0A0F] border-r border-[#1a1a2e] shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#1a1a2e]">
        <h2 className="text-sm font-semibold">Sprites</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#555570]">{sprites.length} items</span>
          {selectedAssetId && (
            <button
              onClick={onUnselect}
              className="text-[10px] text-red-400 hover:text-red-300 px-2 py-0.5 rounded bg-red-400/10 hover:bg-red-400/20 transition-colors"
              title="Unselect sprite"
            >
              ✕ Clear
            </button>
          )}
          <label
            className="text-[10px] text-blue-400 hover:text-blue-300 px-2 py-0.5 rounded bg-blue-400/10 hover:bg-blue-400/20 transition-colors cursor-pointer"
            title="Import images"
          >
            📥 Import
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImport}
              className="hidden"
              disabled={importing}
            />
          </label>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3" onClick={closeContextMenu}>
        {sprites.length === 0 ? (
          <div className="text-center py-8 text-[#555570] text-xs">
            <div className="text-3xl mb-3">📁</div>
            <p>No sprites yet.</p>
            <p className="mt-1">Generate your first character!</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {sprites.map((sprite) => (
              <div
                key={sprite.id}
                className={`rounded-lg overflow-hidden cursor-pointer transition-all group relative ${
                  sprite.id === selectedAssetId
                    ? "ring-2 ring-[#8B5CF6]"
                    : "ring-1 ring-[#1a1a2e] hover:ring-[#2a2a3e]"
                }`}
                onClick={() => onSelectReference(sprite)}
                onContextMenu={(e) => handleContextMenu(e, sprite.id)}
              >
                {sprite.thumbnailUrl ? (
                  <img
                    src={sprite.thumbnailUrl}
                    alt={sprite.name}
                    className="w-full aspect-square object-cover bg-[#12121A]"
                  />
                ) : (
                  <div className="w-full aspect-square bg-[#12121A] flex items-center justify-center">
                    <span className="text-2xl">🎭</span>
                  </div>
                )}
                {/* Delete button on hover */}
                <button
                  onClick={(e) => handleDelete(sprite.id, e)}
                  className="absolute top-1 right-1 w-5 h-5 bg-red-500/80 hover:bg-red-500 rounded-full flex items-center justify-center text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Delete sprite"
                >
                  ✕
                </button>
                <div className="px-2 py-1.5 bg-[#12121A]">
                  <p className="text-xs text-[#E8E8F0] truncate">{sprite.name}</p>
                  <p className="text-[10px] text-[#555570]">Seed: {sprite.seed}</p>
                </div>
                {/* Hover tooltip - file type and resolution */}
                <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                  <div className="text-center">
                    <p className="text-[10px] text-[#8888A0] font-mono">PNG</p>
                    <p className="text-xs text-white font-semibold">{sprite.width}×{sprite.height}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-[#1a1a2e] border border-[#2a2a3e] rounded-lg shadow-xl py-1 min-w-[120px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button
            onClick={(e) => handleDelete(contextMenu.spriteId, e)}
            className="w-full text-left px-3 py-2 text-xs text-red-400 hover:bg-red-400/10 transition-colors"
          >
            🗑️ Delete
          </button>
        </div>
      )}
    </aside>
  );
}

function createImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(blob);
  });
}
