export async function register() {
  const { isOfflinePreview } = await import("./lib/testing/offline-preview");
  isOfflinePreview(); // reject accidental production activation before serving pages
}
