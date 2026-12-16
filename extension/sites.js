// Every site and tool the extension knows. Shared by the popup and the content
// script. A tool is switched on for a page by adding "<site>.<tool>" to the
// page's <html data-cogni> attribute; content.css does the hiding.
const COGNI_SITES = [
  {
    id: "youtube",
    name: "YouTube",
    hosts: ["youtube.com"],
    glyph: '<rect x="3" y="5.5" width="18" height="13" rx="4"/><path d="M10.25 9.4v5.2l4.5-2.6z" fill="currentColor" stroke="none"/>',
    tools: [
      { id: "shorts", group: "Feed", name: "Hide Shorts", short: "Shorts", desc: "Shelves, the Shorts tab and Shorts in results. Shorts links open as normal videos.", quick: true, on: true },
      { id: "homefeed", group: "Feed", name: "Hide the home feed", short: "Home feed", desc: "The recommendation grid on the home page. Search still works.", quick: true },
      { id: "searchextras", group: "Feed", name: "Hide detours in search", short: "Search detours", desc: "\"People also watched\" and other shelves between results." },
      { id: "related", group: "Video page", name: "Hide recommended videos", short: "Up next", desc: "The column beside the video. Playlists stay.", quick: true },
      { id: "endscreen", group: "Video page", name: "Hide end screen suggestions", short: "End screens", desc: "Video tiles and cards over the player." },
      { id: "comments", group: "Video page", name: "Hide comments", short: "Comments", desc: "Under videos and on Shorts." },
      { id: "chat", group: "Video page", name: "Hide live chat", short: "Live chat", desc: "The chat beside live streams." },
      { id: "thumbs", group: "Thumbnails", name: "Hide thumbnails", short: "Thumbnails", desc: "Plain tiles instead of images. Titles stay." },
      { id: "thumbsgray", group: "Thumbnails", name: "Black and white thumbnails", short: "No colour", desc: "Thumbnails and previews without colour." },
      { id: "views", group: "Numbers", name: "Hide view counts", short: "Views", desc: "In results, beside the video and under it." },
      { id: "likes", group: "Numbers", name: "Hide likes and subscribers", short: "Likes", desc: "Like, subscriber and comment counts." },
      { id: "badge", group: "Numbers", name: "Hide the notification badge", short: "Badge", desc: "The red number on the bell." }
    ]
  },
  {
    id: "x",
    name: "X",
    hosts: ["x.com", "twitter.com"],
    glyph: '<path d="M5 4.5l14 15M19 4.5l-14 15"/>',
    tools: [
      { id: "homefeed", group: "Feed", name: "Hide the home timeline", short: "Timeline", desc: "For you and Following on the home page. Posting still works.", quick: true },
      { id: "sidebar", group: "Feed", name: "Hide trends and suggestions", short: "Trends", desc: "What's happening, news, who to follow and promos in the side column.", quick: true, on: true },
      { id: "explore", group: "Feed", name: "Hide Explore, Grok and Premium", short: "Explore", desc: "Their links and buttons, and the Explore page under the search box." },
      { id: "media", group: "Media", name: "Hide images and videos", short: "Media", desc: "Photos, videos and link previews in posts." },
      { id: "gray", group: "Media", name: "Black and white media", short: "No colour", desc: "Photos and videos without colour." },
      { id: "counts", group: "Numbers", name: "Hide likes, reposts and views", short: "Counts", desc: "Every number under a post." },
      { id: "followers", group: "Numbers", name: "Hide follower counts", short: "Followers", desc: "Followers and following on profiles." },
      { id: "badge", group: "Numbers", name: "Hide notification badges", short: "Badges", desc: "Unread numbers and dots on Notifications, Chat and your account.", quick: true, on: true }
    ]
  },
  {
    id: "tiktok",
    name: "TikTok",
    hosts: ["tiktok.com"],
    glyph: '<path d="M14 3.5v11a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3.5c.6 2.6 2.4 4.3 5 4.7"/>',
    tools: [
      { id: "foryou", group: "Feed", name: "Hide the For You feed", short: "For You", desc: "The endless feed on the home page. Search and profiles still work.", quick: true, on: true },
      { id: "explore", group: "Feed", name: "Hide Explore and LIVE", short: "Explore", desc: "Their links and pages.", quick: true },
      { id: "comments", group: "Video", name: "Hide comments", short: "Comments", desc: "The comment list beside videos." },
      { id: "gray", group: "Video", name: "Black and white videos", short: "No colour", desc: "Videos and covers without colour." },
      { id: "counts", group: "Numbers", name: "Hide likes, comments and views", short: "Counts", desc: "Every number on videos and profiles.", quick: true }
    ]
  },
  {
    id: "instagram",
    name: "Instagram",
    hosts: ["instagram.com"],
    glyph: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.6" cy="7.4" r=".9" fill="currentColor" stroke="none"/>',
    tools: [
      { id: "reels", group: "Feed", name: "Hide Reels", short: "Reels", desc: "The Reels tab, its page and reels in your feed.", quick: true, on: true },
      { id: "explore", group: "Feed", name: "Hide Explore", short: "Explore", desc: "The Explore tab and its page.", quick: true },
      { id: "suggested", group: "Feed", name: "Hide suggested posts", short: "Suggested", desc: "Posts from accounts you don't follow." },
      { id: "stories", group: "Feed", name: "Hide stories", short: "Stories", desc: "The row of stories above the feed." },
      { id: "gray", group: "Media", name: "Black and white photos", short: "No colour", desc: "Photos and videos without colour." },
      { id: "likes", group: "Numbers", name: "Hide likes and comments", short: "Likes", desc: "Like counts and comment previews in the feed.", quick: true }
    ]
  }
];

function cogniSiteForHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^www\./, "");
  return COGNI_SITES.find((site) => site.hosts.some((h) => host === h || host.endsWith(`.${h}`))) ?? null;
}

function cogniToolOn(settings, siteId, tool) {
  const saved = settings?.[siteId]?.[tool.id];
  return typeof saved === "boolean" ? saved : Boolean(tool.on);
}
