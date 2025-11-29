import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";
import { ethers } from "hardhat";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedGemBet = await deploy("GemBet", {
    from: deployer,
    log: true,
    value: 0, // Deploy without ETH, fund separately
  });

  console.log(`GemBet contract: `, deployedGemBet.address);

  // Fund the contract with ETH for rewards and NPC payments
  const deployerSigner = await ethers.getSigner(deployer);
  const balance = await ethers.provider.getBalance(deployer);
  const targetFund = ethers.parseEther("10");
  const gasReserve = ethers.parseEther("0.01"); // Reserve some ETH for gas
  
  if (balance > targetFund + gasReserve) {
    const fundTx = await deployerSigner.sendTransaction({
      to: deployedGemBet.address,
      value: targetFund,
    });
    await fundTx.wait();
    console.log(`Funded contract with 10 ETH`);
  } else if (balance > gasReserve) {
    const availableFund = balance - gasReserve;
    const fundTx = await deployerSigner.sendTransaction({
      to: deployedGemBet.address,
      value: availableFund,
    });
    await fundTx.wait();
    console.log(`Funded contract with ${ethers.formatEther(availableFund)} ETH (available balance)`);
  } else {
    console.log(`Skipping funding: insufficient balance. Please fund the contract manually at ${deployedGemBet.address}`);
  }
};
export default func;
func.id = "deploy_gemBet"; // id required to prevent reexecution
func.tags = ["GemBet"];

