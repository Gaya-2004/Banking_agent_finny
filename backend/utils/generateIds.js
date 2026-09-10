/**
 * Centralized ID generation utilities for Finny banking agent DB records.
 */

function generateUserId(count) {
    return (count + 1).toString();
}

function generateAccountId(userId, type) {
    return `acct_${userId}_${type}`;
}

function generateTransactionId(type) {
    return `tx_${type === 'debit' ? 'deb' : 'cred'}_${Date.now()}`;
}

module.exports = {
    generateUserId,
    generateAccountId,
    generateTransactionId
};
