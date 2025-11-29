"use client";

import Link from "next/link";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";

export default function Home() {
  const { isConnected, connect } = useMetaMaskEthersSigner();

  const handleStartMining = () => {
    if (!isConnected) {
      connect();
    } else {
      window.location.href = "/mine";
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 via-indigo-900 to-purple-900 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl animate-pulse delay-1000"></div>
      </div>

      <div className="container mx-auto px-4 py-16 relative z-10">
        <div className="text-center mb-20">
          <div className="inline-block mb-6 animate-bounce">
            <span className="text-8xl">💎</span>
          </div>
          <h1 className="text-7xl md:text-8xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-indigo-200 mb-6 drop-shadow-2xl">
            GemBet
          </h1>
          <p className="text-3xl md:text-4xl text-purple-100 mb-6 font-light">
            The Encrypted Gem Appraisal Game
          </p>
          <p className="text-lg md:text-xl text-purple-200 max-w-3xl mx-auto mb-12 leading-relaxed">
            Mine encrypted gems, use appraisal tools with different precision levels,
            and make strategic decisions to maximize your rewards. Powered by FHEVM.
          </p>
          
          <button
            onClick={handleStartMining}
            className="group relative bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:via-indigo-500 hover:to-purple-500 text-white font-bold py-5 px-10 rounded-2xl text-xl shadow-2xl transform transition-all duration-300 hover:scale-110 hover:shadow-purple-500/50 active:scale-105"
          >
            <span className="relative z-10 flex items-center gap-2">
              {isConnected ? (
                <>
                  <span>⛏️</span>
                  <span>Start Mining</span>
                </>
              ) : (
                <>
                  <span>🔗</span>
                  <span>Connect Wallet to Start</span>
                </>
              )}
            </span>
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-purple-400 to-indigo-400 opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-300"></div>
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-8 mt-20 max-w-6xl mx-auto">
          <div className="group bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-8 border border-white/20 hover:border-purple-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-purple-500/20">
            <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">⛏️</div>
            <h3 className="text-2xl font-bold text-white mb-4">Mine Gems</h3>
            <p className="text-purple-200 leading-relaxed">
              Pay 0.01 ETH to mine a gem with an encrypted value (0-127 range)
            </p>
          </div>

          <div className="group bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-8 border border-white/20 hover:border-blue-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-blue-500/20">
            <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">🔍</div>
            <h3 className="text-2xl font-bold text-white mb-4">Appraise</h3>
            <p className="text-purple-200 leading-relaxed">
              Use three tools with different precision levels (±30, ±15, ±5) to estimate gem value
            </p>
          </div>

          <div className="group bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-8 border border-white/20 hover:border-indigo-400/50 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-indigo-500/20">
            <div className="text-6xl mb-6 transform group-hover:scale-110 transition-transform duration-300">💎</div>
            <h3 className="text-2xl font-bold text-white mb-4">Decide</h3>
            <p className="text-purple-200 leading-relaxed">
              Cut the gem for potential high reward or sell to NPC for fixed 0.4 ETH price
            </p>
          </div>
        </div>

        <div className="text-center mt-20">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-lg rounded-full px-6 py-3 border border-white/20">
            <span className="text-purple-300 text-sm font-medium">
              🔐 Powered by FHEVM - Your gem values are encrypted on-chain
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

