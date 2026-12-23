import { useEffect, useRef, useState } from 'react'

import { useAuth } from '../../hooks/useAuth'

interface GoogleIdentity {
  accounts: {
    id: {
      initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void
      renderButton: (element: HTMLElement, options: Record<string, string>) => void
    }
  }
}

declare global {
  interface Window {
    google?: GoogleIdentity
  }
}

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

function loadGoogleScript(): Promise<GoogleIdentity> {
  return new Promise((resolve, reject) => {
    if (window.google) return resolve(window.google)
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`)
    const script = existing ?? Object.assign(document.createElement('script'), { src: SCRIPT_SRC, async: true })
    script.addEventListener('load', () => (window.google ? resolve(window.google) : reject(new Error('Google script missing'))))
    script.addEventListener('error', () => reject(new Error('Google script failed')))
    if (!existing) document.head.appendChild(script)
  })
}

export default function GoogleSignIn() {
  const { signIn } = useAuth()
  const buttonRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!CLIENT_ID) return
    let active = true
    loadGoogleScript()
      .then((google) => {
        if (!active || !buttonRef.current) return
        google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => {
            setError(null)
            signIn(response.credential).catch(() => setError('Đăng nhập không thành công'))
          },
        })
        google.accounts.id.renderButton(buttonRef.current, { theme: 'outline', size: 'medium', text: 'signin_with', locale: 'vi' })
      })
      .catch(() => active && setError('Không tải được đăng nhập Google'))
    return () => {
      active = false
    }
  }, [signIn])

  if (!CLIENT_ID) return null

  return (
    <div className="flex items-center gap-2">
      {error && <span role="alert" className="text-xs text-amber-200">{error}</span>}
      <div ref={buttonRef} />
    </div>
  )
}
