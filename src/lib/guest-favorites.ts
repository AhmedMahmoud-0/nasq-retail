const STORAGE_KEY = "nasq:guest-favorites:v1";
const MAX_GUEST_FAVORITES = 100;

export function parseGuestFavoriteIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return Array.from(new Set(value.filter((item): item is string =>
      typeof item === "string" && item.trim().length > 0 && item.length <= 64,
    ))).slice(0, MAX_GUEST_FAVORITES);
  } catch {
    return [];
  }
}

export function readGuestFavoriteIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return parseGuestFavoriteIds(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function writeGuestFavoriteIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const normalized = Array.from(new Set(ids)).slice(0, MAX_GUEST_FAVORITES);
    if (normalized.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private browsing; the current UI action still completes.
  }
}

export function addGuestFavoriteId(productId: string) {
  writeGuestFavoriteIds([...readGuestFavoriteIds(), productId]);
}

export function removeGuestFavoriteId(productId: string) {
  writeGuestFavoriteIds(readGuestFavoriteIds().filter((id) => id !== productId));
}

export async function mergeGuestFavorites(): Promise<void> {
  if (typeof window === "undefined") return;
  const ids = readGuestFavoriteIds();
  if (!ids.length) return;

  const remaining: string[] = [];
  for (const productId of ids) {
    try {
      const response = await fetch("/api/account/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      if (!response.ok && response.status !== 404) remaining.push(productId);
    } catch {
      remaining.push(productId);
    }
  }
  writeGuestFavoriteIds(remaining);
}
