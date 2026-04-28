import type { Eip1193Provider } from 'ethers'

export const BSC_MAINNET_CHAIN_ID = '0x38'
export const BSC_MAINNET_NAME = 'BNB Smart Chain'

const DEFAULT_BSC_RPC = 'https://bsc-dataseed.binance.org'

/**
 * 确保钱包已切到 BSC 主网；若未添加该网络则先添加再切换
 */
export async function ensureBscMainnet(
  ethereum: Eip1193Provider
): Promise<void> {
  const id = await ethereum.request({ method: 'eth_chainId' })
  if (id === BSC_MAINNET_CHAIN_ID) return
  const rpc = import.meta.env.VITE_BSC_RPC_URL || DEFAULT_BSC_RPC
  try {
    await ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BSC_MAINNET_CHAIN_ID }],
    })
  } catch (err) {
    const code = (err as { code?: number }).code
    if (code === 4902) {
      await ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: BSC_MAINNET_CHAIN_ID,
            chainName: 'BNB Smart Chain',
            nativeCurrency: {
              name: 'BNB',
              symbol: 'BNB',
              decimals: 18,
            },
            rpcUrls: [rpc],
            blockExplorerUrls: ['https://bscscan.com'],
          },
        ],
      })
      return
    }
    throw err
  }
}
