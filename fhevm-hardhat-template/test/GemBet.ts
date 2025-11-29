import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { GemBet, GemBet__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture(signers: Signers) {
  const factory = (await ethers.getContractFactory("GemBet")) as GemBet__factory;
  const gemBetContract = (await factory.deploy()) as GemBet;
  const gemBetContractAddress = await gemBetContract.getAddress();

  // Fund the contract for rewards (send ETH after deployment)
  const fundTx = await signers.deployer.sendTransaction({
    to: gemBetContractAddress,
    value: ethers.parseEther("10"), // 10 ETH for rewards
  });
  await fundTx.wait();

  return { gemBetContract, gemBetContractAddress };
}

describe("GemBet", function () {
  let signers: Signers;
  let gemBetContract: GemBet;
  let gemBetContractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    // Check whether the tests are running against an FHEVM mock environment
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ gemBetContract, gemBetContractAddress } = await deployFixture(signers));
  });

  describe("Mining", function () {
    it("should mine a gem with correct fee", async function () {
      const miningFee = await gemBetContract.MINING_FEE();
      const balanceBefore = await ethers.provider.getBalance(signers.alice.address);

      const tx = await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaction failed");

      const balanceAfter = await ethers.provider.getBalance(signers.alice.address);
      const gasUsed = receipt.gasUsed * receipt.gasPrice;
      const expectedBalance = balanceBefore - miningFee - gasUsed;

      // Allow small difference for gas estimation
      expect(balanceAfter).to.be.closeTo(expectedBalance, ethers.parseEther("0.001"));

      // Check gem was created
      const gem = await gemBetContract.getGem(0);
      expect(gem.owner).to.eq(signers.alice.address);
      expect(gem.cut).to.be.false;
      expect(gem.sold).to.be.false;
      expect(gem.appraised).to.be.false;
    });

    it("should reject mining with insufficient fee", async function () {
      const miningFee = await gemBetContract.MINING_FEE();
      const insufficientFee = miningFee - 1n;

      await expect(
        gemBetContract.connect(signers.alice).mineGem({ value: insufficientFee })
      ).to.be.revertedWith("GemBet: insufficient mining fee");
    });

    it("should refund excess payment", async function () {
      const miningFee = await gemBetContract.MINING_FEE();
      const excessPayment = miningFee + ethers.parseEther("0.001");
      const balanceBefore = await ethers.provider.getBalance(signers.alice.address);

      const tx = await gemBetContract.connect(signers.alice).mineGem({ value: excessPayment });
      await tx.wait();

      const balanceAfter = await ethers.provider.getBalance(signers.alice.address);
      // Should only deduct mining fee (plus gas)
      const expectedBalance = balanceBefore - miningFee;
      expect(balanceAfter).to.be.closeTo(expectedBalance, ethers.parseEther("0.002"));
    });
  });

  describe("Appraisal", function () {
    let gemId: bigint;

    beforeEach(async function () {
      const miningFee = await gemBetContract.MINING_FEE();
      const tx = await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaction failed");
      gemId = 0n;
    });

    it("should appraise gem with tool A", async function () {
      const tx = await gemBetContract.connect(signers.alice).appraiseGem(gemId, 0); // ToolType.A = 0
      await tx.wait();

      const gem = await gemBetContract.getGem(gemId);
      expect(gem.appraised).to.be.true;

      const noisyValue = await gemBetContract.getLatestNoisyValue(gemId);
      // Decrypt the noisy value
      const clearNoisyValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        noisyValue,
        gemBetContractAddress,
        signers.alice
      );

      // Get the true value (need to authorize first for decryption in tests)
      // In production, this would be done by cutGem()
      await gemBetContract.connect(signers.alice).cutGem(gemId);
      const trueValue = await gemBetContract.getGemValue(gemId);
      const clearTrueValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        trueValue,
        gemBetContractAddress,
        signers.alice
      );

      // Calculate noise: noisyValue = trueValue + rawNoise
      // rawNoise is [0, 63], we interpret it as [-30, +33] by subtracting 30
      const rawNoise = Number(clearNoisyValue) - Number(clearTrueValue);
      // Since rawNoise can be 0-63, and we want -30 to +30 range,
      // we interpret: actualNoise = rawNoise - 30 (gives -30 to +33)
      const actualNoise = rawNoise - 30;
      // Acceptable range: -30 to +33 (due to power of 2 requirement)
      expect(actualNoise).to.be.at.least(-30);
      expect(actualNoise).to.be.at.most(33);
    });

    it("should appraise gem with tool B", async function () {
      const tx = await gemBetContract.connect(signers.alice).appraiseGem(gemId, 1); // ToolType.B = 1
      await tx.wait();

      // First cut to authorize true value for decryption
      await gemBetContract.connect(signers.alice).cutGem(gemId);

      const noisyValue = await gemBetContract.getLatestNoisyValue(gemId);
      const clearNoisyValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        noisyValue,
        gemBetContractAddress,
        signers.alice
      );

      const trueValue = await gemBetContract.getGemValue(gemId);
      const clearTrueValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        trueValue,
        gemBetContractAddress,
        signers.alice
      );

      // Calculate noise: rawNoise [0, 31], interpreted as [-15, +16]
      const rawNoise = Number(clearNoisyValue) - Number(clearTrueValue);
      const actualNoise = rawNoise - 15; // Convert to [-15, +16]
      expect(actualNoise).to.be.at.least(-15);
      expect(actualNoise).to.be.at.most(16);
    });

    it("should appraise gem with tool C", async function () {
      const tx = await gemBetContract.connect(signers.alice).appraiseGem(gemId, 2); // ToolType.C = 2
      await tx.wait();

      // First cut to authorize true value for decryption
      await gemBetContract.connect(signers.alice).cutGem(gemId);

      const noisyValue = await gemBetContract.getLatestNoisyValue(gemId);
      const clearNoisyValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        noisyValue,
        gemBetContractAddress,
        signers.alice
      );

      const trueValue = await gemBetContract.getGemValue(gemId);
      const clearTrueValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        trueValue,
        gemBetContractAddress,
        signers.alice
      );

      // Calculate noise: rawNoise [0, 15], interpreted as [-5, +10]
      const rawNoise = Number(clearNoisyValue) - Number(clearTrueValue);
      const actualNoise = rawNoise - 5; // Convert to [-5, +10]
      expect(actualNoise).to.be.at.least(-5);
      expect(actualNoise).to.be.at.most(10);
    });

    it("should reject appraisal by non-owner", async function () {
      await expect(
        gemBetContract.connect(signers.bob).appraiseGem(gemId, 0)
      ).to.be.revertedWith("GemBet: not the owner");
    });

    it("should reject appraisal of already processed gem", async function () {
      // First appraise
      await gemBetContract.connect(signers.alice).appraiseGem(gemId, 0);
      // Then cut
      await gemBetContract.connect(signers.alice).cutGem(gemId);
      // Try to appraise again
      await expect(
        gemBetContract.connect(signers.alice).appraiseGem(gemId, 0)
      ).to.be.revertedWith("GemBet: gem already processed");
    });
  });

  describe("Cut and Claim Reward", function () {
    let gemId: bigint;

    beforeEach(async function () {
      const miningFee = await gemBetContract.MINING_FEE();
      await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });
      await gemBetContract.connect(signers.alice).appraiseGem(0, 0); // Appraise with tool A
      gemId = 0n;
    });

    it("should cut gem and allow decryption", async function () {
      const tx = await gemBetContract.connect(signers.alice).cutGem(gemId);
      await tx.wait();

      const gem = await gemBetContract.getGem(gemId);
      expect(gem.cut).to.be.true;

      // Should be able to decrypt the true value
      const trueValue = await gemBetContract.getGemValue(gemId);
      const clearTrueValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        trueValue,
        gemBetContractAddress,
        signers.alice
      );

      // Value can be 0-127 due to FHE.randEuint32(128) requirement (power of 2)
      expect(clearTrueValue).to.be.at.least(0);
      expect(clearTrueValue).to.be.at.most(127);
    });

    it("should claim reward with correct value", async function () {
      await gemBetContract.connect(signers.alice).cutGem(gemId);

      // Decrypt the true value
      const trueValue = await gemBetContract.getGemValue(gemId);
      const clearTrueValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        trueValue,
        gemBetContractAddress,
        signers.alice
      );

      const balanceBefore = await ethers.provider.getBalance(signers.alice.address);
      const rewardMultiplier = await gemBetContract.REWARD_MULTIPLIER();
      const expectedReward = (BigInt(clearTrueValue) * rewardMultiplier) / ethers.parseEther("1");

      const tx = await gemBetContract.connect(signers.alice).claimReward(gemId, clearTrueValue);
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaction failed");

      const balanceAfter = await ethers.provider.getBalance(signers.alice.address);
      const gasUsed = receipt.gasUsed * receipt.gasPrice;
      const actualReward = balanceAfter - balanceBefore + gasUsed;

      expect(actualReward).to.eq(expectedReward);
    });

    it("should reject claim reward with invalid value", async function () {
      await gemBetContract.connect(signers.alice).cutGem(gemId);

      await expect(
        gemBetContract.connect(signers.alice).claimReward(gemId, 128) // Invalid: > 127
      ).to.be.revertedWith("GemBet: invalid gem value");
    });

    it("should reject claim reward twice", async function () {
      await gemBetContract.connect(signers.alice).cutGem(gemId);

      const trueValue = await gemBetContract.getGemValue(gemId);
      const clearTrueValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        trueValue,
        gemBetContractAddress,
        signers.alice
      );

      await gemBetContract.connect(signers.alice).claimReward(gemId, clearTrueValue);

      await expect(
        gemBetContract.connect(signers.alice).claimReward(gemId, clearTrueValue)
      ).to.be.revertedWith("GemBet: reward already claimed");
    });
  });

  describe("Sell to NPC", function () {
    let gemId: bigint;

    beforeEach(async function () {
      const miningFee = await gemBetContract.MINING_FEE();
      await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });
      await gemBetContract.connect(signers.alice).appraiseGem(0, 0);
      gemId = 0n;
    });

    it("should sell gem to NPC at fixed price", async function () {
      const npcPrice = await gemBetContract.NPC_SELL_PRICE();
      const balanceBefore = await ethers.provider.getBalance(signers.alice.address);

      const tx = await gemBetContract.connect(signers.alice).sellToNPC(gemId);
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaction failed");

      const balanceAfter = await ethers.provider.getBalance(signers.alice.address);
      const gasUsed = receipt.gasUsed * receipt.gasPrice;
      const actualReward = balanceAfter - balanceBefore + gasUsed;

      expect(actualReward).to.eq(npcPrice);

      const gem = await gemBetContract.getGem(gemId);
      expect(gem.sold).to.be.true;
    });

    it("should reject sell by non-owner", async function () {
      await expect(
        gemBetContract.connect(signers.bob).sellToNPC(gemId)
      ).to.be.revertedWith("GemBet: not the owner");
    });

    it("should reject sell of already processed gem", async function () {
      await gemBetContract.connect(signers.alice).cutGem(gemId);

      await expect(
        gemBetContract.connect(signers.alice).sellToNPC(gemId)
      ).to.be.revertedWith("GemBet: gem already processed");
    });
  });

  describe("User Gems", function () {
    it("should return user's gem IDs", async function () {
      const miningFee = await gemBetContract.MINING_FEE();

      // Mine 3 gems
      await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });
      await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });
      await gemBetContract.connect(signers.alice).mineGem({ value: miningFee });

      const userGems = await gemBetContract.getUserGems(signers.alice.address);
      expect(userGems.length).to.eq(3);
      expect(userGems[0]).to.eq(0);
      expect(userGems[1]).to.eq(1);
      expect(userGems[2]).to.eq(2);
    });
  });
});

