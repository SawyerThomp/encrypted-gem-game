// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract GemBet is ZamaEthereumConfig {
    uint256 public constant MINING_FEE = 0.01 ether;
    uint256 public constant NPC_SELL_PRICE = 0.4 ether;
    uint256 public constant REWARD_MULTIPLIER = 0.01 ether;
    uint32 public constant MAX_GEM_VALUE = 127;

    enum ToolType {
        A,
        B,
        C
    }

    struct Gem {
        uint256 gemId;
        address owner;
        euint32 eValue;
        uint256 createdAt;
        bool appraised;
        bool cut;
        bool sold;
    }

    struct Appraisal {
        uint256 gemId;
        ToolType toolType;
        euint32 noisyValue;
        uint256 timestamp;
    }

    uint256 private _nextGemId;
    mapping(uint256 => Gem) public gems;
    mapping(uint256 => Appraisal[]) public appraisals;
    mapping(address => uint256[]) public userGems;
    mapping(uint256 => bool) public claimedRewards;

    event GemMined(uint256 indexed gemId, address indexed owner, uint256 timestamp);
    event GemAppraised(
        uint256 indexed gemId,
        ToolType toolType,
        address indexed appraiser,
        uint256 timestamp
    );
    event GemCut(uint256 indexed gemId, address indexed owner, uint256 reward);
    event GemSold(uint256 indexed gemId, address indexed owner, uint256 price);

    function mineGem() external payable returns (uint256) {
        require(msg.value >= MINING_FEE, "GemBet: insufficient mining fee");

        uint256 gemId = _nextGemId++;
        euint32 randomValue = FHE.randEuint32(128);
        
        gems[gemId] = Gem({
            gemId: gemId,
            owner: msg.sender,
            eValue: randomValue,
            createdAt: block.timestamp,
            appraised: false,
            cut: false,
            sold: false
        });

        FHE.allowThis(randomValue);
        userGems[msg.sender].push(gemId);

        if (msg.value > MINING_FEE) {
            payable(msg.sender).transfer(msg.value - MINING_FEE);
        }

        emit GemMined(gemId, msg.sender, block.timestamp);
        return gemId;
    }

    function appraiseGem(uint256 gemId, ToolType toolType) external returns (euint32) {
        Gem storage gem = gems[gemId];
        require(gem.owner != address(0), "GemBet: gem does not exist");
        require(gem.owner == msg.sender, "GemBet: not the owner");
        require(!gem.cut && !gem.sold, "GemBet: gem already processed");

        euint32 rawNoise = _generateNoise(toolType);
        euint32 noisyValue = FHE.add(gem.eValue, rawNoise);

        FHE.allowThis(noisyValue);
        FHE.allow(noisyValue, msg.sender);

        appraisals[gemId].push(Appraisal({
            gemId: gemId,
            toolType: toolType,
            noisyValue: noisyValue,
            timestamp: block.timestamp
        }));

        gem.appraised = true;

        emit GemAppraised(gemId, toolType, msg.sender, block.timestamp);
        return noisyValue;
    }

    function cutGem(uint256 gemId) external {
        Gem storage gem = gems[gemId];
        require(gem.owner != address(0), "GemBet: gem does not exist");
        require(gem.owner == msg.sender, "GemBet: not the owner");
        require(!gem.cut && !gem.sold, "GemBet: gem already processed");
        require(gem.appraised, "GemBet: gem must be appraised first");

        FHE.allow(gem.eValue, msg.sender);
        FHE.allowThis(gem.eValue);

        gem.cut = true;

        emit GemCut(gemId, msg.sender, 0);
    }

    function claimReward(uint256 gemId, uint32 value) external {
        Gem storage gem = gems[gemId];
        require(gem.owner != address(0), "GemBet: gem does not exist");
        require(gem.owner == msg.sender, "GemBet: not the owner");
        require(gem.cut, "GemBet: gem must be cut first");
        require(!claimedRewards[gemId], "GemBet: reward already claimed");
        require(value <= MAX_GEM_VALUE, "GemBet: invalid gem value");

        claimedRewards[gemId] = true;
        uint256 reward = uint256(value) * REWARD_MULTIPLIER;
        payable(msg.sender).transfer(reward);

        emit GemCut(gemId, msg.sender, reward);
    }

    function sellToNPC(uint256 gemId) external {
        Gem storage gem = gems[gemId];
        require(gem.owner != address(0), "GemBet: gem does not exist");
        require(gem.owner == msg.sender, "GemBet: not the owner");
        require(!gem.cut && !gem.sold, "GemBet: gem already processed");
        require(gem.appraised, "GemBet: gem must be appraised first");

        gem.sold = true;
        payable(msg.sender).transfer(NPC_SELL_PRICE);

        emit GemSold(gemId, msg.sender, NPC_SELL_PRICE);
    }

    function getGem(uint256 gemId) external view returns (
        address owner,
        uint256 createdAt,
        bool appraised,
        bool cut,
        bool sold
    ) {
        Gem storage gem = gems[gemId];
        require(gem.owner != address(0), "GemBet: gem does not exist");
        return (
            gem.owner,
            gem.createdAt,
            gem.appraised,
            gem.cut,
            gem.sold
        );
    }

    function getGemValue(uint256 gemId) external view returns (euint32) {
        Gem storage gem = gems[gemId];
        require(gem.owner != address(0), "GemBet: gem does not exist");
        return gem.eValue;
    }

    function getLatestNoisyValue(uint256 gemId) external view returns (euint32) {
        Appraisal[] storage gemAppraisals = appraisals[gemId];
        require(gemAppraisals.length > 0, "GemBet: no appraisals found");
        return gemAppraisals[gemAppraisals.length - 1].noisyValue;
    }

    function getUserGems(address user) external view returns (uint256[] memory) {
        return userGems[user];
    }

    function getAppraisalCount(uint256 gemId) external view returns (uint256) {
        return appraisals[gemId].length;
    }

    function _generateNoise(ToolType toolType) private returns (euint32) {
        if (toolType == ToolType.A) {
            return FHE.randEuint32(64);
        } else if (toolType == ToolType.B) {
            return FHE.randEuint32(32);
        } else {
            return FHE.randEuint32(16);
        }
    }

    receive() external payable {}

    function withdraw() external {
        payable(msg.sender).transfer(address(this).balance);
    }
}

