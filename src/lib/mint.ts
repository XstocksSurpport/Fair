import {
  Interface,
  type Signer,
  type TransactionResponse,
  parseEther,
} from 'ethers'

export const NFT_TOTAL_SUPPLY = 1000
export const MINT_PRICE_BNB = '0.2'
export const MINT_PRICE_WEI = parseEther(MINT_PRICE_BNB)

const FALLBACK_MINT_CONTRACT = '0x2cE15a292e376F8D8913D92a4c984952b91A8378'
export const MINT_CONTRACT_ADDRESS =
  import.meta.env.VITE_MINT_CONTRACT_ADDRESS ?? FALLBACK_MINT_CONTRACT

const MINT_ABI = ['function mint(uint256 quantity) payable']
const mintInterface = new Interface(MINT_ABI)

export function getMintCost(quantity: number): bigint {
  return MINT_PRICE_WEI * BigInt(quantity)
}

export function canMintWithContract(): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(MINT_CONTRACT_ADDRESS)
}

export async function sendMintTransaction(
  signer: Signer,
  quantity: number
): Promise<TransactionResponse> {
  if (!canMintWithContract()) {
    throw new Error('未配置有效 NFT 合约地址（VITE_MINT_CONTRACT_ADDRESS）')
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error('Mint 数量必须 >= 1')
  }
  // Use raw transaction to avoid dApp-side estimateGas failure blocking wallet popup.
  return signer.sendTransaction({
    to: MINT_CONTRACT_ADDRESS,
    data: mintInterface.encodeFunctionData('mint', [quantity]),
    value: getMintCost(quantity),
    gasLimit: 300_000n,
  })
}
