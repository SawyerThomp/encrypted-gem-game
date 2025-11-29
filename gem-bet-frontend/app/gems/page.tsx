"use client";

import { useEffect, useState } from "react";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useGemBet, type GemInfo } from "@/hooks/gem/useGemBet";
import Link from "next/link";

export default function GemsPage() {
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

  const [gems, setGems] = useState<GemInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadGems = async () => {
      if (!accounts?.[0] || !gemBet.getUserGems) return;
      
      setLoading(true);
      try {
        const gemIds = await gemBet.getUserGems(accounts[0]);
        const gemInfos = await Promise.all(
          gemIds.map((id) => gemBet.getGem(id))
        );
        setGems(gemInfos.filter((g): g is GemInfo => g !== null));
      } catch (error) {
        console.error("Failed to load gems:", error);
      } finally {
        setLoading(false);
      }
    };

    if (isConnected && accounts?.[0]) {
      loadGems();
    }
  }, [isConnected, accounts, gemBet.getUserGems, gemBet.getGem]);

  const loadGems = async () => {
    if (!accounts?.[0] || !gemBet.getUserGems) return;
    
    setLoading(true);
    try {
      const gemIds = await gemBet.getUserGems(accounts[0]);
      const gemInfos = await Promise.all(
        gemIds.map((id) => gemBet.getGem(id))
      );
      setGems(gemInfos.filter((g): g is GemInfo => g !== null));
    } catch (error) {
      console.error("Failed to load gems:", error);
    } finally {
      setLoading(false);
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 via-indigo-900 to-purple-900 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl"></div>
      </div>

      <div className="container mx-auto px-4 py-16 relative z-10">
        <div className="text-center mb-12">
          <h1 className="text-5xl md:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-indigo-200 mb-4">
            My Gems
          </h1>
          <p className="text-purple-200 text-lg">Your encrypted gem collection</p>
        </div>

        {loading ? (
          <div className="text-center py-20">
            <div className="inline-block animate-spin text-6xl mb-4">💎</div>
            <p className="text-white text-xl">Loading gems...</p>
          </div>
        ) : gems.length === 0 ? (
          <div className="max-w-md mx-auto text-center py-20">
            <div className="text-8xl mb-6 opacity-50">💎</div>
            <p className="text-white text-2xl font-semibold mb-4">No gems yet</p>
            <p className="text-purple-200 mb-8">Start your collection by mining your first gem!</p>
            <Link
              href="/mine"
              className="inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 px-8 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105"
            >
              ⛏️ Mine Your First Gem
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {gems.map((gem) => (
              <div
                key={gem.gemId.toString()}
                className="group bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-purple-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-purple-500/20"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="text-5xl transform group-hover:scale-110 transition-transform duration-300">💎</div>
                  <div className="text-right">
                    <p className="text-purple-300 text-xs font-medium mb-1">Gem ID</p>
                    <p className="text-white text-lg font-bold font-mono">#{gem.gemId.toString()}</p>
                  </div>
                </div>
                
                <div className="space-y-3 mb-6">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-purple-300">Created</span>
                    <span className="text-white font-medium">{new Date(Number(gem.createdAt) * 1000).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-purple-300 text-sm">Status</span>
                    {gem.sold ? (
                      <span className="inline-flex items-center gap-1 bg-orange-500/20 text-orange-300 px-3 py-1 rounded-full text-xs font-semibold border border-orange-500/30">
                        <span>💰</span>
                        <span>Sold</span>
                      </span>
                    ) : gem.cut ? (
                      <span className="inline-flex items-center gap-1 bg-green-500/20 text-green-300 px-3 py-1 rounded-full text-xs font-semibold border border-green-500/30">
                        <span>✨</span>
                        <span>Cut</span>
                      </span>
                    ) : gem.appraised ? (
                      <span className="inline-flex items-center gap-1 bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full text-xs font-semibold border border-blue-500/30">
                        <span>🔍</span>
                        <span>Appraised</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-gray-500/20 text-gray-300 px-3 py-1 rounded-full text-xs font-semibold border border-gray-500/30">
                        <span>⏳</span>
                        <span>Unappraised</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2">
                  {!gem.appraised && (
                    <Link
                      href={`/gems/${gem.gemId}/appraise`}
                      className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-center py-2.5 px-4 rounded-xl text-sm font-semibold shadow-lg transform transition-all duration-300 hover:scale-105"
                    >
                      🔍 Appraise
                    </Link>
                  )}
                  {gem.appraised && !gem.cut && !gem.sold && (
                    <Link
                      href={`/gems/${gem.gemId}/decide`}
                      className="flex-1 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-center py-2.5 px-4 rounded-xl text-sm font-semibold shadow-lg transform transition-all duration-300 hover:scale-105"
                    >
                      💎 Decide
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-center space-x-4">
          <Link
            href="/mine"
            className="inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 px-8 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105"
          >
            ⛏️ Mine New Gem
          </Link>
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
  );
}

