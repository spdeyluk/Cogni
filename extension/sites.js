// Every site and tool the extension knows. Shared by the popup and the content
// script. A tool is switched on for a page by adding "<site>.<tool>" to the
// page's <html data-cogni> attribute; content.css does the hiding.
// Site marks are the real brand logos, paths from Simple Icons (CC0, simple-icons 16.41.0):
// `glyph` is the one-colour shape (hero badge, watermark), `logo` the full-colour mark for
// the site rail.
const COGNI_SITES = [
  {
    id: "youtube",
    name: "YouTube",
    hosts: ["youtube.com"],
    glyph: '<path fill="currentColor" stroke="none" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>',
    logo: '<path fill="#FF0033" stroke="none" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"/><path fill="#fff" stroke="none" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>',
    tools: [
      { id: "shorts", group: "Feed", name: "Hide Shorts", short: "Shorts", desc: "Shelves, the Shorts tab and Shorts in results. Shorts links open as normal videos.", quick: true, on: true },
      { id: "homefeed", group: "Feed", name: "Hide the home feed", short: "Home feed", desc: "The recommendation grid on the home page. Search still works.", quick: true },
      { id: "searchextras", group: "Feed", name: "Hide detours in search", short: "Search detours", desc: "\"People also watched\" and other shelves between results." },
      { id: "related", group: "Video page", name: "Hide recommended videos", short: "Up next", desc: "The column beside the video. Playlists stay.", quick: true },
      { id: "endscreen", group: "Video page", name: "Hide end screen suggestions", short: "End screens", desc: "Video tiles and cards over the player." },
      { id: "comments", group: "Video page", name: "Hide comments", short: "Comments", desc: "Under videos and on Shorts." },
      { id: "chat", group: "Video page", name: "Hide live chat", short: "Live chat", desc: "The chat beside live streams." },
      { id: "guidesubs", group: "Side menu", name: "Hide Subscriptions", short: "Subs", desc: "The channel list and its blue new-video dots. The Subscriptions page still opens from youtube.com/feed/subscriptions." },
      { id: "guideyou", group: "Side menu", name: "Hide the You section", short: "You", desc: "Your channel, history, playlists, watch later and liked videos." },
      { id: "guideexplore", group: "Side menu", name: "Hide Explore and More from YouTube", short: "Explore", desc: "Music, gaming, news, Premium and the other YouTube apps." },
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
    glyph: '<path transform="translate(1.2 1.2) scale(.9)" fill="currentColor" stroke="none" d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"/>',
    logo: '<path fill="#fff" stroke="none" transform="translate(1.2 1.2) scale(.9)" d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"/>',
    tools: [
      { id: "homefeed", group: "Feed", name: "Hide the whole home feed", short: "Feed", desc: "Every post and the For you / Following tabs on the home page. Posting still works.", quick: true },
      { id: "sidebar", group: "Feed", name: "Hide trends and suggestions", short: "Trends", desc: "Live on X, what's happening, news, who to follow and promos in the side column.", quick: true, on: true },
      { id: "newposts", group: "Feed", name: "Hide the new posts pill", short: "New posts", desc: "The blue \u2191 button with faces that pops up when people you follow post.", on: true },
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
    glyph: '<path fill="currentColor" stroke="none" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>',
    logo: '<g stroke="none" transform="translate(.6 .4) scale(.95)"><path fill="#25F4EE" transform="translate(-.7 -.6)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#FE2C55" transform="translate(.7 .6)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></g>',
    tools: [
      { id: "foryou", group: "Feed", name: "Hide the For You feed", short: "For You", desc: "The endless feed on the home page. Search and profiles still work.", quick: true, on: true },
      { id: "explore", group: "Feed", name: "Hide Explore", short: "Explore", desc: "The Explore link and its grid of trending videos.", quick: true, on: true },
      { id: "live", group: "Feed", name: "Hide LIVE", short: "LIVE", desc: "The LIVE link and the live streams page.", on: true },
      { id: "dramas", group: "Feed", name: "Hide Short dramas", short: "Dramas", desc: "The Short dramas link and page.", on: true },
      { id: "friends", group: "Feed", name: "Hide the Friends feed", short: "Friends", desc: "The Friends link and its video feed. Messages still work." },
      { id: "following", group: "Feed", name: "Hide Following accounts", short: "Following", desc: "The list of accounts you follow in the side menu, and the ringed face that replaces the Following icon.", on: true },
      { id: "comments", group: "Video", name: "Hide comments", short: "Comments", desc: "The comment list beside videos." },
      { id: "gray", group: "Video", name: "Black and white videos", short: "No colour", desc: "Videos and covers without colour." },
      { id: "counts", group: "Numbers", name: "Hide likes, comments and views", short: "Counts", desc: "Every number on videos and profiles." },
      { id: "badge", group: "Numbers", name: "Hide notification badges", short: "Badges", desc: "The red numbers on Activity and Messages.", quick: true, on: true }
    ]
  },
  {
    id: "instagram",
    name: "Instagram",
    hosts: ["instagram.com"],
    glyph: '<path fill="currentColor" stroke="none" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/>',
    logo: '<defs><radialGradient id="cogni-ig-gradient" cx=".3" cy="1.07" r="1.15"><stop offset="0" stop-color="#FDF497"/><stop offset=".08" stop-color="#FDF497"/><stop offset=".45" stop-color="#FD5949"/><stop offset=".62" stop-color="#D6249F"/><stop offset=".92" stop-color="#285AEB"/></radialGradient></defs><path fill="url(#cogni-ig-gradient)" stroke="none" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/>',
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
