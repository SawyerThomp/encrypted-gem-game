"use client";

import { ethers } from "ethers";
import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { FhevmInstance } from "@/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";
import { GemBetAddresses } from "@/abi/GemBetAddresses";
import { GemBetABI } from "@/abi/GemBetABI";

export type GemInfo = {
  gemId: bigint;
  owner: string;
  createdAt: bigint;
  appraised: boolean;
  cut: boolean;
  sold: boolean;
};

export type AppraisalInfo = {
  toolType: number; // 0=A, 1=B, 2=C
  timestamp: bigint;
  noisyValueHandle: string;
  estimatedRange?: { min: number; max: number };
};

function getGemBetByChainId(
  chainId: number | undefined
): { abi: typeof GemBetABI.abi; address?: `0x${string}`; chainId?: number; chainName?: string } {
  if (!chainId) {
    return { abi: GemBetABI.abi };
  }

  const entry =
    GemBetAddresses[chainId.toString() as keyof typeof GemBetAddresses];

  if (!entry || !("address" in entry) || entry.address === ethers.ZeroAddress) {
    return { abi: GemBetABI.abi, chainId };
  }

  return {
    address: entry.address as `0x${string}` | undefined,
    chainId: entry.chainId ?? chainId,
    chainName: entry.chainName,
    abi: GemBetABI.abi,
  };
}

export const useGemBet = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: RefObject<
    (ethersSigner: ethers.JsonRpcSigner | undefined) => boolean
  >;
}) => {
  const {
    instance,
    fhevmDecryptionSignatureStorage,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  } = parameters;

  const [message, setMessage] = useState<string>("");
  const [isMining, setIsMining] = useState<boolean>(false);
  const [isAppraising, setIsAppraising] = useState<boolean>(false);
  const [isCutting, setIsCutting] = useState<boolean>(false);
  const [isClaiming, setIsClaiming] = useState<boolean>(false);
  const [isSelling, setIsSelling] = useState<boolean>(false);

  const gemBetRef = useRef<ReturnType<typeof getGemBetByChainId> | undefined>(undefined);

  const gemBet = useMemo(() => {
    const c = getGemBetByChainId(chainId);
    gemBetRef.current = c;
    if (!c.address) {
      setMessage(`GemBet deployment not found for chainId=${chainId}.`);
    }
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!gemBet) {
      return undefined;
    }
    return Boolean(gemBet.address) && gemBet.address !== ethers.ZeroAddress;
  }, [gemBet]);

  const canMine = useMemo(() => {
    return gemBet.address && ethersSigner && !isMining;
  }, [gemBet.address, ethersSigner, isMining]);

  const canAppraise = useMemo(() => {
    return gemBet.address && instance && ethersSigner && !isAppraising;
  }, [gemBet.address, instance, ethersSigner, isAppraising]);

  const canCut = useMemo(() => {
    return gemBet.address && ethersSigner && !isCutting;
  }, [gemBet.address, ethersSigner, isCutting]);

  const canClaim = useMemo(() => {
    return gemBet.address && ethersSigner && !isClaiming;
  }, [gemBet.address, ethersSigner, isClaiming]);

  const canSell = useMemo(() => {
    return gemBet.address && ethersSigner && !isSelling;
  }, [gemBet.address, ethersSigner, isSelling]);

  const mineGem = useCallback(async () => {
    if (!gemBet.address || !ethersSigner) {
      return;
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersSigner
    );

    const miningFee = await contract.MINING_FEE();

    setIsMining(true);
    setMessage("Mining gem...");

    try {
      const tx = await contract.mineGem({ value: miningFee });
      setMessage(`Transaction submitted: ${tx.hash}`);
      const receipt = await tx.wait();
      setMessage(`Gem mined! Transaction confirmed.`);
      
      // Get the gem ID from events
      const gemMinedEvent = receipt.logs.find((log: ethers.Log) => {
        try {
          const parsed = contract.interface.parseLog(log);
          return parsed?.name === "GemMined";
        } catch {
          return false;
        }
      });

      if (gemMinedEvent) {
        const parsed = contract.interface.parseLog(gemMinedEvent);
        return parsed?.args[0]; // gemId
      }
    } catch (error: unknown) {
      if (error instanceof Error) {
        setMessage(`Mining failed: ${error.message}`);
      } else {
        setMessage("Mining failed");
      }
      throw error;
    } finally {
      setIsMining(false);
    }
  }, [gemBet.address, gemBet.abi, ethersSigner]);

  const appraiseGem = useCallback(async (gemId: bigint, toolType: 0 | 1 | 2) => {
    if (!gemBet.address || !instance || !ethersSigner) {
      return;
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersSigner
    );

    setIsAppraising(true);
    setMessage(`Appraising with tool ${toolType === 0 ? 'A' : toolType === 1 ? 'B' : 'C'}...`);

    try {
      const tx = await contract.appraiseGem(gemId, toolType);
      setMessage(`Transaction submitted: ${tx.hash}`);
      const receipt = await tx.wait();
      
      // Get the noisy value handle from the event
      const appraisedEvent = receipt.logs.find((log: ethers.Log) => {
        try {
          const parsed = contract.interface.parseLog(log);
          return parsed?.name === "GemAppraised";
        } catch {
          return false;
        }
      });

      if (appraisedEvent) {
        const parsed = contract.interface.parseLog(appraisedEvent);
        const noisyValueHandle = await contract.getLatestNoisyValue(gemId);

        // Decrypt the noisy value
        const sig = await FhevmDecryptionSignature.loadOrSign(
          instance,
          [gemBet.address],
          ethersSigner,
          fhevmDecryptionSignatureStorage
        );

        if (!sig) {
          setMessage("Unable to build decryption signature");
          return;
        }

        const decryptedNoisyValue = await instance.userDecrypt(
          [{ handle: noisyValueHandle, contractAddress: gemBet.address }],
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp.toString(),
          sig.durationDays.toString()
        );

        const noisyValue = Number(decryptedNoisyValue[noisyValueHandle]);
        
        // Calculate range based on tool type
        // Tool A: rawNoise [0, 63] -> actual noise [-30, +33]
        // Tool B: rawNoise [0, 31] -> actual noise [-15, +16]
        // Tool C: rawNoise [0, 15] -> actual noise [-5, +10]
        let noiseRange: number;
        if (toolType === 0) {
          noiseRange = 30;
        } else if (toolType === 1) {
          noiseRange = 15;
        } else {
          noiseRange = 5;
        }

        const actualNoise = noisyValue - (toolType === 0 ? 30 : toolType === 1 ? 15 : 5);
        const minValue = Math.max(0, noisyValue - noiseRange);
        const maxValue = Math.min(127, noisyValue + (toolType === 0 ? 33 : toolType === 1 ? 16 : 10));

        setMessage(`Appraisal complete! Estimated value: ${minValue}-${maxValue}`);

        return {
          noisyValueHandle,
          estimatedRange: { min: minValue, max: maxValue },
        };
      }
    } catch (error: unknown) {
      if (error instanceof Error) {
        setMessage(`Appraisal failed: ${error.message}`);
      } else {
        setMessage("Appraisal failed");
      }
      throw error;
    } finally {
      setIsAppraising(false);
    }
  }, [gemBet.address, gemBet.abi, instance, ethersSigner, fhevmDecryptionSignatureStorage]);

  const cutGem = useCallback(async (gemId: bigint) => {
    if (!gemBet.address || !ethersSigner) {
      return;
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersSigner
    );

    setIsCutting(true);
    setMessage("Cutting gem...");

    try {
      const tx = await contract.cutGem(gemId);
      setMessage(`Transaction submitted: ${tx.hash}`);
      await tx.wait();
      setMessage("Gem cut! You can now decrypt and claim reward.");
    } catch (error: unknown) {
      if (error instanceof Error) {
        setMessage(`Cut failed: ${error.message}`);
      } else {
        setMessage("Cut failed");
      }
      throw error;
    } finally {
      setIsCutting(false);
    }
  }, [gemBet.address, gemBet.abi, ethersSigner]);

  const claimReward = useCallback(async (gemId: bigint) => {
    if (!gemBet.address || !instance || !ethersSigner) {
      return;
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersSigner
    );

    setIsClaiming(true);
    setMessage("Decrypting gem value...");

    try {
      // First decrypt the true value
      const trueValueHandle = await contract.getGemValue(gemId);
      
      const sig = await FhevmDecryptionSignature.loadOrSign(
        instance,
        [gemBet.address],
        ethersSigner,
        fhevmDecryptionSignatureStorage
      );

      if (!sig) {
        setMessage("Unable to build decryption signature");
        return;
      }

      setMessage("Decrypting...");
      const decrypted = await instance.userDecrypt(
        [{ handle: trueValueHandle, contractAddress: gemBet.address }],
        sig.privateKey,
        sig.publicKey,
        sig.signature,
        sig.contractAddresses,
        sig.userAddress,
        sig.startTimestamp.toString(),
        sig.durationDays.toString()
      );

      const trueValue = Number(decrypted[trueValueHandle]);

      // Claim reward with the decrypted value
      setMessage("Claiming reward...");
      const tx = await contract.claimReward(gemId, trueValue);
      setMessage(`Transaction submitted: ${tx.hash}`);
      const receipt = await tx.wait();
      
      // Calculate reward: value * REWARD_MULTIPLIER
      const rewardMultiplier = await contract.REWARD_MULTIPLIER();
      const reward = BigInt(trueValue) * rewardMultiplier;

      setMessage(`Reward claimed! Value: ${trueValue}, Reward: ${ethers.formatEther(reward)} ETH`);

      return { trueValue, reward };
    } catch (error: unknown) {
      if (error instanceof Error) {
        setMessage(`Claim failed: ${error.message}`);
      } else {
        setMessage("Claim failed");
      }
      throw error;
    } finally {
      setIsClaiming(false);
    }
  }, [gemBet.address, gemBet.abi, instance, ethersSigner, fhevmDecryptionSignatureStorage]);

  const getGem = useCallback(async (gemId: bigint): Promise<GemInfo | null> => {
    if (!gemBet.address || !ethersReadonlyProvider) {
      return null;
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersReadonlyProvider
    );

    try {
      const [owner, createdAt, appraised, cut, sold] = await contract.getGem(gemId);
      return {
        gemId,
        owner,
        createdAt,
        appraised,
        cut,
        sold,
      };
    } catch {
      return null;
    }
  }, [gemBet.address, gemBet.abi, ethersReadonlyProvider]);

  const sellToNPC = useCallback(async (gemId: bigint) => {
    if (!gemBet.address || !ethersSigner) {
      setMessage("Contract not available or wallet not connected");
      return;
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersSigner
    );

    setIsSelling(true);
    setMessage("Checking gem status...");

    try {
      // First check gem status to provide better error messages
      if (!ethersReadonlyProvider) {
        setMessage("Sell failed: Provider not available");
        throw new Error("Provider not available");
      }
      
      const readonlyContract = new ethers.Contract(
        gemBet.address,
        gemBet.abi,
        ethersReadonlyProvider
      );
      
      const [owner, createdAt, appraised, cut, sold] = await readonlyContract.getGem(gemId);
      
      if (!owner || owner === ethers.ZeroAddress) {
        setMessage("Sell failed: Gem does not exist");
        throw new Error("Gem does not exist");
      }
      if (!appraised) {
        setMessage("Sell failed: Gem must be appraised first");
        throw new Error("Gem must be appraised first");
      }
      if (cut || sold) {
        setMessage("Sell failed: Gem has already been processed");
        throw new Error("Gem has already been processed");
      }

      // Check contract balance before selling
      if (!ethersReadonlyProvider || !("getBalance" in ethersReadonlyProvider)) {
        setMessage("Sell failed: Provider not available");
        throw new Error("Provider not available");
      }
      const contractBalance = await (ethersReadonlyProvider as ethers.Provider).getBalance(gemBet.address);
      const npcPrice = ethers.parseEther("0.4");
      if (contractBalance < npcPrice) {
        setMessage(`Sell failed: Contract has insufficient balance (${ethers.formatEther(contractBalance)} ETH < 0.4 ETH)`);
        throw new Error("Contract has insufficient balance");
      }

      // Verify owner matches current signer
      const signerAddress = await ethersSigner.getAddress();
      if (owner.toLowerCase() !== signerAddress.toLowerCase()) {
        setMessage(`Sell failed: You are not the owner of this gem (owner: ${owner}, you: ${signerAddress})`);
        throw new Error("Not the owner");
      }

      setMessage("Selling to NPC...");
      const tx = await contract.sellToNPC(gemId);
      setMessage(`Transaction submitted: ${tx.hash}`);
      await tx.wait();
      setMessage("Gem sold to NPC for 0.4 ETH");
    } catch (error: unknown) {
      if (error instanceof Error) {
        // Don't show the error message again if we already set a custom one
        if (!error.message.includes("Sell failed:")) {
          // Try to extract more details from the error
          const errorMessage = error.message || String(error);
          if (errorMessage.includes("insufficient balance") || errorMessage.includes("transfer")) {
            setMessage(`Sell failed: Contract has insufficient balance to pay NPC price (0.4 ETH)`);
          } else if (errorMessage.includes("not the owner") || errorMessage.includes("owner")) {
            setMessage(`Sell failed: You are not the owner of this gem`);
          } else if (errorMessage.includes("appraised")) {
            setMessage(`Sell failed: Gem must be appraised first`);
          } else if (errorMessage.includes("processed") || errorMessage.includes("cut") || errorMessage.includes("sold")) {
            setMessage(`Sell failed: Gem has already been processed`);
          } else {
            setMessage(`Sell failed: ${errorMessage}`);
          }
        }
      } else {
        setMessage("Sell failed: Unknown error");
      }
      throw error;
    } finally {
      setIsSelling(false);
    }
  }, [gemBet.address, gemBet.abi, ethersSigner, ethersReadonlyProvider]);

  const getUserGems = useCallback(async (userAddress: string): Promise<bigint[]> => {
    if (!gemBet.address || !ethersReadonlyProvider) {
      return [];
    }

    const contract = new ethers.Contract(
      gemBet.address,
      gemBet.abi,
      ethersReadonlyProvider
    );

    try {
      return await contract.getUserGems(userAddress);
    } catch {
      return [];
    }
  }, [gemBet.address, gemBet.abi, ethersReadonlyProvider]);

  return {
    contractAddress: gemBet.address,
    isDeployed,
    canMine,
    canAppraise,
    canCut,
    canClaim,
    canSell,
    mineGem,
    appraiseGem,
    cutGem,
    claimReward,
    sellToNPC,
    getGem,
    getUserGems,
    message,
    isMining,
    isAppraising,
    isCutting,
    isClaiming,
    isSelling,
  };
};

