const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "lib/firebase_options.dart"), "utf8");
const match = source.match(/static const FirebaseOptions web = FirebaseOptions\(([\s\S]*?)\n\s*\);/);
if (!match) throw new Error("Production Web FirebaseOptions block missing");
const field = (key) => {
  const found = match[1].match(new RegExp("\\b" + key + ":\\s*'([^']+)'"));
  if (!found) throw new Error("Missing Production Web Firebase field: " + key);
  return found[1];
};
const config = {
  apiKey: process.env.WEB_FIREBASE_API_KEY || "",
  appId: field("appId"),
  messagingSenderId: field("messagingSenderId"),
  projectId: field("projectId"),
  authDomain: field("authDomain"),
  measurementId: field("measurementId"),
};
if (!/^AIza[A-Za-z0-9_-]{30,}$/.test(config.apiKey) ||
    config.appId !== "1:697303475139:web:8869603bda6f1a3c3ed376" ||
    config.messagingSenderId !== "697303475139" ||
    config.projectId !== "mawda-app-2026" ||
    config.authDomain !== "mawda-app-2026.firebaseapp.com") {
  throw new Error("Production Web Firebase identity or API key is invalid");
}
// This is the same public client key already embedded by Flutter's Web build.
// Never print values or commit the generated file.
const output = path.join(root, "build/web/firebase-web-config.js");
fs.writeFileSync(output, "self.XMOOD_FIREBASE_WEB_CONFIG = Object.freeze(" +
  JSON.stringify(config) + ");\n", { mode: 0o644 });
