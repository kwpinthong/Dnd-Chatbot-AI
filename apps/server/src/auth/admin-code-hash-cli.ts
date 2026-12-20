// Prints the ADMIN_CODE_HASH value for the server owner's admin code (GEN-061, opens the AI usage dashboard).
// The code is read from stdin so it stays out of the command line and shell history:
//   pnpm --silent --filter @isekai/server run admin-code:hash     (type the code, Enter, then Ctrl+D / Ctrl+Z Enter)
// Only the hash is printed; put it in Railway > Variables as ADMIN_CODE_HASH.
// ISK-244: games need no create code any more, so the old create-code:hash script is gone.
import { text } from 'node:stream/consumers';
import { hashSecret } from './pin.ts';

const label = 'admin code';
if (process.stdin.isTTY) process.stderr.write(`พิมพ์ ${label} แล้วกด Enter ตามด้วย Ctrl+D (Windows: Ctrl+Z แล้ว Enter)\n`);

const code = (await text(process.stdin)).replace(/\r?\n$/, '');
if (code.trim() === '') {
  process.stderr.write(`${label} ว่าง ไม่ได้สร้าง hash\n`);
  process.exit(1);
}
process.stdout.write(`${await hashSecret(code)}\n`);
