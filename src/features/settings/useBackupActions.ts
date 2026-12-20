import { useRef, useState } from 'react'
import { Exporter, type ExportFormat } from '../../lib/exporter'
import type { ImportError } from '../../types'

export type BackupError = NonNullable<ImportError['reason']> | 'invalid' | 'export'

export interface BackupActions {
  pending: ExportFormat | 'import' | null
  result: BackupError | 'restored' | null
  restore: (file: File) => Promise<void>
  download: (format: ExportFormat) => Promise<void>
}

// The operation can outlast the Data section when the user visits another setting.
export function useBackupActions(onImportSuccess?: () => void): BackupActions {
  const [pending, setPending] = useState<BackupActions['pending']>(null)
  const [result, setResult] = useState<BackupActions['result']>(null)
  const busy = useRef(false)

  const run = async (input: ExportFormat | File) => {
    if (busy.current) return
    busy.current = true
    setPending(typeof input === 'string' ? input : 'import')
    setResult(null)
    try {
      if (typeof input === 'string') {
        await Exporter.download(input)
      } else {
        const response = await Exporter.importFile(input)
        if (response.success) {
          setResult('restored')
          onImportSuccess?.()
        } else {
          setResult(response.reason ?? 'invalid')
        }
      }
    } catch {
      setResult(typeof input === 'string' ? 'export' : 'invalid')
    } finally {
      busy.current = false
      setPending(null)
    }
  }

  return { pending, result, restore: run, download: run }
}
