import { readFileSync } from 'node:fs';

/** Reads a setting from the environment, then .env.local, then .env. */
export const readSetting = (name) => {
  if (process.env[name]) return process.env[name].trim();

  for (const file of ['.env.local', '.env']) {
    try {
      const line = readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .find((entry) => entry.startsWith(`${name}=`));
      if (line) {
        return line
          .slice(name.length + 1)
          .trim()
          .replace(/^(['"])(.*)\1$/, '$2');
      }
    } catch {
      /* The file is optional. */
    }
  }

  return undefined;
};
