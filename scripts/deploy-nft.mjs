import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import solc from 'solc'
import { ethers } from 'ethers'
import dotenv from 'dotenv'

const appRoot = process.cwd()
const workspaceRoot = path.resolve(appRoot, '..')

dotenv.config({ path: path.join(appRoot, '.env') })
dotenv.config({ path: path.join(workspaceRoot, '.env') })

function getRawPrivateKeyFallback() {
  const envPath = path.join(workspaceRoot, '.env')
  if (!fs.existsSync(envPath)) return null
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  const first = (lines[0] || '').trim()
  if (/^0x[a-fA-F0-9]{64}$/.test(first)) return first
  return null
}

const privateKey =
  process.env.DEPLOYER_PRIVATE_KEY ||
  process.env.PRIVATE_KEY ||
  getRawPrivateKeyFallback()
const rpcUrl = process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org'
const baseURI = process.env.NFT_BASE_URI || 'https://api.example.com/fair-metadata/'

if (!privateKey) {
  throw new Error(
    'Missing private key: set DEPLOYER_PRIVATE_KEY/PRIVATE_KEY or place raw private key on first line in workspace .env'
  )
}

const contractPath = path.join(appRoot, 'contracts', 'FairDividendNFT.sol')
const source = fs.readFileSync(contractPath, 'utf8')

const input = {
  language: 'Solidity',
  sources: {
    'FairDividendNFT.sol': { content: source },
  },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: {
      '*': {
        '*': ['abi', 'evm.bytecode'],
      },
    },
  },
}

const output = JSON.parse(solc.compile(JSON.stringify(input)))

if (output.errors?.length) {
  const serious = output.errors.filter((e) => e.severity === 'error')
  if (serious.length) {
    throw new Error(serious.map((e) => e.formattedMessage).join('\n'))
  }
}

const contractData = output.contracts['FairDividendNFT.sol']?.FairDividendNFT
if (!contractData) {
  throw new Error('Compile succeeded but contract artifact not found')
}

const provider = new ethers.JsonRpcProvider(rpcUrl)
const wallet = new ethers.Wallet(privateKey, provider)
const factory = new ethers.ContractFactory(
  contractData.abi,
  contractData.evm.bytecode.object,
  wallet
)

console.log('Deploying contract...')
const contract = await factory.deploy(baseURI)
console.log(`Tx hash: ${contract.deploymentTransaction().hash}`)
await contract.waitForDeployment()
const address = await contract.getAddress()
console.log(`Contract deployed at: ${address}`)

const outDir = path.join(appRoot, 'src', 'generated')
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

const abiPath = path.join(outDir, 'fairDividendNft.abi.json')
fs.writeFileSync(abiPath, JSON.stringify(contractData.abi, null, 2))

const appEnvPath = path.join(appRoot, '.env')
let appEnv = ''
if (fs.existsSync(appEnvPath)) {
  appEnv = fs.readFileSync(appEnvPath, 'utf8')
}
if (/^VITE_MINT_CONTRACT_ADDRESS=.*$/m.test(appEnv)) {
  appEnv = appEnv.replace(
    /^VITE_MINT_CONTRACT_ADDRESS=.*$/m,
    `VITE_MINT_CONTRACT_ADDRESS=${address}`
  )
} else {
  appEnv += `${appEnv.endsWith('\n') || appEnv.length === 0 ? '' : '\n'}VITE_MINT_CONTRACT_ADDRESS=${address}\n`
}
fs.writeFileSync(appEnvPath, appEnv)

console.log(`ABI saved: ${abiPath}`)
console.log(`Updated app env: ${appEnvPath}`)
