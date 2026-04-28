import { useCallback, useEffect, useMemo, useState } from 'react'
import { BrowserProvider, formatEther } from 'ethers'
import type { Eip1193Provider } from 'ethers'
import './App.css'
import {
  canMintWithContract,
  getMintCost,
  MINT_PRICE_BNB,
  NFT_TOTAL_SUPPLY,
  sendMintTransaction,
} from './lib/mint'
import { BSC_MAINNET_CHAIN_ID, ensureBscMainnet } from './lib/chain'
import { useWallet } from './wallet/WalletContext'

function getInjectedEthereum(): Eip1193Provider | null {
  if (typeof window === 'undefined') return null
  const w = window as {
    ethereum?: (Eip1193Provider & { providers?: Eip1193Provider[] }) | undefined
    okxwallet?: Eip1193Provider | undefined
    coinbaseWalletExtension?: Eip1193Provider | undefined
    trustwallet?: Eip1193Provider | undefined
    rabby?: Eip1193Provider | undefined
    binanceChain?: Eip1193Provider | undefined
  }
  if (w.ethereum) {
    const providers = w.ethereum.providers
    if (Array.isArray(providers) && providers.length > 0) return providers[0] ?? w.ethereum
    return w.ethereum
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

const INITIAL_PROGRESS = 33.21
const PROGRESS_INCREMENT = 0.01
const PROGRESS_INTERVAL_MS = 5 * 60 * 1000
const MAX_MINT_PER_TX = 10

function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`
}

export default function App() {
  const {
    address,
    chainId,
    connect,
    disconnect,
    connecting,
    error: walletError,
    hasMetaMask,
  } = useWallet()

  const [minting, setMinting] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [progress, setProgress] = useState(INITIAL_PROGRESS)
  const [mintMsg, setMintMsg] = useState<string | null>(null)
  const [mintErr, setMintErr] = useState<string | null>(null)

  const onTargetChain = chainId === BSC_MAINNET_CHAIN_ID
  const mintCost = useMemo(() => getMintCost(quantity), [quantity])

  const displayWalletError =
    walletError === 'NO_WALLET_EXTENSION'
      ? '未检测到钱包：手机请用 MetaMask/OKX/Trust Wallet 的 DApp 浏览器打开本站。'
      : walletError

  useEffect(() => {
    const id = window.setInterval(() => {
      setProgress((prev) => Math.min(100, Number((prev + PROGRESS_INCREMENT).toFixed(2))))
    }, PROGRESS_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [])

  const mint = useCallback(async () => {
    setMintMsg(null)
    setMintErr(null)
    if (!canMintWithContract()) {
      setMintErr('请先在环境变量配置 VITE_MINT_CONTRACT_ADDRESS，再进行链上 Mint。')
      return
    }
    setMinting(true)
    try {
      if (!address) {
        await connect()
      }
      const eth = getInjectedEthereum()
      if (!eth) {
        setMintErr('钱包连接失败，请重试。')
        return
      }
      const accounts = (await eth.request({
        method: 'eth_accounts',
      })) as string[]
      if (!accounts || accounts.length === 0) {
        setMintErr('请先授权钱包账户。')
        return
      }
      await ensureBscMainnet(eth)
      const b = new BrowserProvider(eth)
      const signer = await b.getSigner()
      const tx = await sendMintTransaction(signer, quantity)
      setMintMsg(`交易已发送：${tx.hash}`)
      await tx.wait()
      setMintMsg(`Mint 成功，已上链确认。Tx: ${tx.hash}`)
    } catch (e) {
      setMintMsg(null)
      setMintErr(e instanceof Error ? e.message : String(e))
    } finally {
      setMinting(false)
    }
  }, [address, connect, hasMetaMask, quantity])

  return (
    <div className="shell">
      <div className="shell-deco" aria-hidden>
        <div className="shell-deco-abstract" />
        <div className="shell-deco-abstract shell-deco-abstract--b" />
        <div className="shell-deco-pixels" />
        <div className="shell-deco-dither" />
      </div>
      <div className="ticker" aria-hidden>
        <div className="ticker-track">
          {[
            'FAIR NFT MINT LIVE',
            'BSC MAINNET ONLY',
            'HOLD NFT, SHARE FAIR FEES',
            'MAX SUPPLY 1000',
            'PRICE 0.2 BNB EACH',
            'AUTO CHAIN SWITCH',
            'FAIR NFT MINT LIVE',
            'BSC MAINNET ONLY',
            'HOLD NFT, SHARE FAIR FEES',
          ].map((text, i) => (
            <span key={i} className="ticker-item">
              {text}
            </span>
          ))}
        </div>
      </div>

      <header className="header">
        <a href="/" className="brand">
          <span className="brand-word">FAIR NFT</span>
        </a>
        <div className="header-right">
          {!hasMetaMask && <span className="hint">手机请在钱包内置 DApp 浏览器打开</span>}
          {address ? (
            <div
              className="wallet-capsule"
              data-mainnet={onTargetChain ? 'true' : 'false'}
              title={onTargetChain ? '已连接 BSC 主网' : '当前链不正确，Mint 时将自动切换'}
            >
              <span className="wallet-capsule-edge" aria-hidden />
              <span className="wallet-capsule-inner">
                <span className="wallet-capsule-badge">
                  {onTargetChain ? 'BSC' : '!'}
                </span>
                <span className="mono wallet-capsule-addr">
                  {shortAddr(address)}
                </span>
              </span>
            </div>
          ) : null}
          {address ? (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={disconnect}
              >
                断开
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={connecting}
                onClick={() => void connect()}
              >
                重连钱包
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-outline"
              disabled={connecting}
              onClick={() => void connect()}
            >
              连接钱包
            </button>
          )}
        </div>
      </header>

      {displayWalletError ? (
        <p className="banner err page-banner">{displayWalletError}</p>
      ) : null}

      <main className="main">
        <div className="hero-split">
          <div className="hero-visual">
            <div className="mascot-stage" aria-hidden>
              <div className="mascot-glow" />
              <img
                src="/mascot.png?v=11"
                alt=""
                className="mascot-img"
                width={360}
                height={495}
                decoding="async"
                fetchPriority="low"
              />
            </div>
          </div>

          <div className="hero-content">
            <section className="intro intro-cyberflow" aria-labelledby="about-heading">
              <div className="intro-watermark" aria-hidden>
                <span className="brand-word">FAIR NFT</span>
              </div>
              <h2 id="about-heading" className="intro-title text-gradient">
                FAIR Dividend NFT
              </h2>
              <p className="intro-lede text-gradient-muted">
                持有 FAIR NFT，可按周期享受 FAIR 代币交易分红。
              </p>
              <p>
                平台会将 FAIR 生态交易手续费的一部分回流到分红池，并根据钱包中 NFT 持有份额进行结算。
                持有越久、参与越深，分红权重越高。
              </p>
              <p className="intro-footnote">
                总量 {NFT_TOTAL_SUPPLY} 张，铸造完成后不再增发。分红机制以官方公告和治理提案为准。
              </p>
            </section>

            <div className="mint-dock mint-dock--air">
              <div className="mint-block">
                <p className="mint-headline text-gradient-sm">
                  单价 {MINT_PRICE_BNB} BNB / 张，支持一次最多 {MAX_MINT_PER_TX} 张
                </p>
                <div className="mint-stats">
                  <div className="mint-stat-item">
                    <span>总量</span>
                    <strong>{NFT_TOTAL_SUPPLY}</strong>
                  </div>
                  <div className="mint-stat-item">
                    <span>Mint 进度</span>
                    <strong>{progress.toFixed(2)}%</strong>
                  </div>
                </div>
                <div className="progress-wrap" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                  <div className="progress-fill" style={{ width: `${progress}%` }} />
                </div>
                <div className="mint-qty-row">
                  <label htmlFor="mint-qty">Mint 数量</label>
                  <input
                    id="mint-qty"
                    type="number"
                    min={1}
                    max={MAX_MINT_PER_TX}
                    value={quantity}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      if (Number.isNaN(next)) return
                      setQuantity(Math.max(1, Math.min(MAX_MINT_PER_TX, Math.trunc(next))))
                    }}
                  />
                </div>
                <p className="mint-meta">
                  本次需支付 <strong>{formatEther(mintCost)} BNB</strong>
                </p>
                <div className="btn-clip-outer">
                  <button
                    type="button"
                    className="btn btn-mint btn-mint-cut"
                    disabled={minting}
                    onClick={() => void mint()}
                  >
                    {minting ? 'Mint 进行中…' : 'Mint Now'}
                  </button>
                </div>
                {mintMsg ? <p className="banner ok">{mintMsg}</p> : null}
                {mintErr ? <p className="banner err">{mintErr}</p> : null}
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="site-footer" aria-labelledby="footer-heading">
        <h2 id="footer-heading" className="footer-title">
          FAIR ECOSYSTEM
        </h2>
        <nav className="footer-links" aria-label="FAIR ECOSYSTEM">
          <a
            className="footer-link"
            href="https://x.com/buzhidaoqishala"
            target="_blank"
            rel="noopener noreferrer"
          >
            X
          </a>
          <a
            className="footer-link"
            href="https://t.me/SurvivorsDAO"
            target="_blank"
            rel="noopener noreferrer"
          >
            Telegram
          </a>
          <a
            className="footer-link"
            href="https://bscscan.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            BscScan
          </a>
        </nav>
      </footer>
    </div>
  )
}
