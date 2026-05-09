import Anthropic from "@anthropic-ai/sdk";
import { fetchUserTweets, getUserProfile } from "./tools/twitter.js";
import {
  generatePostingHeatmap,
  generateEngagementChart,
  generateHashtagChart,
  generateComparisonChart,
  generatePostTypeChart,
  generateDashboard,
} from "./tools/charts.js";
import type { CompetitorData, AgentOptions } from "./types.js";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Tool schemas: Claude uses these to decide which tool to call and with what args.
const TOOLS: Anthropic.Tool[] = [
  {
    name: "fetch_user_tweets",
    description: "Fetch recent tweets for a Twitter/X username using Apify.",
    input_schema: {
      type: "object",
      properties: {
        username: { type: "string", description: "Twitter handle, e.g. @openai or openai" },
        maxItems: { type: "number", description: "Max tweets to fetch (default 50, max 200)" },
      },
      required: ["username"],
    },
  },
  {
    name: "get_user_profile",
    description: "Get follower count and profile info for a Twitter user.",
    input_schema: {
      type: "object",
      properties: {
        username: { type: "string", description: "Twitter handle" },
      },
      required: ["username"],
    },
  },
  {
    name: "generate_posting_heatmap",
    description: "Generate a bubble chart showing what day+hour a user posts most.",
    input_schema: {
      type: "object",
      properties: {
        username: { type: "string" },
        tweets: { type: "array", description: "Array of tweet objects fetched earlier", items: { type: "object" } },
      },
      required: ["username", "tweets"],
    },
  },
  {
    name: "generate_engagement_chart",
    description: "Generate a line chart of likes and retweets over time.",
    input_schema: {
      type: "object",
      properties: {
        username: { type: "string" },
        tweets: { type: "array", items: { type: "object" } },
      },
      required: ["username", "tweets"],
    },
  },
  {
    name: "generate_hashtag_chart",
    description: "Generate a horizontal bar chart of the most-used hashtags.",
    input_schema: {
      type: "object",
      properties: {
        username: { type: "string" },
        tweets: { type: "array", items: { type: "object" } },
      },
      required: ["username", "tweets"],
    },
  },
  {
    name: "generate_comparison_chart",
    description: "Generate a grouped bar chart comparing avg engagement across all competitors.",
    input_schema: {
      type: "object",
      properties: {
        competitorsData: {
          type: "array",
          description: "Array of { profile, tweets } objects for each competitor",
          items: { type: "object" },
        },
      },
      required: ["competitorsData"],
    },
  },
  {
    name: "generate_post_type_chart",
    description: "Generate a doughnut chart showing the split between text, photo, video, and GIF posts.",
    input_schema: {
      type: "object",
      properties: {
        username: { type: "string" },
        tweets: { type: "array", items: { type: "object" } },
      },
      required: ["username", "tweets"],
    },
  },
  {
    name: "generate_dashboard",
    description: "Bundle all generated charts into a single HTML dashboard file. Call this last after generating all charts.",
    input_schema: {
      type: "object",
      properties: {
        competitorsData: { type: "array", items: { type: "object" } },
        chartPaths: { type: "array", items: { type: "string" }, description: "File paths returned by the chart tools" },
        analysisText: { type: "string", description: "Your written summary and key insights" },
      },
      required: ["competitorsData", "chartPaths", "analysisText"],
    },
  },
];

// Dispatch a tool call from Claude to the matching TypeScript function.
async function dispatchTool(
  name: string,
  input: Record<string, unknown>
): Promise<unknown> {
  console.log(`  → tool: ${name}`);

  switch (name) {
    case "fetch_user_tweets":
      return fetchUserTweets(input.username as string, (input.maxItems as number) ?? 50);

    case "get_user_profile":
      return getUserProfile(input.username as string);

    case "generate_posting_heatmap":
      return generatePostingHeatmap(input.username as string, input.tweets as never);

    case "generate_engagement_chart":
      return generateEngagementChart(input.username as string, input.tweets as never);

    case "generate_hashtag_chart":
      return generateHashtagChart(input.username as string, input.tweets as never);

    case "generate_comparison_chart":
      return generateComparisonChart(input.competitorsData as never);

    case "generate_post_type_chart":
      return generatePostTypeChart(input.username as string, input.tweets as never);

    case "generate_dashboard":
      return generateDashboard(
        input.competitorsData as CompetitorData[],
        input.chartPaths as string[],
        input.analysisText as string
      );

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function runAgent(options: AgentOptions): Promise<string> {
  const { competitors, maxTweetsPerUser = 50 } = options;
  const handles = competitors.map((h) => h.replace(/^@/, "")).join(", ");

  const systemPrompt = `You are a social media intelligence analyst. Your job is to analyse competitor Twitter/X accounts and produce actionable insights.

You have been given a list of competitor Twitter handles: ${handles}

Your workflow:
1. For each competitor, call get_user_profile and fetch_user_tweets (fetch up to ${maxTweetsPerUser} tweets each).
2. Generate all 5 chart types for each competitor:
   - posting heatmap (when do they post?)
   - engagement over time (likes/retweets trend)
   - hashtag chart (most-used hashtags)
   - post type breakdown (text vs photo vs video)
3. Generate one competitor_comparison chart across all accounts.
4. Write a concise, insightful analysis covering:
   - Who has the highest engagement and why
   - Best posting times and frequency patterns
   - Content themes and hashtag strategies
   - Actionable recommendations for beating these competitors
5. Call generate_dashboard last, passing all chart file paths and your analysis text.

Be systematic. Collect all data first, then generate all charts, then write analysis, then call generate_dashboard.`;

  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Please analyse these Twitter competitors and generate a full report: ${handles}`,
    },
  ];

  console.log("\nAgent started. Analysing competitors:", handles);
  console.log("This may take a few minutes...\n");

  // Agentic loop: keep going until Claude stops calling tools.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 8096,
      system: systemPrompt,
      tools: TOOLS,
      messages,
    });

    // Append the assistant turn.
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "end_turn") {
      // Claude is done — extract the final text.
      const textBlock = response.content.find((b) => b.type === "text");
      return textBlock ? (textBlock as Anthropic.TextBlock).text : "Analysis complete.";
    }

    if (response.stop_reason !== "tool_use") {
      // Unexpected stop reason — exit gracefully.
      console.warn("Unexpected stop_reason:", response.stop_reason);
      break;
    }

    // Process all tool_use blocks in this turn.
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      if (block.type !== "tool_use") continue;

      try {
        const result = await dispatchTool(block.name, block.input as Record<string, unknown>);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(result),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`  ✗ tool ${block.name} failed:`, msg);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: `Error: ${msg}`,
          is_error: true,
        });
      }
    }

    // Send tool results back to Claude.
    messages.push({ role: "user", content: toolResults });
  }

  return "Agent loop ended.";
}
