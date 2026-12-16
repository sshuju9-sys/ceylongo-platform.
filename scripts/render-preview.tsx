// Renders the real homepage components to a static HTML file for visual review.
// Usage: npx tsx scripts/render-preview.tsx
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePage } from "../src/components/site/HomePage";

const css = readFileSync(new URL("../src/styles/ceylongo.css", import.meta.url), "utf8");
const body = renderToStaticMarkup(<HomePage />);

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>CeylonGo | Your Journey, Our Destination.</title>
<style>${css}</style></head><body>${body}</body></html>`;

mkdirSync(new URL("../preview/", import.meta.url), { recursive: true });
writeFileSync(new URL("../preview/index.html", import.meta.url), html);
console.log("Wrote preview/index.html", html.length, "bytes");
