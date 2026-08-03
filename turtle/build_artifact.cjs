/* build_artifact.cjs — inline the multi-file /turtle build into ONE self-contained
 * page. Produces:
 *   - artifact.html          : body-only fragment for the Artifact tool (no
 *                              doctype/html/head/body tags; <style> + DOM + inline <script>).
 *   - dist/index.html        : a full standalone self-contained page (for archival/local).
 * Run: node build_artifact.cjs   (from the turtle/ dir)
 */
const fs = require("fs");
const path = require("path");
const dir = __dirname;

const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");

// Extract the <style>...</style> block (keep it verbatim).
const style = html.match(/<style>[\s\S]*?<\/style>/)[0];

// Extract body inner HTML (between <body ...> and </body>).
const bodyInner = html.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1];

// The module files, in load order.
const modules = ["js/story.js", "js/render.js", "js/audio.js", "js/engine.js"]
  .map(f => fs.readFileSync(path.join(dir, f), "utf8"));

// In the body, replace the four external <script src="js/*.js"></script> tags with
// nothing (we'll append inlined modules), and grab the trailing boot <script>.
let body = bodyInner.replace(/\s*<script src="js\/[^"]+"><\/script>/g, "");
// Split off the inline boot script (the last <script>...</script> in the body).
const bootMatch = body.match(/<script>[\s\S]*<\/script>\s*$/);
const boot = bootMatch ? bootMatch[0] : "";
body = body.replace(/<script>[\s\S]*<\/script>\s*$/, "").trim();

const inlineScripts = modules.map(m => "<script>\n" + m + "\n</script>").join("\n");

// Body-only fragment for the Artifact tool.
const fragment = [style, body, inlineScripts, boot].join("\n") + "\n";
fs.writeFileSync(path.join(dir, "artifact.html"), fragment);

// Full standalone page (archival / can be opened directly).
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<style>[\s\S]*?<\/style>/, "").trim();
const standalone =
  "<!doctype html>\n<html lang=\"en\">\n<head>\n" + head + "\n" + style + "\n</head>\n<body>\n" +
  body + "\n" + inlineScripts + "\n" + boot + "\n</body>\n</html>\n";
fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
fs.writeFileSync(path.join(dir, "dist/index.html"), standalone);

console.log("artifact.html:", fs.statSync(path.join(dir, "artifact.html")).size, "bytes");
console.log("dist/index.html:", fs.statSync(path.join(dir, "dist/index.html")).size, "bytes");
