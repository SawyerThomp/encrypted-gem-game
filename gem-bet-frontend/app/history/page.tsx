"use client";

import { useEffect, useState } from "react";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useGemBet, type GemInfo } from "@/hooks/gem/useGemBet";
import { GemBetABI } from "@/abi/GemBetABI";
import Link from "next/link";
import { ethers, type EventLog } from "ethers";

type HistoryRecord = {
  gemId: bigint;
  processedAt: bigint;
  action: "Cut" | "Sold";
  value?: number;
  price: bigint;
  totalCost: bigint;
  profit: bigint;
  decrypted?: boolean; // Whether the record has been decrypted
};

const formatEthWith3Decimals = (value: bigint): string => {
  const isNonNegative = value >= BigInt(0);
  const absValue = isNonNegative ? value : -value;
  const formatted = Number(ethers.formatEther(absValue)).toFixed(3);
  return `${isNonNegative ? "+" : "-"}${formatted}`;
};

export default function HistoryPage() {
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

  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "Cut" | "Sold">("all");
  const [decryptingGemIds, setDecryptingGemIds] = useState<Set<bigint>>(new Set());
  const [stats, setStats] = useState({
    totalGems: 0,
    totalCost: BigInt(0),
    totalRevenue: BigInt(0),
    netProfit: BigInt(0),
    avgProfit: BigInt(0),
  });

  useEffect(() => {
    const loadHistory = async () => {
      if (!accounts?.[0] || !gemBet.getUserGems || !gemBet.getGem || !gemBet.contractAddress || !ethersReadonlyProvider) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const gemIds = await gemBet.getUserGems(accounts[0]);
        const allGems = await Promise.all(
          gemIds.map((id) => gemBet.getGem(id))
        );

        const processedGems = allGems.filter(
          (g): g is GemInfo => g !== null && (g.cut || g.sold)
        );

        if (processedGems.length === 0) {
          setHistory([]);
          setStats({
            totalGems: 0,
            totalCost: BigInt(0),
            totalRevenue: BigInt(0),
            netProfit: BigInt(0),
            avgProfit: BigInt(0),
          });
          setLoading(false);
          return;
        }

        // Query events to get actual processing times and rewards
        if (!gemBet.contractAddress) {
          console.error("Contract address not available");
          setLoading(false);
          return;
        }

        const contract = new ethers.Contract(
          gemBet.contractAddress,
          GemBetABI.abi,
          ethersReadonlyProvider
        );

        // Query GemCut and GemSold events for this user
        const cutFilter = contract.filters.GemCut(null, accounts[0]);
        const soldFilter = contract.filters.GemSold(null, accounts[0]);
        
        const [cutEvents, soldEvents] = await Promise.all([
          contract.queryFilter(cutFilter),
          contract.queryFilter(soldFilter),
        ]);

        // Create maps for quick lookup
        const cutMap = new Map<bigint, { timestamp: bigint; reward: bigint }>();
        const soldMap = new Map<bigint, bigint>();

        for (const event of cutEvents) {
          if (event instanceof ethers.EventLog && event.args && event.args.gemId !== undefined) {
            const gemId = BigInt(event.args.gemId.toString());
            const reward = event.args.reward ? BigInt(event.args.reward.toString()) : BigInt(0);
            const block = await event.getBlock();
            // Only use events with non-zero reward (from claimReward, not cutGem)
            // If reward is 0, it means the gem was cut but reward not claimed yet
            if (reward > BigInt(0)) {
              cutMap.set(gemId, { timestamp: BigInt(block.timestamp), reward });
            } else {
              // Gem was cut but reward not claimed - use createdAt as fallback
              const gem = processedGems.find(g => g.gemId === gemId);
              if (gem) {
                cutMap.set(gemId, { timestamp: gem.createdAt, reward: BigInt(0) });
              }
            }
          }
        }

        for (const event of soldEvents) {
          if (event instanceof ethers.EventLog && event.args && event.args.gemId !== undefined) {
            const gemId = BigInt(event.args.gemId.toString());
            const block = await event.getBlock();
            soldMap.set(gemId, BigInt(block.timestamp));
          }
        }

        const historyRecords: HistoryRecord[] = [];
        const miningFee = ethers.parseEther("0.01");
        const npcPrice = ethers.parseEther("0.4");
        const estimatedAppraisalCost = ethers.parseEther("0.001"); // Average appraisal cost

        for (const gem of processedGems) {
          const totalCost = miningFee + estimatedAppraisalCost;

          if (gem.sold) {
            const processedAt = soldMap.get(gem.gemId) || gem.createdAt;
            historyRecords.push({
              gemId: gem.gemId,
              processedAt,
              action: "Sold",
              price: npcPrice,
              totalCost,
              profit: npcPrice - totalCost,
              decrypted: false, // Default to encrypted
            });
          } else if (gem.cut) {
            const cutInfo = cutMap.get(gem.gemId);
            if (cutInfo) {
              // Use actual reward from event
              const reward = cutInfo.reward;
              // Calculate value from reward: value = reward / REWARD_MULTIPLIER
              const rewardMultiplier = ethers.parseEther("0.01");
              const value = reward > BigInt(0) ? Number(reward / rewardMultiplier) : undefined;
              
              historyRecords.push({
                gemId: gem.gemId,
                processedAt: cutInfo.timestamp,
                action: "Cut",
                value,
                price: reward,
                totalCost,
                profit: reward - totalCost,
                decrypted: false, // Default to encrypted - user must decrypt to see actual value
              });
            } else {
              // Fallback: use createdAt if event not found
              historyRecords.push({
                gemId: gem.gemId,
                processedAt: gem.createdAt,
                action: "Cut",
                price: BigInt(0), // Unknown reward
                totalCost,
                profit: BigInt(0) - totalCost,
                decrypted: false, // Default to encrypted
              });
            }
          }
        }

        // Sort by processed time (newest first)
        historyRecords.sort((a, b) => Number(b.processedAt - a.processedAt));
        setHistory(historyRecords);

        // Calculate statistics (only for decrypted records)
        // Initially all records are encrypted, so stats will be 0 until decryption
        const decryptedRecords = historyRecords.filter(r => r.decrypted);
        const totalGems = historyRecords.length;
        const totalCost = decryptedRecords.reduce((sum, r) => sum + r.totalCost, BigInt(0));
        const totalRevenue = decryptedRecords.reduce((sum, r) => sum + r.price, BigInt(0));
        const netProfit = totalRevenue - totalCost;
        const avgProfit = decryptedRecords.length > 0 ? netProfit / BigInt(decryptedRecords.length) : BigInt(0);

        setStats({
          totalGems,
          totalCost,
          totalRevenue,
          netProfit,
          avgProfit,
        });
      } catch (error) {
        console.error("Failed to load history:", error);
      } finally {
        setLoading(false);
      }
    };

    if (isConnected && accounts?.[0]) {
      loadHistory();
    }
  }, [isConnected, accounts, gemBet.getUserGems, gemBet.getGem, gemBet.contractAddress, ethersReadonlyProvider]);

  const decryptRecord = async (record: HistoryRecord) => {
    if (!gemBet.contractAddress || !fhevmInstance || !ethersSigner || record.decrypted) {
      return;
    }

    setDecryptingGemIds((prev) => new Set(prev).add(record.gemId));

    try {
      const contract = new ethers.Contract(
        gemBet.contractAddress,
        GemBetABI.abi,
        ethersReadonlyProvider || ethersSigner
      );

      // For cut gems, decrypt the true value
      if (record.action === "Cut") {
        const trueValueHandle = await contract.getGemValue(record.gemId);
        
        // Force new signature every time - don't use cache
        const { FhevmDecryptionSignature } = await import("@/fhevm/FhevmDecryptionSignature");
        
        // Generate new keypair for this decryption
        const { publicKey, privateKey } = fhevmInstance.generateKeypair();
        
        // Create new signature (this will trigger wallet signature request)
        const sig = await FhevmDecryptionSignature.new(
          fhevmInstance,
          [gemBet.contractAddress],
          publicKey,
          privateKey,
          ethersSigner
        );

        if (!sig) {
          console.error("Unable to build decryption signature");
          return;
        }

        const decrypted = await fhevmInstance.userDecrypt(
          [{ handle: trueValueHandle, contractAddress: gemBet.contractAddress }],
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp.toString(),
          sig.durationDays.toString()
        );

        const trueValue = Number(decrypted[trueValueHandle]);
        const rewardMultiplier = ethers.parseEther("0.01");
        const actualReward = BigInt(trueValue) * rewardMultiplier;
        const actualProfit = actualReward - record.totalCost;

        // Update the record with decrypted values
        setHistory((prev) => {
          const updated = prev.map((r) =>
            r.gemId === record.gemId
              ? {
                  ...r,
                  decrypted: true,
                  value: trueValue,
                  price: actualReward,
                  profit: actualProfit,
                }
              : r
          );
          
          // Recalculate statistics with updated decrypted records
          const decryptedRecords = updated.filter(r => r.decrypted);
          const totalCost = decryptedRecords.reduce((sum, r) => sum + r.totalCost, BigInt(0));
          const totalRevenue = decryptedRecords.reduce((sum, r) => sum + r.price, BigInt(0));
          const netProfit = totalRevenue - totalCost;
          const avgProfit = decryptedRecords.length > 0 ? netProfit / BigInt(decryptedRecords.length) : BigInt(0);
          
          setStats({
            totalGems: updated.length,
            totalCost,
            totalRevenue,
            netProfit,
            avgProfit,
          });
          
          return updated;
        });
      } else {
        // For sold gems, just mark as decrypted (price is already known)
        setHistory((prev) => {
          const updated = prev.map((r) =>
            r.gemId === record.gemId ? { ...r, decrypted: true } : r
          );
          
          // Recalculate statistics with updated decrypted records
          const decryptedRecords = updated.filter(r => r.decrypted);
          const totalCost = decryptedRecords.reduce((sum, r) => sum + r.totalCost, BigInt(0));
          const totalRevenue = decryptedRecords.reduce((sum, r) => sum + r.price, BigInt(0));
          const netProfit = totalRevenue - totalCost;
          const avgProfit = decryptedRecords.length > 0 ? netProfit / BigInt(decryptedRecords.length) : BigInt(0);
          
          setStats({
            totalGems: updated.length,
            totalCost,
            totalRevenue,
            netProfit,
            avgProfit,
          });
          
          return updated;
        });
      }
    } catch (error) {
      console.error("Failed to decrypt record:", error);
    } finally {
      setDecryptingGemIds((prev) => {
        const next = new Set(prev);
        next.delete(record.gemId);
        return next;
      });
    }
  };

  const filteredHistory = filter === "all" 
    ? history 
    : history.filter((r) => r.action === filter);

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
            History
          </h1>
          <p className="text-purple-200 text-lg">Your gem trading history and statistics</p>
        </div>

        {loading ? (
          <div className="text-center py-20">
            <div className="inline-block animate-spin text-6xl mb-4">💎</div>
            <p className="text-white text-xl">Loading history...</p>
          </div>
        ) : (
          <>
            {/* Statistics */}
            <div className="grid md:grid-cols-5 gap-4 mb-10 max-w-7xl mx-auto">
              <div className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-purple-400/50 transition-all duration-300 hover:scale-105 text-center shadow-lg">
                <p className="text-purple-200 text-sm mb-2 font-medium">Total Gems</p>
                <p className="text-white text-3xl font-bold">{stats.totalGems}</p>
              </div>
              <div className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-blue-400/50 transition-all duration-300 hover:scale-105 text-center shadow-lg">
                <p className="text-purple-200 text-sm mb-2 font-medium">Total Cost</p>
                <p className="text-white text-3xl font-bold">
                  {history.filter(r => r.decrypted).length > 0 ? ethers.formatEther(stats.totalCost) : "🔒"} ETH
                </p>
                {history.length > 0 && history.filter(r => r.decrypted).length < history.length && (
                  <p className="text-purple-300 text-xs mt-2">
                    ({history.filter(r => r.decrypted).length}/{history.length} decrypted)
                  </p>
                )}
              </div>
              <div className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-indigo-400/50 transition-all duration-300 hover:scale-105 text-center shadow-lg">
                <p className="text-purple-200 text-sm mb-2 font-medium">Total Revenue</p>
                <p className="text-white text-3xl font-bold">
                  {history.filter(r => r.decrypted).length > 0 ? ethers.formatEther(stats.totalRevenue) : "🔒"} ETH
                </p>
              </div>
              <div className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-green-400/50 transition-all duration-300 hover:scale-105 text-center shadow-lg">
                <p className="text-purple-200 text-sm mb-2 font-medium">Net Profit</p>
                <p className={`text-3xl font-bold ${
                  history.filter(r => r.decrypted).length > 0 
                    ? (stats.netProfit >= BigInt(0) ? "text-green-400" : "text-red-400")
                    : "text-purple-300"
                }`}>
                  {history.filter(r => r.decrypted).length > 0 ? (
                    <>
                      {stats.netProfit >= BigInt(0) ? "+" : ""}
                      {ethers.formatEther(stats.netProfit)} ETH
                    </>
                  ) : (
                    "🔒"
                  )}
                </p>
              </div>
              <div className="bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-pink-400/50 transition-all duration-300 hover:scale-105 text-center shadow-lg">
                <p className="text-purple-200 text-sm mb-2 font-medium">Avg Profit</p>
                <p className={`text-3xl font-bold ${
                  history.filter(r => r.decrypted).length > 0 
                    ? (stats.avgProfit >= BigInt(0) ? "text-green-400" : "text-red-400")
                    : "text-purple-300"
                }`}>
                  {history.filter(r => r.decrypted).length > 0 ? (
                    <>
                      {formatEthWith3Decimals(stats.avgProfit)} ETH
                    </>
                  ) : (
                    "🔒"
                  )}
                </p>
              </div>
            </div>

            {/* Filters */}
            <div className="flex gap-4 mb-8 justify-center">
              <button
                onClick={() => setFilter("all")}
                className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 ${
                  filter === "all"
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/50"
                    : "bg-white/10 text-purple-200 hover:bg-white/20 border border-white/20"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilter("Cut")}
                className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 ${
                  filter === "Cut"
                    ? "bg-gradient-to-r from-green-600 to-emerald-600 text-white shadow-lg shadow-green-500/50"
                    : "bg-white/10 text-purple-200 hover:bg-white/20 border border-white/20"
                }`}
              >
                ✨ Cut
              </button>
              <button
                onClick={() => setFilter("Sold")}
                className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 ${
                  filter === "Sold"
                    ? "bg-gradient-to-r from-orange-600 to-red-600 text-white shadow-lg shadow-orange-500/50"
                    : "bg-white/10 text-purple-200 hover:bg-white/20 border border-white/20"
                }`}
              >
                💰 Sold
              </button>
            </div>

            {/* History List */}
            {filteredHistory.length === 0 ? (
              <div className="max-w-md mx-auto text-center py-20">
                <div className="text-8xl mb-6 opacity-50">📊</div>
                <p className="text-white text-2xl font-semibold mb-4">No history yet</p>
                <p className="text-purple-200 mb-8">Start trading gems to see your history here!</p>
                <Link
                  href="/mine"
                  className="inline-block bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-3 px-8 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105"
                >
                  ⛏️ Mine Your First Gem
                </Link>
              </div>
            ) : (
              <div className="space-y-4 max-w-4xl mx-auto">
                {filteredHistory.map((record) => (
                  <div
                    key={record.gemId.toString()}
                    className="group bg-gradient-to-br from-white/15 to-white/5 backdrop-blur-xl rounded-2xl p-6 border border-white/20 hover:border-purple-400/50 transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl hover:shadow-purple-500/20"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="text-4xl">
                            {record.action === "Cut" ? "✨" : "💰"}
                          </div>
                          <div>
                            <h3 className="text-white font-bold text-xl mb-1">
                              Gem #{record.gemId.toString()}
                            </h3>
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${
                                record.action === "Cut" 
                                  ? "bg-green-500/20 text-green-300 border border-green-500/30"
                                  : "bg-orange-500/20 text-orange-300 border border-orange-500/30"
                              }`}>
                                {record.action}
                              </span>
                              <span className="text-purple-300 text-xs">
                                {new Date(Number(record.processedAt) * 1000).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                        
                        {record.decrypted ? (
                          <div className="mt-4 space-y-3">
                            {record.value !== undefined && (
                              <div className="bg-white/10 rounded-xl p-4 border border-white/20">
                                <p className="text-purple-200 text-xs mb-1">Value</p>
                                <p className="text-yellow-300 text-2xl font-bold">{record.value}</p>
                              </div>
                            )}
                            <div className="grid grid-cols-3 gap-3">
                              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                                <p className="text-purple-200 text-xs mb-1">Price</p>
                                <p className="text-white text-lg font-bold">{ethers.formatEther(record.price)} ETH</p>
                              </div>
                              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                                <p className="text-purple-200 text-xs mb-1">Cost</p>
                                <p className="text-white text-lg font-bold">{ethers.formatEther(record.totalCost)} ETH</p>
                              </div>
                              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                                <p className="text-purple-200 text-xs mb-1">Profit</p>
                                <p className={`text-lg font-bold ${
                                  record.profit >= BigInt(0) ? "text-green-400" : "text-red-400"
                                }`}>
                                  {record.profit >= BigInt(0) ? "+" : ""}
                                  {ethers.formatEther(record.profit)} ETH
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-4 space-y-3">
                            <div className="bg-black/30 rounded-xl p-5 border-2 border-purple-500/30">
                              <p className="text-purple-300 text-sm mb-3 flex items-center gap-2 font-semibold">
                                <span>🔒</span>
                                <span>Encrypted Data</span>
                              </p>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between items-center">
                                  <span className="text-purple-400">Value:</span>
                                  <span className="text-purple-500 font-mono">█████</span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="text-purple-400">Price:</span>
                                  <span className="text-purple-500 font-mono">█████ ETH</span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="text-purple-400">Profit:</span>
                                  <span className="text-purple-500 font-mono">█████ ETH</span>
                                </div>
                              </div>
                            </div>
                            <button
                              onClick={() => decryptRecord(record)}
                              disabled={decryptingGemIds.has(record.gemId) || !fhevmInstance || !ethersSigner}
                              className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold py-3 px-6 rounded-xl shadow-lg transform transition-all duration-300 hover:scale-105 active:scale-95 disabled:hover:scale-100"
                            >
                              {decryptingGemIds.has(record.gemId) ? (
                                <span className="flex items-center justify-center gap-2">
                                  <span className="animate-spin">⏳</span>
                                  <span>Decrypting...</span>
                                </span>
                              ) : (
                                <span className="flex items-center justify-center gap-2">
                                  <span>🔓</span>
                                  <span>Decrypt Details</span>
                                </span>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="mt-8 text-center">
          <Link
            href="/gems"
            className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-6 rounded-lg inline-block mr-4"
          >
            View My Gems
          </Link>
          <Link
            href="/"
            className="text-purple-300 hover:text-purple-200 underline"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

