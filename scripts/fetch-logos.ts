import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const OUT_DIR = path.resolve(process.cwd(), "public/logos");
const UA = "ExamingAppLogoFetcher/1.0 (https://github.com/examing; educational)";

// Official institutional emblems resolved from Wikipedia / Wikimedia Commons.
// Clusters (ckruet, gst) intentionally stay null and use their shortCode monogram.
const LOGO_SOURCES: Record<string, string> = {
  du: "https://thumb.wikimedia.org/wikipedia/en/thumb/c/cb/Dhaka_University_logo.svg/330px-Dhaka_University_logo.svg.png",
  ju: "https://thumb.wikimedia.org/wikipedia/en/thumb/a/a9/Jahangirnagar_University_Logo.svg/330px-Jahangirnagar_University_Logo.svg.png",
  ru: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/%E0%A6%B0%E0%A6%BE%E0%A6%9C%E0%A6%B6%E0%A6%BE%E0%A6%B9%E0%A7%80_%E0%A6%AC%E0%A6%BF%E0%A6%B6%E0%A7%8D%E0%A6%AC%E0%A6%AC%E0%A6%BF%E0%A6%A6%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%B2%E0%A6%AF%E0%A6%BC%E0%A7%87%E0%A6%B0_%E0%A6%B2%E0%A7%8B%E0%A6%97%E0%A7%8B.svg/330px-%E0%A6%B0%E0%A6%BE%E0%A6%9C%E0%A6%B6%E0%A6%BE%E0%A6%B9%E0%A7%80_%E0%A6%AC%E0%A6%BF%E0%A6%B6%E0%A7%8D%E0%A6%AC%E0%A6%AC%E0%A6%BF%E0%A6%A6%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%B2%E0%A6%AF%E0%A6%BC%E0%A7%87%E0%A6%B0_%E0%A6%B2%E0%A7%8B%E0%A6%97%E0%A7%8B.svg.png",
  cu: "https://thumb.wikimedia.org/wikipedia/en/thumb/8/86/University_of_Chittagong_logo.svg/330px-University_of_Chittagong_logo.svg.png",
  buet: "https://thumb.wikimedia.org/wikipedia/en/thumb/d/da/BUET_LOGO.svg/330px-BUET_LOGO.svg.png",
  ruet: "https://thumb.wikimedia.org/wikipedia/en/thumb/8/87/RUET_logo.svg/330px-RUET_logo.svg.png",
  kuet: "https://thumb.wikimedia.org/wikipedia/en/thumb/7/74/Logo_KUET.svg/330px-Logo_KUET.svg.png",
  cuet: "https://thumb.wikimedia.org/wikipedia/en/thumb/0/0e/CUET_Vector_Logo.svg/330px-CUET_Vector_Logo.svg.png",
  jnu: "https://thumb.wikimedia.org/wikipedia/en/thumb/4/47/Logo_of_Jagannath_University.svg/330px-Logo_of_Jagannath_University.svg.png",
  sust: "https://upload.wikimedia.org/wikipedia/en/d/d9/Shahjalal_University_of_Science_and_Technology_logo.png",
  ku: "https://thumb.wikimedia.org/wikipedia/en/thumb/1/13/Khulna_University_Logo.svg/330px-Khulna_University_Logo.svg.png",
  hstu: "https://upload.wikimedia.org/wikipedia/en/0/0c/HSTU_Logo.png",
  cou: "https://upload.wikimedia.org/wikipedia/en/6/65/Logo_of_Comilla_University.png",
  medical:
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Directorate_General_of_Health_Services%28DGHS%29.svg/330px-Directorate_General_of_Health_Services%28DGHS%29.svg.png",
  "dhaka-board":
    "https://thumb.wikimedia.org/wikipedia/en/thumb/2/2a/Board_of_Intermediate_and_Secondary_Education_Dhaka_Monogram.svg/330px-Board_of_Intermediate_and_Secondary_Education_Dhaka_Monogram.svg.png",
  "chattogram-board":
    "https://upload.wikimedia.org/wikipedia/en/b/b2/Logo_of_Board_of_Intermediate_and_Secondary_Education%2C_Chattogram.png",
  "rajshahi-board":
    "https://thumb.wikimedia.org/wikipedia/en/thumb/f/fa/Board_of_Intermediate_and_Secondary_Education-Rajshahi_Logo.jpg/330px-Board_of_Intermediate_and_Secondary_Education-Rajshahi_Logo.jpg",
  "khulna-board":
    "https://upload.wikimedia.org/wikipedia/en/0/0b/Board_of_Intermediate_and_Secondary_Education%2C_Jessore.png",
  "barishal-board":
    "https://upload.wikimedia.org/wikipedia/en/9/9e/Board_of_Intermediate_and_Secondary_Education%2C_Barisal.gif",
  "sylhet-board":
    "https://upload.wikimedia.org/wikipedia/en/8/8b/Logo_of_Board_of_Intermediate_and_Secondary_Education%2C_Sylhet.png",
  "dinajpur-board":
    "https://thumb.wikimedia.org/wikipedia/en/thumb/3/32/Seal_of_the_Board_of_Intermediate_and_Secondary_Education%2C_Dinajpur.svg/330px-Seal_of_the_Board_of_Intermediate_and_Secondary_Education%2C_Dinajpur.svg.png",
  "mymensingh-board":
    "https://upload.wikimedia.org/wikipedia/en/c/cb/Mymensingh_Education_Board_logo.png",
  "cumilla-board":
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Cumilla_Board_Logo.png/330px-Cumilla_Board_Logo.png",
};

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  let totalRaw = 0;
  let totalOut = 0;
  const failed: string[] = [];

  for (const [slug, url] of Object.entries(LOGO_SOURCES)) {
    try {
      const raw = await fetchBuffer(url);
      const out = await sharp(raw, { limitInputPixels: 16_000_000 })
        .resize({
          width: 128,
          height: 128,
          fit: "contain",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .webp({
          quality: 72,
          alphaQuality: 80,
          effort: 6,
          smartSubsample: true,
        })
        .toBuffer();

      await writeFile(path.join(OUT_DIR, `${slug}.webp`), out);
      totalRaw += raw.length;
      totalOut += out.length;
      const pct = Math.round((1 - out.length / raw.length) * 100);
      console.log(
        `OK  ${slug.padEnd(18)} ${(raw.length / 1024).toFixed(1).padStart(6)} KB -> ${(out.length / 1024).toFixed(1).padStart(5)} KB (${pct}% smaller)`,
      );
    } catch (err) {
      failed.push(slug);
      console.error(`ERR ${slug}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(
    `\nTotal: ${(totalRaw / 1024).toFixed(1)} KB -> ${(totalOut / 1024).toFixed(1)} KB (${Math.round((1 - totalOut / Math.max(totalRaw, 1)) * 100)}% smaller), ${failed.length} failed`,
  );
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main();
