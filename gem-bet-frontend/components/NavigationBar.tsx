"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";

export function NavigationBar() {
  const pathname = usePathname();
  const { isConnected, accounts, chainId, connect } = useMetaMaskEthersSigner();

  const shortenAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const getChainName = (chainId: number | undefined) => {
    if (!chainId) return "Unknown";
    if (chainId === 31337) return "Hardhat";
    if (chainId === 11155111) return "Sepolia";
    return `Chain ${chainId}`;
  };

  const navLinkClass = (isActive: boolean) =>
    `relative px-4 py-2 text-sm font-semibold transition-all duration-300 ${
      isActive ? "text-white" : "text-purple-200 hover:text-white"
    }`;

  return (
    <nav className="bg-gradient-to-r from-purple-950/80 via-slate-950/80 to-purple-950/80 backdrop-blur-xl border-b border-white/10 sticky top-0 z-50 shadow-lg">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-20">
          <div className="flex items-center space-x-2">
            <Link
              href="/"
              className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-300 to-indigo-300 mr-8"
            >
              💎 GemBet
            </Link>
            <div className="flex items-center space-x-1">
              <Link
                href="/"
                className={navLinkClass(pathname === "/")}
              >
                {pathname === "/" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-purple-400 to-indigo-400 rounded-full"></span>
                )}
                Home
              </Link>
              <Link
                href="/gems"
                className={navLinkClass(pathname?.startsWith("/gems") ?? false)}
              >
                {pathname?.startsWith("/gems") && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-purple-400 to-indigo-400 rounded-full"></span>
                )}
                My Gems
              </Link>
              <Link
                href="/history"
                className={navLinkClass(pathname === "/history")}
              >
                {pathname === "/history" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-purple-400 to-indigo-400 rounded-full"></span>
                )}
                History
              </Link>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {isConnected && accounts?.[0] ? (
              <div className="flex items-center gap-3 bg-white/10 backdrop-blur-lg rounded-full px-4 py-2 border border-white/20">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-white text-sm font-medium">{shortenAddress(accounts[0])}</span>
                </div>
                <div className="w-px h-4 bg-white/30"></div>
                <span className="text-purple-200 text-xs font-medium">{getChainName(chainId)}</span>
              </div>
            ) : (
              <button
                onClick={connect}
                className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white px-6 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-purple-500/50 transform transition-all duration-300 hover:scale-105 active:scale-95"
              >
                Connect Wallet
              </button>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}

