# GemBet

GemBet challenges players to mine encrypted gems and appraise their hidden values using imprecise tools before deciding whether to cut them open or sell to an NPC. Each gem stores its true value (0-127) as an encrypted `euint32` on-chain using FHEVM, keeping it hidden until revealed. Players choose from three appraisal tools with different precision levels and costs: Tool A adds noise within ±30, Tool B within ±15, and Tool C within ±5. All noise generation happens through encrypted homomorphic operations (`FHE.add`, `FHE.sub`) directly on encrypted values, ensuring the true gem value remains concealed during computation. After receiving noisy encrypted feedback, players decrypt the range estimates off-chain and make strategic decisions. Cutting a gem reveals its true value and awards `value × 0.01 ETH`, while selling guarantees 0.4 ETH but may miss high-value gems. The game demonstrates FHEVM's capabilities for encrypted state management, homomorphic arithmetic, and selective decryption authorization, creating a strategic game where information asymmetry drives decision-making while maintaining cryptographic privacy throughout the gameplay cycle.

## Project Structure

- `fhevm-hardhat-template/` - Smart contracts and deployment scripts
- `gem-bet-frontend/` - Next.js frontend application

## Tech Stack

- **Smart Contracts**: Solidity, FHEVM, Hardhat
- **Frontend**: Next.js, React, TypeScript, Tailwind CSS
- **Blockchain**: Ethereum (Sepolia testnet)

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- MetaMask or compatible wallet

### Installation

1. Clone the repository
2. Install dependencies for contracts:
   ```bash
   cd fhevm-hardhat-template
   npm install
   ```

3. Install dependencies for frontend:
   ```bash
   cd gem-bet-frontend
   npm install
   ```

### Development

#### Smart Contracts

```bash
cd fhevm-hardhat-template
npx hardhat compile
npx hardhat test
npx hardhat deploy --network sepolia
```

#### Frontend

```bash
cd gem-bet-frontend
npm run dev
```

## License

MIT



