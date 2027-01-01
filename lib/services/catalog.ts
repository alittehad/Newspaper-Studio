export type ServiceId =
  | "instagram-facebook"
  | "reel-creator"
  | "story-creator"
  | "caption-hashtag"
  | "social-accounts"
  | "business-profile"
  | "youtube-studio";

export type ServiceDefinition = {
  id: ServiceId;
  name: string;
  description: string;
  status: "available" | "coming-soon";
  route: string;
};

export const SERVICES: ServiceDefinition[] = [
  { id: "instagram-facebook", name: "Instagram / Facebook पोस्ट", description: "पोस्ट ड्राफ्ट और प्रीव्यू", status: "available", route: "/create/post" },
  { id: "reel-creator", name: "रील क्रिएटर", description: "रील कंटेंट और कवर", status: "available", route: "/create/reel" },
  { id: "story-creator", name: "स्टोरी क्रिएटर", description: "सोशल स्टोरी ड्राफ्ट", status: "available", route: "/create/story" },
  { id: "caption-hashtag", name: "कैप्शन और हैशटैग", description: "टेक्स्ट और हैशटैग", status: "available", route: "/create/caption" },
  { id: "social-accounts", name: "सोशल अकाउंट कनेक्शन", description: "Instagram और Facebook अकाउंट", status: "available", route: "/accounts" },
  { id: "business-profile", name: "बिजनेस प्रोफाइल", description: "बिजनेस की जानकारी", status: "available", route: "/business-profile" },
  { id: "youtube-studio", name: "YouTube स्टूडियो", description: "बाद में चालू होगा", status: "coming-soon", route: "/youtube" },
];
