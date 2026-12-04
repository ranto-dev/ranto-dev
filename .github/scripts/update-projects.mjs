// Met à jour la section "Projets en cours" du README avec les N dépôts
// publics modifiés le plus récemment (pushed_at). Aucune dépendance.
import { readFile, writeFile } from "node:fs/promises";

const USER = process.env.GITHUB_USER ?? "ranto-dev";
const COUNT = Number(process.env.PROJECT_COUNT ?? 3);
const README = process.env.README_PATH ?? "README.md";
const START = "<!-- PROJECTS:START -->";
const END = "<!-- PROJECTS:END -->";
const EXCLUDE = new Set([USER.toLowerCase()]); // le dépôt de profil lui-même

const headers = { Accept: "application/vnd.github+json", "User-Agent": "profile-readme-updater" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const res = await fetch(
  `https://api.github.com/users/${USER}/repos?sort=pushed&direction=desc&per_page=50&type=owner`,
  { headers },
);
if (!res.ok) {
  // On échoue sans toucher au README : mieux vaut une liste un peu ancienne qu'une section vide.
  console.error(`GitHub API ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const repos = (await res.json())
  .filter((r) => !r.fork && !r.archived && !r.private && !EXCLUDE.has(r.name.toLowerCase()))
  .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))
  .slice(0, COUNT);

if (repos.length === 0) {
  console.error("Aucun dépôt trouvé, README inchangé.");
  process.exit(1);
}

const escape = (s) => s.replace(/[<>|]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "|": "&#124;" })[c]);
const date = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const markers = ["🟢", "🔵", "⚪"];

const block = repos
  .map((r, i) => {
    const desc = r.description ? escape(r.description.trim()) : "<i>Description à venir.</i>";
    const meta = [
      r.language && `\`${r.language}\``,
      `🕒 ${date(r.pushed_at)}`,
      r.stargazers_count > 0 && `⭐ ${r.stargazers_count}`,
    ].filter(Boolean).join(" · ");
    const links = [`[Code](${r.html_url})`, r.homepage && `[Démo](${r.homepage})`].filter(Boolean).join(" · ");
    return [
      `${markers[i] ?? "⚪"} **[${r.name}](${r.html_url})** — ${meta}`,
      `> ${desc}<br>`,
      `> ${links}`,
    ].join("\n");
  })
  .join("\n\n");

const readme = await readFile(README, "utf8");
const start = readme.indexOf(START);
const end = readme.indexOf(END);
if (start === -1 || end === -1 || end < start) {
  console.error(`Marqueurs ${START} / ${END} introuvables dans ${README}.`);
  process.exit(1);
}

const next = `${readme.slice(0, start + START.length)}\n${block}\n${readme.slice(end)}`;
if (next === readme) {
  console.log("README déjà à jour.");
} else {
  await writeFile(README, next);
  console.log(`README mis à jour : ${repos.map((r) => r.name).join(", ")}`);
}
