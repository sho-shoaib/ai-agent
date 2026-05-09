export interface Tweet {
  id: string;
  text: string;
  createdAt: string;
  likeCount: number;
  retweetCount: number;
  replyCount: number;
  quoteCount: number;
  hashtags: string[];
  hasMedia: boolean;
  mediaType?: "photo" | "video" | "gif";
  url: string;
}

export interface UserProfile {
  username: string;
  displayName: string;
  followersCount: number;
  followingCount: number;
  tweetsCount: number;
  description: string;
  verified: boolean;
}

export interface CompetitorData {
  profile: UserProfile;
  tweets: Tweet[];
}

export interface ChartConfig {
  type:
    | "posting_heatmap"
    | "engagement_over_time"
    | "top_hashtags"
    | "competitor_comparison"
    | "post_type_breakdown";
  title: string;
  data: unknown;
  outputPath: string;
}

export interface AgentOptions {
  competitors: string[];
  maxTweetsPerUser?: number;
  daysBack?: number;
}
