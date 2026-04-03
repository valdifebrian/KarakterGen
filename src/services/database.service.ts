import localforage from 'localforage';
import { Asset } from '@/types/asset.types';

// Create separate stores for different data types
const assetStore = localforage.createInstance({
  name: 'KarakterGenDB',
  storeName: 'assets',
  description: 'Generated character assets',
});

const thumbnailStore = localforage.createInstance({
  name: 'KarakterGenDB',
  storeName: 'thumbnails',
  description: 'Asset thumbnails (256x256)',
});

const queueStore = localforage.createInstance({
  name: 'KarakterGenDB',
  storeName: 'queue',
  description: 'Generation queue',
});

const presetStore = localforage.createInstance({
  name: 'KarakterGenDB',
  storeName: 'presets',
  description: 'Generation presets',
});

// ──── ASSET CRUD ────

export async function saveAsset(asset: Asset): Promise<void> {
  const { image, thumbnail, ...metadata } = asset;

  await assetStore.setItem(asset.id, { ...metadata, hasImage: !!image });
  if (image) await assetStore.setItem(`${asset.id}_image`, image);
  if (thumbnail) await thumbnailStore.setItem(asset.id, thumbnail);
}

export async function getAsset(id: string): Promise<Asset | null> {
  const metadata = await assetStore.getItem<Omit<Asset, 'image' | 'thumbnail'>>(id);
  if (!metadata) return null;

  const image = await assetStore.getItem<Blob>(`${id}_image`);
  const thumbnail = await thumbnailStore.getItem<Blob>(id);

  return { ...metadata, image: image || null, thumbnail: thumbnail || null } as Asset;
}

export async function getAllAssetMetadata(): Promise<Omit<Asset, 'image'>[]> {
  const keys = await assetStore.keys();
  const metadataKeys = keys.filter(k => !k.endsWith('_image'));

  const assets = await Promise.all(
    metadataKeys.map(async (key) => {
      const meta = await assetStore.getItem(key) as Record<string, unknown>;
      const thumbnail = await thumbnailStore.getItem(key);
      return { ...(meta || {}), thumbnail: thumbnail || null } as Omit<Asset, 'image'>;
    })
  );

  return assets.sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function deleteAsset(id: string): Promise<void> {
  await assetStore.removeItem(id);
  await assetStore.removeItem(`${id}_image`);
  await thumbnailStore.removeItem(id);
}

export async function updateAsset(id: string, updates: Partial<Asset>): Promise<void> {
  const existing = await assetStore.getItem<Asset>(id);
  if (existing) {
    await assetStore.setItem(id, { ...existing, ...updates, updatedAt: new Date().toISOString() });
  }
}

export async function searchAssets(query: string): Promise<Omit<Asset, 'image'>[]> {
  const allAssets = await getAllAssetMetadata();
  const lowerQuery = query.toLowerCase();

  return allAssets.filter(asset =>
    asset.name.toLowerCase().includes(lowerQuery) ||
    (asset as any).positivePrompt?.toLowerCase().includes(lowerQuery) ||
    asset.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
  );
}

export async function getAssetsByFolder(folder: string): Promise<Omit<Asset, 'image'>[]> {
  const allAssets = await getAllAssetMetadata();
  return allAssets.filter(asset => asset.folder === folder);
}

export async function getFavoriteAssets(): Promise<Omit<Asset, 'image'>[]> {
  const allAssets = await getAllAssetMetadata();
  return allAssets.filter(asset => asset.isFavorite);
}

export async function getStorageUsage(): Promise<{ used: number; available: number }> {
  if (navigator.storage && navigator.storage.estimate) {
    const estimate = await navigator.storage.estimate();
    return {
      used: estimate.usage || 0,
      available: estimate.quota || 0,
    };
  }
  return { used: 0, available: 0 };
}

// ──── QUEUE CRUD ────

export async function saveQueueItem(item: { id: string; [key: string]: unknown }): Promise<void> {
  await queueStore.setItem(item.id, item);
}

export async function getQueueItem(id: string): Promise<Record<string, unknown> | null> {
  return await queueStore.getItem(id) as Record<string, unknown> | null;
}

export async function getAllQueueItems(): Promise<Record<string, unknown>[]> {
  const keys = await queueStore.keys();
  const items = await Promise.all(
    keys.map(key => queueStore.getItem(key))
  );
  return items.filter(Boolean) as Record<string, unknown>[];
}

export async function deleteQueueItem(id: string): Promise<void> {
  await queueStore.removeItem(id);
}

export async function clearQueue(): Promise<void> {
  const keys = await queueStore.keys();
  await Promise.all(keys.map(key => queueStore.removeItem(key)));
}

// ──── PRESET CRUD ────

export async function savePreset(preset: { id: string; [key: string]: unknown }): Promise<void> {
  await presetStore.setItem(preset.id, preset);
}

export async function getAllPresets(): Promise<Record<string, unknown>[]> {
  const keys = await presetStore.keys();
  const items = await Promise.all(
    keys.map(key => presetStore.getItem(key))
  );
  return items.filter(Boolean) as Record<string, unknown>[];
}

export async function deletePreset(id: string): Promise<void> {
  await presetStore.removeItem(id);
}