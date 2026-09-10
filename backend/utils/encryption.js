const crypto = require('crypto');

const DB_ENCRYPTION_KEY = process.env.DB_ENCRYPTION_KEY || "default_encryption_secret_key_32_bytes";
const ENCRYPTION_ALGORITHM = "aes-256-cbc";
const ENCRYPTION_IV = Buffer.alloc(16, 0); // Deterministic fixed IV

function getSecretKey() {
    return crypto.createHash("sha256").update(DB_ENCRYPTION_KEY).digest();
}

/**
 * Encrypts a sensitive string field using AES-256-CBC with a deterministic IV.
 * @param {string} value - The plain text value to encrypt.
 * @returns {string} The base64 encrypted string.
 */
function encryptField(value) {
    if (!value) return "";
    try {
        const key = getSecretKey();
        const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, ENCRYPTION_IV);
        let encrypted = cipher.update(value, "utf8", "base64");
        encrypted += cipher.final("base64");
        return encrypted;
    } catch (e) {
        console.error("Encryption failed:", e);
        return value || "";
    }
}

/**
 * Decrypts a sensitive string field using AES-256-CBC with fallback options.
 * @param {string} value - The base64 encrypted value to decrypt.
 * @returns {string} The decrypted plain text.
 */
function decryptField(value) {
    if (!value) return "";
    try {
        const key = getSecretKey();
        const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, ENCRYPTION_IV);
        let decrypted = decipher.update(value, "base64", "utf8");
        decrypted += decipher.final("utf8");
        return decrypted.trim();
    } catch (e) {
        // Try with default fallback key if configured key is different
        const fallbackKey = "default_encryption_secret_key_32_bytes";
        if (DB_ENCRYPTION_KEY !== fallbackKey) {
            try {
                const key = crypto.createHash("sha256").update(fallbackKey).digest();
                const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, ENCRYPTION_IV);
                let decrypted = decipher.update(value, "base64", "utf8");
                decrypted += decipher.final("utf8");
                return decrypted.trim();
            } catch (err) {}
        }
        return value;
    }
}


module.exports = {
    encryptField,
    decryptField
};
