// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { IPrimusZKTLS, Attestation } from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";

/**
 * @title RefractDailyClaim
 * @notice Verifies Primus zkTLS drand randomness attestations on-chain for daily puzzle claims.
 */
contract RefractDailyClaim {
    IPrimusZKTLS public immutable primus;

    event DailySeedVerified(
        address indexed player,
        uint64 timestamp,
        string drandData
    );

    constructor(address primusAddress) {
        primus = IPrimusZKTLS(primusAddress);
    }

    function verifyDailySeed(Attestation calldata attestation) external {
        primus.verifyAttestation(attestation);
        emit DailySeedVerified(msg.sender, attestation.timestamp, attestation.data);
    }
}
