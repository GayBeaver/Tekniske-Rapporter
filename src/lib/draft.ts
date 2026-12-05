import { db, getMeta, setMeta } from './db'

/**
 * Kladder: ugemte ændringer gemmes løbende i den lokale database,
 * så de overlever genindlæsning, en lukket fane eller en flad batteri.
 * De sendes ikke til serveren, og log ud sletter dem sammen med resten.
 */

const k = (key: string) => `draft:${key}`

export const loadDraft = <T>(key: string) => getMeta<T>(k(key))
export const saveDraft = (key: string, value: unknown) => setMeta(k(key), value)
export const clearDraft = (key: string) => db.meta.delete(k(key))
