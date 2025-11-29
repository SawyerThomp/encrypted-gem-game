"use client";

import { useParams, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useGemBet } from "@/hooks/gem/useGemBet";
import Link from "next/link";

export default function AppraiseClient() {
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
  const [appraisalResult, setAppraisalResult] = useState<{ min: number; max: number } | null>(null);

  useEffect(() => {
    const loadGemInfo = async () => {
      const info = await gemBet.getGem(gemId);
      setGemInfo(info);
    };
    loadGemInfo();
  }, [gemId]);

  const handleAppraise = async (toolType: 0 | 1 | 2) => {
    try {
      const result = await gemBet.appraiseGem(gemId, toolType);
      if (result?.estimatedRange) {
        setAppraisalResult(result.estimatedRange);
        setTimeout(() => {
          router.push(`/gems/${gemId}/decide`);
        }, 2000);
      }
    } catch (error) {
      console.error("Appraisal failed:", error);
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
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-5xl md:text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-indigo-200 mb-4">
              Appraise Gem #{gemId.toString()}
            </h1>
            <p className="text-purple-200 text-lg">Choose an appraisal tool to estimate the gem value</p>
          </div>

          {appraisalResult ? (
            <div className="max-w-2xl mx-auto bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-3xl p-10 border border-white/20 shadow-2xl text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-green-500/20 rounded-full mb-6">
                <span className="text-4xl">✅</span>
              </div>
              <p className="text-green-400 text-2xl font-bold mb-4">Appraisal Complete!</p>
              <div className="bg-white/10 rounded-xl p-6 border border-white/20 mb-6">
                <p className="text-purple-200 text-sm mb-2">Estimated Value Range</p>
                <p className="text-white text-3xl font-bold">
                  {appraisalResult.min} - {appraisalResult.max}
                </p>
              </div>
              <p className="text-purple-200">Redirecting to decision page...</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
              <div className="group bg-gradient-to-br from-blue-500/20 to-blue-600/10 backdrop-blur-xl rounded-2xl p-8 border border-blue-400/30 hover:border-blue-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-blue-500/20">
                <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">🔧</div>
                <h3 className="text-white text-xl font-bold mb-3">Tool A</h3>
                <p className="text-blue-200 text-sm mb-2 font-medium">Cheap Option</p>
                <div className="space-y-2 mb-6 text-sm text-blue-100">
                  <div className="flex justify-between">
                    <span>Cost:</span>
                    <span className="font-semibold">Low</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Precision:</span>
                    <span className="font-semibold">±30</span>
                  </div>
                </div>
                <button
                  onClick={() => handleAppraise(0)}
                  disabled={!gemBet.canAppraise || gemBet.isAppraising}
                  className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105 active:scale-95 disabled:hover:scale-100"
                >
                  {gemBet.isAppraising ? "Appraising..." : "Use Tool A"}
                </button>
              </div>

              <div className="group bg-gradient-to-br from-purple-500/20 to-purple-600/10 backdrop-blur-xl rounded-2xl p-8 border border-purple-400/30 hover:border-purple-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-purple-500/20">
                <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">🔨</div>
                <h3 className="text-white text-xl font-bold mb-3">Tool B</h3>
                <p className="text-purple-200 text-sm mb-2 font-medium">Medium Option</p>
                <div className="space-y-2 mb-6 text-sm text-purple-100">
                  <div className="flex justify-between">
                    <span>Cost:</span>
                    <span className="font-semibold">Medium</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Precision:</span>
                    <span className="font-semibold">±15</span>
                  </div>
                </div>
                <button
                  onClick={() => handleAppraise(1)}
                  disabled={!gemBet.canAppraise || gemBet.isAppraising}
                  className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105 active:scale-95 disabled:hover:scale-100"
                >
                  {gemBet.isAppraising ? "Appraising..." : "Use Tool B"}
                </button>
              </div>

              <div className="group bg-gradient-to-br from-indigo-500/20 to-indigo-600/10 backdrop-blur-xl rounded-2xl p-8 border border-indigo-400/30 hover:border-indigo-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-indigo-500/20">
                <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">⚡</div>
                <h3 className="text-white text-xl font-bold mb-3">Tool C</h3>
                <p className="text-indigo-200 text-sm mb-2 font-medium">Premium Option</p>
                <div className="space-y-2 mb-6 text-sm text-indigo-100">
                  <div className="flex justify-between">
                    <span>Cost:</span>
                    <span className="font-semibold">High</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Precision:</span>
                    <span className="font-semibold">±5</span>
                  </div>
                </div>
                <button
                  onClick={() => handleAppraise(2)}
                  disabled={!gemBet.canAppraise || gemBet.isAppraising}
                  className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105 active:scale-95 disabled:hover:scale-100"
                >
                  {gemBet.isAppraising ? "Appraising..." : "Use Tool C"}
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

