// Generates PWA icons from one SVG. Run: node scripts/generate-icons.mjs
import sharp from "sharp";
import { writeFileSync, mkdirSync } from "node:fs";

const mark = (bg, fg, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${pad ? 0 : 112}" fill="${bg}"/>
  <g transform="translate(${pad ? 96 : 56} ${pad ? 96 : 56}) scale(${pad ? 0.625 : 0.78125})">
    <path d="M112 352V160l80 112 64-112 64 112 80-112v192" fill="none" stroke="${fg}" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/>
  </g></svg>`;

mkdirSync("public/icons", { recursive: true });
const std = mark("#0d7c7a", "#ffffff", false);
const maskable = mark("#0d7c7a", "#ffffff", true);
writeFileSync("public/icons/icon.svg", std);
await sharp(Buffer.from(std)).resize(192).png().toFile("public/icons/icon-192.png");
await sharp(Buffer.from(std)).resize(512).png().toFile("public/icons/icon-512.png");
await sharp(Buffer.from(maskable)).resize(512).png().toFile("public/icons/icon-maskable-512.png");
await sharp(Buffer.from(maskable)).resize(180).png().toFile("public/icons/apple-touch-icon.png");
await sharp(Buffer.from(std)).resize(32).png().toFile("public/favicon-32.png");
console.log("icons written");
