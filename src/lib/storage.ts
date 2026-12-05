/**
 * Bed browseren om fast lager, så offline-data (sager, skader og fotos der ikke er sendt endnu)
 * ikke ryddes væk, når enheden mangler plads eller appen ikke har været brugt i et stykke tid.
 * Safari giver normalt kun fast lager, når appen er lagt på hjemmeskærmen.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  try {
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export async function storageInfo() {
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted().catch(() => false) : false
  const est = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => null) : null
  return { persisted, usage: est?.usage ?? null, quota: est?.quota ?? null }
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} kB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(1).replace('.', ',')} GB`
}
