import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { BrowserProvider } from 'ethers'
import type { Eip1193Provider } from 'ethers'
import { ensureBscMainnet } from '../lib/chain'

type WalletState = {
  address: string | null
  chainId: string | null
  connecting: boolean
  error: string | null
  provider: BrowserProvider | null
}

type WalletContextValue = WalletState & {
  connect: () => Promise<void>
  disconnect: () => void
  hasMetaMask: boolean
  refreshAccount: () => Promise<void>
}

const WalletContext = createContext<WalletContextValue | null>(null)

function getBrowserEthereum(): Eip1193Provider | null {
  if (typeof window === 'undefined') return null
  const w = window as {
    ethereum?: (Eip1193Provider & { providers?: Eip1193Provider[] }) | undefined
    okxwallet?: Eip1193Provider | undefined
    coinbaseWalletExtension?: Eip1193Provider | undefined
    trustwallet?: Eip1193Provider | undefined
    rabby?: Eip1193Provider | undefined
    binanceChain?: Eip1193Provider | undefined
  }
  const eth = w.ethereum
  if (eth) {
    const providers = (eth as { providers?: Eip1193Provider[] }).providers
    if (Array.isArray(providers) && providers.length > 0) {
      return providers[0] ?? eth
    }
    return eth
  }
  return (
    w.okxwallet ??
    w.coinbaseWalletExtension ??
    w.trustwallet ??
    w.rabby ??
    w.binanceChain ??
    null
  )
}

async function waitForInjectedProvider(
  timeoutMs = 2500
): Promise<Eip1193Provider | null> {
  const existing = getBrowserEthereum()
  if (existing) return existing
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(null)
      return
    }
    const timer = window.setTimeout(() => {
      window.removeEventListener('ethereum#initialized', onInit as EventListener)
      resolve(getBrowserEthereum())
    }, timeoutMs)
    const onInit = () => {
      window.clearTimeout(timer)
      window.removeEventListener('ethereum#initialized', onInit as EventListener)
      resolve(getBrowserEthereum())
    }
    window.addEventListener('ethereum#initialized', onInit as EventListener, {
      once: true,
    })
  })
}

function shortError(e: unknown): string {
  if (e instanceof Error && e.message) return e.message
  if (e && typeof e === 'object' && 'message' in e) {
    const m = (e as { message?: string }).message
    if (m) return m
  }
  return String(e)
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null)
  const [chainId, setChainId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [provider, setProvider] = useState<BrowserProvider | null>(null)
  const [hasMetaMask, setHasMetaMask] = useState<boolean>(() => !!getBrowserEthereum())

  const syncFromEip = useCallback(async (eth: Eip1193Provider, account?: string | null) => {
    const p = new BrowserProvider(eth)
    setProvider(p)
    const net = await p.getNetwork()
    setChainId('0x' + net.chainId.toString(16))
    if (account) {
      setAddress(account)
      return
    }
    const accounts = (await eth.request({ method: 'eth_accounts' })) as string[]
    setAddress(accounts?.[0] ?? null)
  }, [])

  const refreshAccount = useCallback(async () => {
    const eth = await waitForInjectedProvider()
    setHasMetaMask(!!eth)
    if (!eth) {
      setAddress(null)
      setChainId(null)
      setProvider(null)
      return
    }
    try {
      const accounts = (await eth.request({
        method: 'eth_accounts',
      })) as string[]
      if (accounts.length > 0) {
        await ensureBscMainnet(eth)
      }
      await syncFromEip(eth, accounts[0] ?? null)
    } catch {
      setAddress(null)
      setChainId(null)
      setProvider(null)
    }
  }, [syncFromEip])

  useEffect(() => {
    let cleanup: (() => void) | undefined
    void (async () => {
      const eth = await waitForInjectedProvider()
      setHasMetaMask(!!eth)
      if (!eth) return
      const onChain = (...args: unknown[]) =>
        setChainId(typeof args[0] === 'string' ? args[0] : null)
      const onAccounts = (...args: unknown[]) => {
        const a = args[0]
        if (Array.isArray(a) && typeof a[0] === 'string') setAddress(a[0])
        else setAddress(null)
      }
      const e = eth as Eip1193Provider & {
        on: (ev: string, fn: (...args: unknown[]) => void) => void
        removeListener: (ev: string, fn: (...args: unknown[]) => void) => void
      }
      e.on('chainChanged', onChain)
      e.on('accountsChanged', onAccounts)
      queueMicrotask(() => {
        void refreshAccount()
      })
      cleanup = () => {
        e.removeListener('chainChanged', onChain)
        e.removeListener('accountsChanged', onAccounts)
      }
    })()
    return () => {
      cleanup?.()
    }
  }, [refreshAccount])

  const connect = useCallback(async () => {
    setError(null)
    const eth = await waitForInjectedProvider()
    setHasMetaMask(!!eth)
    if (!eth) {
      setError('NO_WALLET_EXTENSION')
      return
    }
    setConnecting(true)
    try {
      const accounts = (await eth.request({
        method: 'eth_requestAccounts',
      })) as string[]
      await ensureBscMainnet(eth)
      await syncFromEip(eth, accounts?.[0] ?? null)
    } catch (e) {
      setError(shortError(e))
    } finally {
      setConnecting(false)
    }
  }, [syncFromEip])

  const disconnect = useCallback(() => {
    // EIP-1193 injected wallets usually cannot be force-disconnected by dApp;
    // we clear local state so user can reconnect/switch account deterministically.
    setAddress(null)
    setChainId(null)
    setProvider(null)
    setError(null)
  }, [])

  const value: WalletContextValue = {
    address,
    chainId,
    connecting,
    error,
    provider,
    connect,
    disconnect,
    hasMetaMask,
    refreshAccount,
  }

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  )
}

/** @see useWallet in same module — also exported for App */
// eslint-disable-next-line react-refresh/only-export-components
export function useWallet(): WalletContextValue {
  const v = useContext(WalletContext)
  if (!v) throw new Error('useWallet must be used within WalletProvider')
  return v
}
