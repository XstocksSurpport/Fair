// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract FairDividendNFT {
    string public name = "FAIR Dividend NFT";
    string public symbol = "FDN";

    uint256 public constant MAX_SUPPLY = 1000;
    uint256 public constant MINT_PRICE = 0.2 ether;

    address public owner;
    string private _baseTokenURI;
    uint256 private _totalSupply;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Minted(address indexed minter, uint256 quantity, uint256 paid);
    event BaseURIUpdated(string newBaseURI);
    event Withdrawn(address indexed to, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    constructor(string memory baseTokenURI_) {
        owner = msg.sender;
        _baseTokenURI = baseTokenURI_;
    }

    function totalSupply() external view returns (uint256) {
        return _totalSupply;
    }

    function balanceOf(address account) external view returns (uint256) {
        require(account != address(0), "Zero address");
        return _balances[account];
    }

    function ownerOf(uint256 tokenId) public view returns (address) {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "Token not minted");
        return tokenOwner;
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        require(_owners[tokenId] != address(0), "Token not minted");
        return string.concat(_baseTokenURI, _toString(tokenId), ".json");
    }

    function mint(uint256 quantity) external payable {
        require(quantity > 0, "Quantity must be > 0");
        require(quantity <= 10, "Max 10 per tx");
        require(_totalSupply + quantity <= MAX_SUPPLY, "Sold out");
        require(msg.value == MINT_PRICE * quantity, "Invalid payment");

        uint256 startId = _totalSupply + 1;
        _balances[msg.sender] += quantity;

        for (uint256 i = 0; i < quantity; i++) {
            uint256 tokenId = startId + i;
            _owners[tokenId] = msg.sender;
            emit Transfer(address(0), msg.sender, tokenId);
        }

        _totalSupply += quantity;
        emit Minted(msg.sender, quantity, msg.value);
    }

    function setBaseURI(string calldata baseTokenURI_) external onlyOwner {
        _baseTokenURI = baseTokenURI_;
        emit BaseURIUpdated(baseTokenURI_);
    }

    function withdraw(address payable to) external onlyOwner {
        require(to != address(0), "Zero address");
        uint256 amount = address(this).balance;
        require(amount > 0, "No funds");
        (bool ok, ) = to.call{value: amount}("");
        require(ok, "Withdraw failed");
        emit Withdrawn(to, amount);
    }

    function _toString(uint256 value) private pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
