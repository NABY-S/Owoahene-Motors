// Creates .env.local from the example, without overwriting one you already filled in.
import { constants } from "node:fs";
import { copyFile } from "node:fs/promises";

try {
  await copyFile(".env.example", ".env.local", constants.COPYFILE_EXCL);
  console.log("Created .env.local. Open it and fill in your three Supabase values.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log(".env.local already exists, so it was left as it is.");
}
