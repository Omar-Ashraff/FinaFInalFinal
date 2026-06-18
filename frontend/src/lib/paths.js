export function setAtPath(obj, path, value) {
  if (path.length === 0) return value
  const [head, ...rest] = path
  const copy = Array.isArray(obj) ? [...obj] : { ...(obj || {}) }
  copy[head] = setAtPath(obj?.[head], rest, value)
  return copy
}

export function getAtPath(obj, path) {
  return path.reduce((acc, key) => (acc == null ? undefined : acc[key]), obj)
}
