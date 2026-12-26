import { computed, ref, watch } from "vue";
import type { FavoriteArtist } from "../types/music";

export const FAVORITES_STORAGE_KEY = "vue-music-archive:favorites:v1";

function isFavoriteArtist(value: unknown): value is FavoriteArtist {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<FavoriteArtist>;
  return typeof candidate.id === "string" && candidate.id.length > 0 && typeof candidate.name === "string";
}

export function readFavorites(storage: Storage | undefined = globalThis.localStorage): FavoriteArtist[] {
  try {
    const raw = storage?.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: FavoriteArtist[] = [];
    for (const item of parsed) {
      if (!isFavoriteArtist(item) || seen.has(item.id)) continue;
      seen.add(item.id);
      result.push({
        id: item.id,
        name: item.name,
        type: typeof item.type === "string" ? item.type : "",
        country: typeof item.country === "string" ? item.country : "",
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function useFavoriteArtists(storage: Storage | undefined = globalThis.localStorage) {
  const favorites = ref<FavoriteArtist[]>(readFavorites(storage));

  watch(
    favorites,
    (value) => {
      try {
        storage?.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(value));
      } catch {
        // Armazenamento indisponível
      }
    },
    { deep: true },
  );

  const count = computed(() => favorites.value.length);

  function isFavorite(id: string): boolean {
    return favorites.value.some((artist) => artist.id === id);
  }

  function add(artist: FavoriteArtist): boolean {
    if (!artist.id || isFavorite(artist.id)) return false;
    favorites.value = [
      { id: artist.id, name: artist.name, type: artist.type, country: artist.country },
      ...favorites.value,
    ];
    return true;
  }

  function remove(id: string): void {
    favorites.value = favorites.value.filter((artist) => artist.id !== id);
  }

  function toggle(artist: FavoriteArtist): boolean {
    if (isFavorite(artist.id)) {
      remove(artist.id);
      return false;
    }
    return add(artist);
  }

  function clear(): void {
    favorites.value = [];
  }

  return { favorites, count, isFavorite, add, remove, toggle, clear };
}
