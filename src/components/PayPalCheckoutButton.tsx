import { useEffect, useRef, useState } from 'react'
import { paymentsApi } from '@/lib/api'

interface PayPalButtonsOptions {
  createOrder: () => Promise<string>
  onApprove: (data: { orderID: string }) => Promise<void>
  onCancel: () => void
  onError: (error: unknown) => void
}

interface PayPalNamespace {
  Buttons: (options: PayPalButtonsOptions) => {
    render: (container: HTMLElement) => Promise<void>
  }
}

declare global {
  interface Window {
    paypal?: PayPalNamespace
  }
}

type PayPalCheckoutButtonProps = PayPalButtonsOptions

let sdkPromise: Promise<PayPalNamespace> | null = null

function loadPayPalSdk(clientId: string): Promise<PayPalNamespace> {
  if (window.paypal) return Promise.resolve(window.paypal)
  if (sdkPromise) return sdkPromise

  const script = document.createElement('script')
  script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&intent=capture&components=buttons`
  script.async = true
  script.dataset.paypalSdk = 'true'

  sdkPromise = new Promise<PayPalNamespace>((resolve, reject) => {
    script.onload = () => {
      if (window.paypal) resolve(window.paypal)
      else reject(new Error('PayPal SDK loaded without its button API.'))
    }
    script.onerror = () => reject(new Error('Could not load the PayPal checkout SDK.'))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    sdkPromise = null
    script.remove()
    throw error
  })

  return sdkPromise
}

export default function PayPalCheckoutButton(props: PayPalCheckoutButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const callbacksRef = useRef(props)
  const [setupError, setSetupError] = useState<string | null>(null)
  callbacksRef.current = props

  useEffect(() => {
    let active = true

    const renderButtons = async () => {
      try {
        const { clientId } = await paymentsApi.paypalConfig()
        const paypal = await loadPayPalSdk(clientId)
        const container = containerRef.current
        if (!active || !container) return

        await paypal.Buttons({
          createOrder: () => callbacksRef.current.createOrder(),
          onApprove: data => callbacksRef.current.onApprove(data),
          onCancel: () => callbacksRef.current.onCancel(),
          onError: error => callbacksRef.current.onError(error),
        }).render(container)
      } catch (error) {
        if (active) {
          setSetupError(error instanceof Error ? error.message : 'Could not initialize PayPal checkout.')
        }
      }
    }

    void renderButtons()
    return () => {
      active = false
      if (containerRef.current) containerRef.current.replaceChildren()
    }
  }, [])

  return (
    <div className="space-y-2">
      <div ref={containerRef} />
      {setupError && <p role="alert" className="text-xs text-red-600">{setupError}</p>}
    </div>
  )
}
