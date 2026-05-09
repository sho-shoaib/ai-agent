import { ChartJSNodeCanvas } from "chartjs-node-canvas";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import type { Tweet, CompetitorData } from "../types.js";

const OUTPUT_DIR = "./output";
const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 500;

const renderer = new ChartJSNodeCanvas({
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  backgroundColour: "#ffffff",
});

async function saveChart(
  config: object,
  filename: string
): Promise<string> {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const buffer = await renderer.renderToBuffer(config as Parameters<typeof renderer.renderToBuffer>[0]);
  const outPath = path.join(OUTPUT_DIR, filename);
  await writeFile(outPath, buffer);
  return outPath;
}

// Chart 1: Posting frequency heatmap (day × hour bubble chart)
export async function generatePostingHeatmap(
  username: string,
  tweets: Tweet[]
): Promise<string> {
  const counts: Record<string, number> = {};
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  for (const tweet of tweets) {
    const d = new Date(tweet.createdAt);
    const key = `${d.getDay()}-${d.getUTCHours()}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }

  const bubbles = Object.entries(counts).map(([key, v]) => {
    const [day, hour] = key.split("-").map(Number);
    return { x: hour, y: day, r: Math.min(v * 4 + 4, 22) };
  });

  return saveChart(
    {
      type: "bubble",
      data: {
        datasets: [
          {
            label: `@${username} post frequency`,
            data: bubbles,
            backgroundColor: "rgba(29, 161, 242, 0.65)",
            borderColor: "rgba(29, 161, 242, 1)",
          },
        ],
      },
      options: {
        plugins: { title: { display: true, text: `Posting Heatmap — @${username}`, font: { size: 16 } } },
        scales: {
          x: { title: { display: true, text: "Hour of Day (UTC)" }, min: 0, max: 23 },
          y: { title: { display: true, text: "Day of Week" }, min: 0, max: 6, ticks: { callback: (v: unknown) => days[v as number] } },
        },
      },
    },
    `heatmap_${username}.png`
  );
}

// Chart 2: Engagement over time (line chart)
export async function generateEngagementChart(
  username: string,
  tweets: Tweet[]
): Promise<string> {
  const sorted = [...tweets].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const labels = sorted.map((t) =>
    new Date(t.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
  );
  const likes = sorted.map((t) => t.likeCount);
  const retweets = sorted.map((t) => t.retweetCount);

  return saveChart(
    {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: "Likes", data: likes, borderColor: "#e0245e", backgroundColor: "rgba(224,36,94,0.1)", tension: 0.3, fill: true },
          { label: "Retweets", data: retweets, borderColor: "#17bf63", backgroundColor: "rgba(23,191,99,0.1)", tension: 0.3, fill: true },
        ],
      },
      options: {
        plugins: { title: { display: true, text: `Engagement Over Time — @${username}`, font: { size: 16 } } },
        scales: { x: { ticks: { maxTicksLimit: 10 } } },
      },
    },
    `engagement_${username}.png`
  );
}

// Chart 3: Top hashtags bar chart
export async function generateHashtagChart(
  username: string,
  tweets: Tweet[]
): Promise<string> {
  const counts: Record<string, number> = {};
  for (const tweet of tweets) {
    for (const tag of tweet.hashtags) {
      const t = tag.toLowerCase();
      counts[t] = (counts[t] ?? 0) + 1;
    }
  }

  const sorted = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);

  const labels = sorted.map(([tag]) => `#${tag}`);
  const data = sorted.map(([, count]) => count);

  return saveChart(
    {
      type: "bar",
      data: {
        labels,
        datasets: [{ label: "Uses", data, backgroundColor: "rgba(29,161,242,0.75)", borderRadius: 4 }],
      },
      options: {
        indexAxis: "y",
        plugins: { title: { display: true, text: `Top Hashtags — @${username}`, font: { size: 16 } }, legend: { display: false } },
        scales: { x: { title: { display: true, text: "Count" } } },
      },
    },
    `hashtags_${username}.png`
  );
}

// Chart 4: Competitor comparison (grouped bar — avg likes & retweets)
export async function generateComparisonChart(
  competitors: CompetitorData[]
): Promise<string> {
  const labels = competitors.map((c) => `@${c.profile.username}`);

  const avgLikes = competitors.map((c) => {
    if (c.tweets.length === 0) return 0;
    return Math.round(c.tweets.reduce((s, t) => s + t.likeCount, 0) / c.tweets.length);
  });
  const avgRetweets = competitors.map((c) => {
    if (c.tweets.length === 0) return 0;
    return Math.round(c.tweets.reduce((s, t) => s + t.retweetCount, 0) / c.tweets.length);
  });
  const avgReplies = competitors.map((c) => {
    if (c.tweets.length === 0) return 0;
    return Math.round(c.tweets.reduce((s, t) => s + t.replyCount, 0) / c.tweets.length);
  });

  return saveChart(
    {
      type: "bar",
      data: {
        labels,
        datasets: [
          { label: "Avg Likes", data: avgLikes, backgroundColor: "rgba(224,36,94,0.8)", borderRadius: 4 },
          { label: "Avg Retweets", data: avgRetweets, backgroundColor: "rgba(23,191,99,0.8)", borderRadius: 4 },
          { label: "Avg Replies", data: avgReplies, backgroundColor: "rgba(29,161,242,0.8)", borderRadius: 4 },
        ],
      },
      options: {
        plugins: { title: { display: true, text: "Competitor Engagement Comparison", font: { size: 16 } } },
        scales: { y: { title: { display: true, text: "Average per Tweet" } } },
      },
    },
    "comparison.png"
  );
}

// Chart 5: Post type breakdown doughnut
export async function generatePostTypeChart(
  username: string,
  tweets: Tweet[]
): Promise<string> {
  let photos = 0, videos = 0, gifs = 0, textOnly = 0;
  for (const t of tweets) {
    if (!t.hasMedia) { textOnly++; continue; }
    if (t.mediaType === "photo") photos++;
    else if (t.mediaType === "video") videos++;
    else if (t.mediaType === "gif") gifs++;
    else textOnly++;
  }

  return saveChart(
    {
      type: "doughnut",
      data: {
        labels: ["Text only", "Photo", "Video", "GIF"],
        datasets: [{
          data: [textOnly, photos, videos, gifs],
          backgroundColor: ["rgba(29,161,242,0.8)", "rgba(224,36,94,0.8)", "rgba(23,191,99,0.8)", "rgba(255,173,31,0.8)"],
        }],
      },
      options: {
        plugins: { title: { display: true, text: `Post Type Breakdown — @${username}`, font: { size: 16 } } },
      },
    },
    `posttypes_${username}.png`
  );
}

// Generate final HTML dashboard bundling all chart PNGs
export async function generateDashboard(
  competitors: CompetitorData[],
  chartPaths: string[],
  analysisText: string
): Promise<string> {
  const { readFile } = await import("fs/promises");
  const toBase64 = async (p: string) => {
    try {
      const buf = await readFile(p);
      return `data:image/png;base64,${buf.toString("base64")}`;
    } catch {
      return "";
    }
  };

  const imgs = await Promise.all(chartPaths.map(toBase64));
  const date = new Date().toLocaleDateString("en-US", { dateStyle: "full" });
  const handles = competitors.map((c) => `@${c.profile.username}`).join(", ");

  const sections = chartPaths
    .map((p, i) => {
      const label = path.basename(p, ".png").replace(/_/g, " ");
      return imgs[i]
        ? `<section><h2>${label}</h2><img src="${imgs[i]}" alt="${label}" /></section>`
        : "";
    })
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Competitor Intelligence Report</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f7f9fc; color: #14171a; }
    header { background: #1da1f2; color: #fff; padding: 2rem; }
    header h1 { font-size: 1.8rem; }
    header p { margin-top: 0.4rem; opacity: 0.85; }
    main { max-width: 960px; margin: 2rem auto; padding: 0 1rem; }
    section { background: #fff; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,.08); padding: 1.5rem; margin-bottom: 2rem; }
    section h2 { text-transform: capitalize; font-size: 1.1rem; color: #657786; margin-bottom: 1rem; }
    section img { width: 100%; border-radius: 8px; }
    .analysis { background: #fff; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,.08); padding: 1.5rem; margin-bottom: 2rem; }
    .analysis h2 { font-size: 1.2rem; margin-bottom: 1rem; color: #1da1f2; }
    .analysis pre { white-space: pre-wrap; line-height: 1.7; font-size: 0.95rem; font-family: inherit; }
    footer { text-align: center; padding: 2rem; color: #657786; font-size: 0.85rem; }
  </style>
</head>
<body>
  <header>
    <h1>Competitor Intelligence Report</h1>
    <p>Analysed: ${handles} &nbsp;·&nbsp; Generated on ${date}</p>
  </header>
  <main>
    <div class="analysis">
      <h2>Claude's Analysis</h2>
      <pre>${analysisText.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
    </div>
    ${sections}
  </main>
  <footer>Generated by Twitter Competitor Intelligence Agent</footer>
</body>
</html>`;

  await mkdir(OUTPUT_DIR, { recursive: true });
  const outPath = path.join(OUTPUT_DIR, "dashboard.html");
  await writeFile(outPath, html, "utf-8");
  return outPath;
}
