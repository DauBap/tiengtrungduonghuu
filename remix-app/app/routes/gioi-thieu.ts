import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const introductionPagePath = resolve(
  process.cwd(),
  "app",
  "assets",
  "gioi-thieu.html",
);

export async function loader() {
  const html = await readFile(introductionPagePath, "utf8");
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}
