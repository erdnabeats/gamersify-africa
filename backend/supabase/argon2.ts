import crypto from 'node:crypto';
import { argon2id, argon2Verify } from 'hash-wasm';

// Stands in for the argon2 package, whose compiled code cannot run on Supabase.
// Hashes are interchangeable. The cost is OWASP's 19 MB setting, because
// Supabase limits the memory and processor time of each copy of the API.
async function hash(password: string) {
  return argon2id({
    password, salt: crypto.randomBytes(16), memorySize: 19456, iterations: 2, parallelism: 1, hashLength: 32, outputType: 'encoded',
  });
}

const verify = (encoded: string, password: string) => argon2Verify({ hash: encoded, password });

export default { hash, verify };
