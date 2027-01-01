// Changes an admin's password and signs that admin out everywhere: npm run admin:password -- Arnold
import { createInterface } from 'node:readline/promises';
import { db } from './db.js';
import { hashPassword, validatePasswordStrength } from './helpers.js';

const username = process.argv[2];
if (!username) {
  console.error('Usage: npm run admin:password -- <username>');
  process.exit(1);
}

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const password = await prompt.question(`New password for ${username}: `);
prompt.close();

const problems = validatePasswordStrength(password);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const { changes } = await db.run(
  'UPDATE admins SET password = ?, session_version = session_version + 1 WHERE username = ?',
  hashPassword(password),
  username,
);
console.log(changes ? `Password changed for ${username}.` : `No admin called ${username}.`);
await db.close();
process.exit(changes ? 0 : 1);
