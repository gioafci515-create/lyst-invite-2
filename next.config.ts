import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // photographs are served at 90 (crisper type in the event photos); everything else keeps the default 75
  images: { qualities: [75, 90] },
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  // Older addresses for screens that now have their own routes. (Old in-page links like /#voice are forwarded by the
  // home page itself, because the part after # never reaches the server.)
  async redirects() {
    return [
      ["/hub", "/programme"],
      ["/prepare", "/programme"],
      ["/respond", "/details"],
      ["/participate", "/tasks"],
      // the tasks were called "moments" for a while; printed table cards may still carry those addresses
      ["/moments", "/tasks"],
      ["/moments/:id", "/tasks/:id"],
      ["/guestbook", "/voice"],
      // "for later", the guests' time capsule and the live room's letter became one letter (read tonight or sealed)
      ["/later", "/letter"],
      ["/for-later", "/letter"],
      ["/capsule", "/letter"],
      ["/interact", "/live"],
      ["/remember", "/live"],
      ["/notifications", "/updates"],
    ].map(([source, destination]) => ({ source, destination, permanent: false }));
  },
};

export default nextConfig;
