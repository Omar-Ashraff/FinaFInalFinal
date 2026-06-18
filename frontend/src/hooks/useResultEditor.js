import { useCallback, useEffect, useRef, useState } from 'react'
import { patchResult, getOriginalResult } from '../api'
import { setAtPath, getAtPath } from '../lib/paths'

/**
 * Owns the editable pipeline result. Edits update React state instantly and
 * are persisted to the backend (PipelineJob.result) with a 1s debounce, so the
 * PDF report and exports always reflect what the user sees.
 */
export default function useResultEditor(result, setResult, jobId) {
  const [saveState, setSaveState] = useState('saved')   // saved | saving | error | local
  const [original, setOriginal]   = useState(null)
  const latest = useRef(result)
  const timer  = useRef(null)
  useEffect(() => { latest.current = result }, [result])
  useEffect(() => () => clearTimeout(timer.current), [])

  const flush = useCallback(async () => {
    if (!jobId) { setSaveState('local'); return }
    try {
      setSaveState('saving')
      await patchResult(jobId, latest.current)
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }, [jobId])

  const updateAt = useCallback((path, value) => {
    setResult(prev => {
      const next = setAtPath(prev, path, value)
      latest.current = next
      return next
    })
    clearTimeout(timer.current)
    setSaveState(jobId ? 'saving' : 'local')
    timer.current = setTimeout(flush, 1000)
  }, [flush, jobId, setResult])

  const loadOriginal = useCallback(async () => {
    if (original || !jobId) return original
    try {
      const o = await getOriginalResult(jobId)
      setOriginal(o)
      return o
    } catch {
      return null
    }
  }, [original, jobId])

  const originalAt = useCallback(
    (path) => (original ? getAtPath(original, path) : undefined),
    [original],
  )

  const resetAll = useCallback(async () => {
    const o = await loadOriginal()
    if (o) {
      setResult(o)
      latest.current = o
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 200)
    }
  }, [loadOriginal, setResult, flush])

  return { updateAt, saveState, loadOriginal, originalAt, resetAll }
}
