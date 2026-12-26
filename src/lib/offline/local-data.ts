/**
 * Everything Pulsera keeps on the device for a signed-in user: the offline notes
 * database, cached app pages in the service worker and small UI preferences.
 * Cleared on sign-out so the next person using the browser sees nothing.
 */
export const LOCAL_DB_NAME = "pulsera";
const LOCAL_STORAGE_PREFIX = "pulsera:";

export async function clearLocalUserData() {
  if (typeof window === "undefined") return;

  try {
    const { localDb } = await import("./db");
    await localDb.delete();
  } catch {
    // The database may not exist yet.
  }

  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(LOCAL_STORAGE_PREFIX) && !key.startsWith(`${LOCAL_STORAGE_PREFIX}device:`)) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage can be unavailable in private mode.
  }

  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    registration?.active?.postMessage({ type: "CLEAR_USER_CACHES" });
  } catch {
    // No service worker registered.
  }
}

export function localKey(name: string) {
  return `${LOCAL_STORAGE_PREFIX}${name}`;
}
