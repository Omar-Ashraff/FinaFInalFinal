import { useState, useEffect } from 'react'

export function useDarkMode() {
  const [dark, setDark] = useState(() => localStorage.getItem('markestate_dark_mode') === 'true')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  const toggle = () => {
    const next = !dark
    setDark(next)
    localStorage.setItem('markestate_dark_mode', next)
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light')
  }

  return { dark, toggle }
}
