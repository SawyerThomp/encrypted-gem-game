"use client";

import { useParams, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useGemBet } from "@/hooks/gem/useGemBet";
import Link from "next/link";

export default function DecideClient() {
  const params = useParams();
  const router = useRouter();
  const gemId = BigInt(params.gemId as string);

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

  const [gemInfo, setGemInfo] = useState<any>(null);
  const [result, setResult] = useState<{ trueValue?: number; reward?: bigint; sold?: boolean } | null>(null);

  useEffect(() => {
    const loadGemInfo = async () => {
      const info = await gemBet.getGem(gemId);
      setGemInfo(info);
    };
    if (gemBet.contractAddress) {
      loadGemInfo();
    }
  }, [gemId, gemBet.contractAddress, gemBet.getGem]);

  const handleCut = async () => {
    try {
      await gemBet.cutGem(gemId);
      setTimeout(async () => {
        try {
          const claimResult = await gemBet.claimReward(gemId);
          if (claimResult) {
            setResult({ trueValue: claimResult.trueValue, reward: claimResult.reward });
          }
        } catch (error) {
          console.error("Claim failed:", error);
        }
      }, 3000);
    } catch (error) {
      console.error("Cut failed:", error);
    }
  };

  const handleSell = async () => {
    try {
      await gemBet.sellToNPC(gemId);
      setResult({ sold: true });
      setTimeout(() => {
        router.push("/gems");
      }, 2000);
    } catch (error) {
      console.error("Sell failed:", error);
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 flex items-center justify-center">
        <button
          onClick={connect}
          className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold py-4 px-8 rounded-xl text-xl shadow-lg"
        >
          Connect Wallet
        </button>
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
              Decide: Gem #{gemId.toString()}
            </h1>
            <p className="text-purple-200 text-lg">Make your final decision</p>
          </div>

          {result?.sold ? (
            <div className="max-w-2xl mx-auto bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-3xl p-10 border border-white/20 shadow-2xl text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-orange-500/20 rounded-full mb-6">
                <span className="text-4xl">💰</span>
              </div>
              <p className="text-orange-400 text-2xl font-bold mb-4">Gem Sold!</p>
              <div className="bg-white/10 rounded-xl p-6 border border-white/20 mb-6">
                <p className="text-purple-200 text-sm mb-2">Sale Price</p>
                <p className="text-white text-3xl font-bold">0.4 ETH</p>
              </div>
              <p className="text-purple-200">Redirecting...</p>
            </div>
          ) : result?.trueValue !== undefined ? (
            <div className="max-w-2xl mx-auto bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-3xl p-10 border border-white/20 shadow-2xl text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-green-500/20 rounded-full mb-6">
                <span className="text-4xl">✨</span>
              </div>
              <p className="text-green-400 text-2xl font-bold mb-6">Gem Cut!</p>
              <div className="space-y-4 mb-6">
                <div className="bg-white/10 rounded-xl p-6 border border-white/20">
                  <p className="text-purple-200 text-sm mb-2">True Value</p>
                  <p className="text-white text-3xl font-bold">{result.trueValue}</p>
                </div>
                <div className="bg-white/10 rounded-xl p-6 border border-white/20">
                  <p className="text-purple-200 text-sm mb-2">Reward</p>
                  <p className="text-white text-3xl font-bold">
                    {result.reward ? `${Number(result.reward) / 1e18} ETH` : "Calculating..."}
                  </p>
                </div>
              </div>
            </div>
          ) : gemInfo && !gemInfo.appraised ? (
            <div className="max-w-2xl mx-auto bg-gradient-to-br from-yellow-500/20 to-orange-500/10 backdrop-blur-xl rounded-2xl p-8 border border-yellow-400/30 text-center">
              <div className="text-6xl mb-4">⚠️</div>
              <p className="text-yellow-300 text-xl font-semibold mb-6">
                This gem has not been appraised yet
              </p>
              <Link
                href={`/gems/${gemId}/appraise`}
                className="inline-block bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold py-3 px-8 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105"
              >
                🔍 Go to Appraise
              </Link>
            </div>
          ) : gemInfo && (gemInfo.cut || gemInfo.sold) ? (
            <div className="max-w-2xl mx-auto bg-gradient-to-br from-yellow-500/20 to-orange-500/10 backdrop-blur-xl rounded-2xl p-8 border border-yellow-400/30 text-center">
              <div className="text-6xl mb-4">⚠️</div>
              <p className="text-yellow-300 text-xl font-semibold mb-6">
                This gem has already been processed
              </p>
              <Link
                href="/gems"
                className="inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 px-8 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105"
              >
                ← Back to My Gems
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="group bg-gradient-to-br from-green-500/20 to-emerald-600/10 backdrop-blur-xl rounded-2xl p-8 border border-green-400/30 hover:border-green-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-green-500/20">
                <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">✨</div>
                <h3 className="text-white text-2xl font-bold mb-4 text-center">Cut the Gem</h3>
                <p className="text-green-200 text-sm mb-4 text-center leading-relaxed">
                  Reveal the true value and receive reward based on value
                </p>
                <div className="bg-yellow-500/20 rounded-lg p-3 mb-6 border border-yellow-500/30">
                  <p className="text-yellow-300 text-xs font-semibold text-center">
                    ⚠️ Risk: High reward or loss
                  </p>
                </div>
                <button
                  onClick={handleCut}
                  disabled={
                    !gemBet.canCut || 
                    gemBet.isCutting || 
                    gemBet.isClaiming || 
                    !gemInfo || 
                    !gemInfo.appraised || 
                    gemInfo.cut || 
                    gemInfo.sold
                  }
                  className="w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 px-6 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105 active:scale-95 disabled:hover:scale-100"
                >
                  {gemBet.isCutting || gemBet.isClaiming ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="animate-spin">⏳</span>
                      <span>Processing...</span>
                    </span>
                  ) : (
                    "✨ Cut the Gem"
                  )}
                </button>
              </div>

              <div className="group bg-gradient-to-br from-orange-500/20 to-red-600/10 backdrop-blur-xl rounded-2xl p-8 border border-orange-400/30 hover:border-orange-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-orange-500/20">
                <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">💰</div>
                <h3 className="text-white text-2xl font-bold mb-4 text-center">Sell to NPC</h3>
                <p className="text-orange-200 text-sm mb-4 text-center leading-relaxed">
                  Sell for a fixed price of 0.4 ETH
                </p>
                <div className="bg-green-500/20 rounded-lg p-3 mb-6 border border-green-500/30">
                  <p className="text-green-300 text-xs font-semibold text-center">
                    ✅ No risk, but may miss high-value gems
                  </p>
                </div>
                <button
                  onClick={handleSell}
                  disabled={
                    !gemBet.canSell || 
                    gemBet.isSelling || 
                    !gemInfo || 
                    !gemInfo.appraised || 
                    gemInfo.cut || 
                    gemInfo.sold
                  }
                  className="w-full bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 px-6 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105 active:scale-95 disabled:hover:scale-100"
                >
                  {gemBet.isSelling ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="animate-spin">⏳</span>
                      <span>Selling...</span>
                    </span>
                  ) : (
                    "💰 Sell to NPC (0.4 ETH)"
                  )}
                </button>
              </div>
            </div>
          )}

          {gemBet.message && (
            <div className="mt-8 max-w-2xl mx-auto bg-white/10 backdrop-blur-lg rounded-xl p-4 border border-white/20 text-center">
              <p className="text-purple-200 text-sm">{gemBet.message}</p>
            </div>
          )}

          <div className="mt-10 text-center">
            <Link
              href="/gems"
              className="inline-flex items-center gap-2 text-purple-300 hover:text-white transition-colors duration-300"
            >
              <span>←</span>
              <span>Back to My Gems</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

