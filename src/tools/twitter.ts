import { ApifyClient } from "apify-client";
import type { Tweet, UserProfile } from "../types.js";

const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });

// Apify actor: apidojo/tweet-scraper
// Docs: https://apify.com/apidojo/tweet-scraper

export async function fetchUserTweets(
  username: string,
  maxItems: number = 50
): Promise<Tweet[]> {
  const cleanHandle = username.replace(/^@/, "");

  const run = await client.actor("apidojo/tweet-scraper").call({
    startUrls: [`https://twitter.com/${cleanHandle}`],
    maxItems,
    onlyUserTweets: true,
    addUserInfo: false,
  });

  const { items } = await client.dataset(run.defaultDatasetId).listItems();

  return items.map((item): Tweet => {
    const raw = item as Record<string, unknown>;
    const entities = (raw.entities as Record<string, unknown>) ?? {};
    const hashtags = (
      (entities.hashtags as Array<Record<string, string>>) ?? []
    ).map((h) => h.text ?? "");

    const mediaArr = (raw.extended_entities as Record<string, unknown>)
      ?.media as Array<Record<string, string>> | undefined;
    const hasMedia = Array.isArray(mediaArr) && mediaArr.length > 0;
    const mediaType = hasMedia
      ? (mediaArr![0].type as "photo" | "video" | "gif")
      : undefined;

    return {
      id: String(raw.id_str ?? raw.id ?? ""),
      text: String(raw.full_text ?? raw.text ?? ""),
      createdAt: String(raw.created_at ?? ""),
      likeCount: Number(raw.favorite_count ?? 0),
      retweetCount: Number(raw.retweet_count ?? 0),
      replyCount: Number(raw.reply_count ?? 0),
      quoteCount: Number(raw.quote_count ?? 0),
      hashtags,
      hasMedia,
      mediaType,
      url: `https://twitter.com/${cleanHandle}/status/${String(raw.id_str ?? raw.id ?? "")}`,
    };
  });
}

export async function getUserProfile(username: string): Promise<UserProfile> {
  const cleanHandle = username.replace(/^@/, "");

  const run = await client.actor("apidojo/tweet-scraper").call({
    startUrls: [`https://twitter.com/${cleanHandle}`],
    maxItems: 1,
    onlyUserTweets: true,
    addUserInfo: true,
  });

  const { items } = await client.dataset(run.defaultDatasetId).listItems();

  if (items.length === 0) {
    throw new Error(`Could not find profile for @${cleanHandle}`);
  }

  const raw = items[0] as Record<string, unknown>;
  const user = (raw.user as Record<string, unknown>) ?? raw;

  return {
    username: String(user.screen_name ?? cleanHandle),
    displayName: String(user.name ?? cleanHandle),
    followersCount: Number(user.followers_count ?? 0),
    followingCount: Number(user.friends_count ?? 0),
    tweetsCount: Number(user.statuses_count ?? 0),
    description: String(user.description ?? ""),
    verified: Boolean(user.verified ?? false),
  };
}
