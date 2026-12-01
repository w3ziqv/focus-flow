/**
 * Replica documents are scoped to the account and backend that own them, so a
 * pairing made under one account can never merge another account's history.
 * Kept free of imports so storage and the replica can both use it.
 */
export const LEGACY_REPLICA_KEY = 'ff3_replica'

export function replicaStorageKey(uid: string | null, project: string | null): string {
  return `${LEGACY_REPLICA_KEY}_${encodeURIComponent(uid ?? 'local')}_${encodeURIComponent(project ?? 'default')}`
}
