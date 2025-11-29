"use client";

import { useState } from "react";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useGemBet } from "@/hooks/gem/useGemBet";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function MinePage() {
  const router = useRouter();
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const {
    instance: fhevmInstance,
    status: fhevmStatus,
    error: fhevmError,
  } = useFhevm({
    provider,
    chainId,
    initialMockChains,
    enabled: true,
  });

  const gemBet = useGemBet({
    instance: fhevmInstance,
    fhevmDecryptionSignatureStorage,
    eip1193Provider: provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  const [newGemId, setNewGemId] = useState<bigint | null>(null);

  const handleMine = async () => {
    try {
      const gemId = await gemBet.mineGem();
      if (gemId) {
        setNewGemId(gemId);
        setTimeout(() => {
          router.push("/gems");
        }, 2000);
      }
    } catch (error) {
      console.error("Mining failed:", error);
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 flex items-center justify-center">
        <div className="text-center">
          <button
            onClick={connect}
            className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold py-4 px-8 rounded-xl text-xl shadow-lg"
          >
            Connect Wallet
          </button>
        </div>
      </div>
    );
  }

  if (gemBet.isDeployed === false) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 flex items-center justify-center">
        <div className="text-center text-white">
          <p className="text-xl mb-4">GemBet contract not deployed on this network</p>
          <p className="text-sm text-purple-200">Chain ID: {chainId}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 via-indigo-900 to-purple-900 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl"></div>
      </div>

      <div className="container mx-auto px-4 py-16 relative z-10">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-5xl md:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-indigo-200 mb-4">
              Mine a Gem
            </h1>
            <p className="text-purple-200 text-lg">Create your encrypted gem on-chain</p>
          </div>

          <div className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-3xl p-10 md:p-12 border border-white/20 shadow-2xl">
            <div className="text-center mb-8">
              <div className="inline-block animate-bounce mb-6">
                <span className="text-8xl">💎</span>
              </div>
              <p className="text-white text-xl md:text-2xl font-semibold mb-3">
                Pay 0.01 ETH to mine a gem
              </p>
              <p className="text-purple-200 text-sm md:text-base">
                The gem value will be encrypted on-chain (0-127 range)
              </p>
            </div>

            {newGemId !== null ? (
              <div className="text-center space-y-6">
                <div className="inline-flex items-center justify-center w-20 h-20 bg-green-500/20 rounded-full mb-4">
                  <span className="text-4xl">✅</span>
                </div>
                <p className="text-green-400 text-2xl font-bold mb-2">Gem Mined Successfully!</p>
                <div className="bg-white/10 rounded-xl p-4 border border-white/20">
                  <p className="text-purple-200 text-sm mb-1">Gem ID</p>
                  <p className="text-white text-xl font-mono font-bold">{newGemId.toString()}</p>
                </div>
                <p className="text-purple-200">Redirecting to your gems...</p>
                <Link
                  href="/gems"
                  className="inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 px-8 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105"
                >
                  View My Gems →
                </Link>
              </div>
            ) : (
              <div className="text-center space-y-6">
                <button
                  onClick={handleMine}
                  disabled={!gemBet.canMine || gemBet.isMining}
                  className="group relative bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:via-indigo-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-5 px-10 rounded-2xl text-xl shadow-2xl transform transition-all duration-300 hover:scale-110 hover:shadow-purple-500/50 active:scale-105 disabled:hover:scale-100"
                >
                  <span className="relative z-10 flex items-center gap-3">
                    {gemBet.isMining ? (
                      <>
                        <span className="animate-spin">⏳</span>
                        <span>Mining...</span>
                      </>
                    ) : (
                      <>
                        <span>⛏️</span>
                        <span>Mine a Gem (0.01 ETH)</span>
                      </>
                    )}
                  </span>
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-purple-400 to-indigo-400 opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-300"></div>
                </button>
                {gemBet.message && (
                  <div className="mt-6 bg-white/10 backdrop-blur-lg rounded-xl p-4 border border-white/20">
                    <p className="text-purple-200 text-sm">{gemBet.message}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-10 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-purple-300 hover:text-white transition-colors duration-300"
            >
              <span>←</span>
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

