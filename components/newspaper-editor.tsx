"use client";

import { useEffect, useMemo, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { firestoreDb } from "@/utils/firebase/client";

type Kind = "masthead" | "headline" | "article" | "image" | "ad" | "section" | "rule";
type DesignItem = {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  image?: string;
  fontSize: number;
  color: string;
  background: string;
  columns?: number;
  align?: "left" | "center" | "right";
  fontFamily?: "serif" | "sans";
};
type DesignPage = { items: DesignItem[]; pdfBackground?: string };
type Props = {
  file?: File;
  onClose: () => void;
  pageSize: string;
  newspaperName: string;
  userId: string;
  projectId: string;
};

const PAGE_WIDTH = 760;
const SIZE_MM: Record<string, { width: number; height: number }> = {
  Broadsheet: { width: 375, height: 600 },
  Berliner: { width: 315, height: 470 },
  Tabloid: { width: 280, height: 430 },
  A4: { width: 210, height: 297 },
};
const pageHeight = (size: string) => PAGE_WIDTH * (SIZE_MM[size] || SIZE_MM.A4).height / (SIZE_MM[size] || SIZE_MM.A4).width;
const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random();

const TEMPLATE_CHOICES = [
  { id: "classic", label: "क्लासिक अखबार", note: "परंपरागत मुख्य पेज" },
  { id: "modern", label: "मॉडर्न अखबार", note: "साफ आधुनिक लेआउट" },
  { id: "compact", label: "कॉम्पैक्ट", note: "कम जगह में ज्यादा खबर" },
  { id: "breaking", label: "ब्रेकिंग न्यूज़", note: "बड़ी ताज़ा खबर" },
  { id: "photo", label: "फोटो मुख्य पेज", note: "बड़ी तस्वीर के साथ" },
  { id: "local", label: "लोकल न्यूज़", note: "शहर और वार्ड समाचार" },
  { id: "sports", label: "खेल समाचार", note: "मैच और स्कोर" },
  { id: "business", label: "बिज़नेस", note: "बाजार और व्यापार" },
  { id: "education", label: "शिक्षा", note: "स्कूल, परीक्षा, करियर" },
  { id: "entertainment", label: "मनोरंजन", note: "फिल्म और संस्कृति" },
  { id: "editorial", label: "संपादकीय", note: "विचार और राय" },
  { id: "sunday", label: "रविवार विशेष", note: "फीचर और खास लेख" },
  { id: "classified", label: "क्लासीफाइड", note: "विज्ञापन पेज" },
  { id: "marathi", label: "मराठी", note: "मराठी नमूना लेआउट" },
  { id: "gujarati", label: "ગુજરાતી", note: "ગુજરાતી નમૂનો" },
  { id: "english", label: "English", note: "English newspaper" },
  { id: "blank", label: "खाली पेज", note: "शुरू से खुद डिजाइन करें" },
  { id: "hindi-national", label: "हिंदी राष्ट्रीय दैनिक", note: "जागरण / भास्कर जैसी ब्रॉडशीट शैली" },
  { id: "hindi-regional", label: "हिंदी क्षेत्रीय संस्करण", note: "अमर उजाला / राजस्थान पत्रिका जैसी शैली" },
  { id: "hindi-premium", label: "हिंदी प्रीमियम दैनिक", note: "हिंदुस्तान / NBT जैसी आधुनिक शैली" },
  { id: "english-general", label: "अंग्रेज़ी जनरल डेली", note: "बड़े अंग्रेज़ी दैनिक जैसी शैली" },
  { id: "english-serious", label: "अंग्रेज़ी गंभीर दैनिक", note: "The Hindu जैसी संपादकीय शैली" },
  { id: "investigative", label: "खोजी रिपोर्ट अखबार", note: "Indian Express जैसी रिपोर्ट-केंद्रित शैली" },
  { id: "financial-daily", label: "फाइनेंशियल डेली", note: "Economic Times जैसी बिज़नेस शैली" },
  { id: "metro-tabloid", label: "मुंबई सिटी टैब्लॉइड", note: "Mid-Day जैसी कॉम्पैक्ट शहर शैली" },
] as const;


function item(kind: Kind, text: string, x: number, y: number, w: number, h: number, extra: Partial<DesignItem> = {}): DesignItem {
  const defaults: Record<Kind, Partial<DesignItem>> = {
    masthead: { fontSize: 43, color: "#141414", background: "transparent", align: "center", fontFamily: "serif" },
    headline: { fontSize: 29, color: "#111111", background: "transparent", align: "left", fontFamily: "serif" },
    article: { fontSize: 14, color: "#202020", background: "transparent", columns: 3, align: "left", fontFamily: "sans" },
    image: { fontSize: 14, color: "#ffffff", background: "#e8ece9" },
    ad: { fontSize: 21, color: "#242424", background: "#f0eee8", align: "center" },
    section: { fontSize: 16, color: "#ffffff", background: "#1c604c", align: "left" },
    rule: { fontSize: 2, color: "#171717", background: "#171717" },
  };
  return { id: makeId(), kind, x, y, w, h, text, ...defaults[kind], ...extra } as DesignItem;
}

function makeTemplate(template: string, name: string): DesignPage {
  const paper = (items: DesignItem[]): DesignPage => ({ items });
  const title = item("masthead", name, 24, 14, 712, 72, { fontSize: 44, align: "center" });
  const line = item("rule", "", 24, 94, 712, 4);
  const strip = (text: string, background = "#1c604c") => item("section", text, 24, 108, 712, 30, { fontSize: 15, background });
  const story = "यहाँ खबर की पूरी जानकारी लिखें। रिपोर्ट, जरूरी तथ्य, बयान और पाठकों के लिए उपयोगी जानकारी जोड़ें।";
  const smallStory = "इस खबर का विवरण यहाँ लिखें。";

  // Original, editable layouts inspired by common Indian newspaper design families.
  if (template === "hindi-national") return paper([
    item("masthead", name, 24, 12, 712, 76, { fontSize: 48, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 94, 712, 3),
    strip("राष्ट्रीय  |  देश-दुनिया  |  प्रदेश  |  कारोबार  |  खेल", "#173b2e"),
    item("headline", "देश की सबसे बड़ी खबर की मुख्य सुर्खी यहाँ लिखें", 24, 151, 712, 100, { fontSize: 38, align: "center" }),
    item("image", "मुख्य समाचार की बड़ी तस्वीर", 24, 265, 420, 250),
    item("article", story, 465, 265, 271, 250, { columns: 2, fontSize: 13 }),
    item("headline", "दूसरी प्रमुख खबर", 24, 532, 220, 50, { fontSize: 22 }),
    item("article", smallStory, 24, 590, 220, 250, { columns: 2, fontSize: 12 }),
    item("headline", "प्रदेश की बड़ी खबर", 265, 532, 220, 50, { fontSize: 22 }),
    item("article", smallStory, 265, 590, 220, 250, { columns: 2, fontSize: 12 }),
    item("headline", "आज का विशेष विश्लेषण", 505, 532, 231, 50, { fontSize: 22 }),
    item("article", story, 505, 590, 231, 250, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "hindi-regional") return paper([
    item("masthead", name, 24, 12, 712, 72, { fontSize: 46, align: "center" }),
    item("rule", "", 24, 91, 712, 4),
    strip("आपका शहर  |  जिला  |  तहसील  |  आसपास", "#8d2b22"),
    item("headline", "शहर और प्रदेश की सबसे अहम खबर", 24, 151, 712, 86, { fontSize: 35 }),
    item("image", "स्थानीय समाचार की मुख्य तस्वीर", 24, 250, 350, 230),
    item("article", story, 390, 250, 346, 230, { columns: 2, fontSize: 13 }),
    item("headline", "नगर की समस्याएँ और जनता की आवाज़", 24, 500, 350, 54, { fontSize: 23 }),
    item("article", story, 24, 564, 350, 280, { columns: 2, fontSize: 12 }),
    item("headline", "जिले की अन्य खबरें", 390, 500, 346, 54, { fontSize: 23 }),
    item("article", smallStory, 390, 564, 346, 280, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "hindi-premium") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 44, align: "left", fontFamily: "serif" }),
    item("rule", "", 24, 91, 712, 2),
    strip("आज का संस्करण  •  राजनीति  •  समाज  •  विचार  •  जीवनशैली", "#304b42"),
    item("headline", "आज की सबसे बड़ी खबर — साफ़ और प्रभावशाली प्रस्तुति", 24, 153, 470, 92, { fontSize: 33 }),
    item("image", "मुख्य खबर की तस्वीर", 515, 153, 220, 170),
    item("article", story, 24, 260, 470, 330, { columns: 3, fontSize: 13 }),
    item("headline", "देश और दुनिया से", 515, 345, 220, 50, { fontSize: 21 }),
    item("article", smallStory, 515, 405, 220, 185, { columns: 2, fontSize: 12 }),
    item("rule", "", 24, 610, 712, 2),
    item("headline", "विशेष रिपोर्ट और पाठकों के विचार", 24, 628, 712, 54, { fontSize: 25 }),
    item("article", story, 24, 690, 712, 190, { columns: 4, fontSize: 12 }),
  ]);

  if (template === "english-general") return paper([
    item("masthead", name, 24, 12, 712, 78, { fontSize: 48, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 96, 712, 4),
    strip("NATION  |  WORLD  |  CITY  |  BUSINESS  |  SPORTS", "#253d56"),
    item("headline", "Write the lead headline of today's edition", 24, 153, 712, 96, { fontSize: 37, fontFamily: "serif" }),
    item("image", "Add the lead news photograph", 24, 265, 420, 250),
    item("article", "Write the full report here with facts, quotes and context for readers.", 465, 265, 271, 250, { columns: 2, fontSize: 13, fontFamily: "serif" }),
    item("headline", "More top stories", 24, 535, 712, 50, { fontSize: 24, fontFamily: "serif" }),
    item("article", "Write another story here.", 24, 595, 224, 245, { columns: 2, fontSize: 12 }),
    item("article", "Write another story here.", 268, 595, 224, 245, { columns: 2, fontSize: 12 }),
    item("article", "Write another story here.", 512, 595, 224, 245, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "english-serious") return paper([
    item("masthead", name, 24, 16, 712, 70, { fontSize: 45, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 94, 712, 5),
    strip("EDITORIAL  |  NATIONAL  |  WORLD  |  CULTURE", "#343c44"),
    item("headline", "A considered headline for the day's most important story", 60, 153, 640, 110, { fontSize: 34, align: "center", fontFamily: "serif" }),
    item("article", "Write a detailed report with evidence, context and multiple viewpoints.", 60, 280, 300, 390, { columns: 2, fontSize: 14, fontFamily: "serif" }),
    item("image", "Add a documentary photograph", 390, 280, 310, 220),
    item("article", "Write the supporting details here.", 390, 515, 310, 155, { columns: 2, fontSize: 12, fontFamily: "serif" }),
    item("rule", "", 60, 695, 640, 2),
    item("headline", "Editorial and analysis", 60, 715, 640, 52, { fontSize: 24, align: "center", fontFamily: "serif" }),
    item("article", story, 60, 775, 640, 150, { columns: 3, fontSize: 13, fontFamily: "serif" }),
  ]);

  if (template === "investigative") return paper([
    item("masthead", name, 24, 12, 712, 70, { fontSize: 42, align: "left", fontFamily: "serif" }),
    item("rule", "", 24, 90, 712, 4),
    strip("SPECIAL INVESTIGATION  •  ग्राउंड रिपोर्ट", "#9d2929"),
    item("headline", "बड़ा खुलासा: मुख्य जांच रिपोर्ट की दमदार हेडलाइन", 24, 150, 712, 120, { fontSize: 39, fontFamily: "serif" }),
    item("article", "रिपोर्टर का नाम  |  स्थान  |  तारीख", 24, 278, 712, 25, { fontSize: 12, color: "#7a332e" }),
    item("image", "जांच रिपोर्ट की मुख्य तस्वीर", 24, 318, 350, 230),
    item("article", story, 390, 318, 346, 230, { columns: 2, fontSize: 13 }),
    item("headline", "दस्तावेज़, तथ्य और जमीनी पड़ताल", 24, 570, 712, 55, { fontSize: 25 }),
    item("article", story, 24, 635, 712, 250, { columns: 4, fontSize: 12 }),
  ]);

  if (template === "financial-daily") return paper([
    item("masthead", name, 24, 12, 712, 72, { fontSize: 43, align: "left", fontFamily: "serif" }),
    item("rule", "", 24, 92, 712, 3),
    strip("MARKETS  •  ECONOMY  •  COMPANIES  •  PERSONAL FINANCE", "#17395c"),
    item("section", "SENSEX  |  NIFTY  |  GOLD  |  DOLLAR  |  MARKET UPDATE", 24, 150, 712, 36, { background: "#e7eef5", color: "#17395c", fontSize: 14 }),
    item("headline", "बाजार और अर्थव्यवस्था की मुख्य खबर", 24, 205, 470, 88, { fontSize: 34, fontFamily: "serif" }),
    item("image", "कंपनी / बाजार की तस्वीर", 515, 205, 220, 155),
    item("article", story, 24, 305, 470, 300, { columns: 3, fontSize: 12 }),
    item("headline", "कंपनियों की खबरें", 515, 385, 220, 48, { fontSize: 21 }),
    item("article", smallStory, 515, 440, 220, 165, { columns: 2, fontSize: 11 }),
    item("rule", "", 24, 625, 712, 2),
    item("headline", "बिज़नेस, टेक्नोलॉजी और करियर", 24, 645, 712, 48, { fontSize: 23 }),
    item("article", story, 24, 704, 712, 185, { columns: 4, fontSize: 12 }),
  ]);

  if (template === "metro-tabloid") return paper([
    item("masthead", name, 24, 12, 712, 70, { fontSize: 45, align: "left" }),
    item("rule", "", 24, 90, 712, 3),
    strip("MUMBAI  •  CITY  •  PEOPLE  •  WHAT'S ON", "#b72e32"),
    item("headline", "शहर की आज की सबसे बड़ी और तेज़ खबर", 24, 150, 712, 92, { fontSize: 38 }),
    item("image", "शहर की मुख्य तस्वीर", 24, 255, 712, 300),
    item("headline", "आपके शहर की खबरें", 24, 570, 345, 50, { fontSize: 24 }),
    item("article", story, 24, 630, 345, 245, { columns: 2, fontSize: 12 }),
    item("headline", "लोग, लाइफस्टाइल और कार्यक्रम", 390, 570, 346, 50, { fontSize: 23 }),
    item("article", smallStory, 390, 630, 346, 245, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "blank") return { items: [] };

  if (template === "modern") return paper([
    item("masthead", name, 24, 18, 712, 66, { fontSize: 40, align: "left" }), line,
    strip("आज की खबरें  •  विशेष रिपोर्ट  •  देश-दुनिया"),
    item("headline", "आज की सबसे बड़ी खबर यहाँ लिखें", 24, 151, 470, 94, { fontSize: 34 }),
    item("ad", "विज्ञापन\nआपका संदेश यहाँ", 515, 151, 220, 185),
    item("article", story, 24, 265, 470, 470, { columns: 3 }),
    item("article", smallStory, 515, 365, 220, 245, { columns: 1, fontSize: 13 }),
  ]);

  if (template === "breaking") return paper([
    item("masthead", name, 24, 18, 712, 62, { fontSize: 38 }),
    strip("BREAKING NEWS  •  ताज़ा खबर", "#b51f2b"),
    item("headline", "बड़ी खबर की मुख्य हेडलाइन यहाँ लिखें", 24, 153, 712, 112, { fontSize: 40 }),
    item("article", story, 24, 285, 712, 360, { columns: 4 }),
    item("ad", "विज्ञापन स्थान", 24, 675, 712, 75),
  ]);

  if (template === "compact") return paper([
    item("masthead", name, 24, 14, 712, 65, { fontSize: 42 }), line,
    strip("आज का अंक  |  तारीख  |  शहर संस्करण", "#3e4652"),
    item("headline", "मुख्य समाचार की बड़ी हेडलाइन", 24, 154, 420, 105, { fontSize: 36 }),
    item("image", "मुख्य तस्वीर यहाँ जोड़ें", 465, 154, 270, 205),
    item("article", story, 24, 275, 420, 380, { columns: 2 }),
    item("headline", "दूसरी अहम खबर", 465, 385, 270, 55, { fontSize: 22 }),
    item("article", smallStory, 465, 450, 270, 205, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "photo") return paper([
    item("masthead", name, 24, 14, 712, 62, { fontSize: 40 }), line,
    strip("फोटो स्टोरी  •  आज की खास तस्वीर", "#263b55"),
    item("image", "बड़ी मुख्य तस्वीर यहाँ जोड़ें", 24, 152, 712, 350),
    item("headline", "तस्वीर से जुड़ी सबसे बड़ी खबर", 24, 518, 712, 82, { fontSize: 34 }),
    item("article", story, 24, 612, 440, 280, { columns: 3 }),
    item("article", smallStory, 485, 612, 250, 280, { columns: 2, fontSize: 13 }),
  ]);

  if (template === "local") return paper([
    title, line, strip("आपका शहर  •  वार्ड समाचार  •  स्थानीय रिपोर्ट", "#17634f"),
    item("headline", "शहर की सबसे बड़ी खबर यहाँ लिखें", 24, 153, 712, 78, { fontSize: 32 }),
    item("image", "स्थानीय खबर की तस्वीर", 24, 245, 330, 205),
    item("article", story, 370, 245, 366, 205, { columns: 2, fontSize: 13 }),
    item("headline", "नगरपालिका और जनसमस्याएँ", 24, 472, 340, 55, { fontSize: 22 }),
    item("article", smallStory, 24, 535, 340, 300, { columns: 2, fontSize: 13 }),
    item("headline", "आसपास की दूसरी खबरें", 385, 472, 351, 55, { fontSize: 22 }),
    item("article", story, 385, 535, 351, 300, { columns: 2, fontSize: 13 }),
  ]);

  if (template === "sports") return paper([
    item("masthead", name, 24, 14, 712, 65, { fontSize: 42 }), line,
    strip("खेल जगत  •  क्रिकेट  •  फुटबॉल  •  अन्य खेल", "#a52b2b"),
    item("headline", "मैदान की सबसे बड़ी खबर", 24, 153, 712, 75, { fontSize: 38 }),
    item("image", "मैच की मुख्य तस्वीर", 24, 240, 420, 260),
    item("article", story, 465, 240, 271, 260, { columns: 2, fontSize: 13 }),
    item("headline", "मैच का पूरा हाल", 24, 520, 330, 55, { fontSize: 23 }),
    item("article", smallStory, 24, 585, 330, 260, { columns: 2 }),
    item("headline", "स्कोर और अपडेट", 375, 520, 361, 55, { fontSize: 23 }),
    item("ad", "खेल विज्ञापन स्थान", 375, 585, 361, 125),
  ]);

  if (template === "business") return paper([
    item("masthead", name, 24, 14, 712, 65, { fontSize: 40, align: "left" }), line,
    strip("व्यापार  •  बाजार  •  अर्थव्यवस्था", "#263b55"),
    item("headline", "बाजार और कारोबार की बड़ी खबर", 24, 153, 712, 82, { fontSize: 34 }),
    item("article", story, 24, 248, 440, 390, { columns: 3 }),
    item("ad", "व्यापार विज्ञापन\nअपना विज्ञापन यहाँ लगाएँ", 485, 248, 250, 150),
    item("headline", "आज का बाजार", 485, 418, 250, 48, { fontSize: 21 }),
    item("article", smallStory, 485, 475, 250, 163, { columns: 2, fontSize: 12 }),
    item("section", "नौकरी  |  कारोबार  |  निवेश  |  तकनीक", 24, 662, 712, 32, { background: "#263b55" }),
  ]);

  if (template === "education") return paper([
    title, line, strip("शिक्षा  •  परीक्षा  •  करियर  •  युवा", "#24618a"),
    item("headline", "शिक्षा जगत की मुख्य खबर", 24, 153, 712, 78, { fontSize: 34 }),
    item("image", "स्कूल / कॉलेज की तस्वीर", 24, 244, 300, 190),
    item("article", story, 340, 244, 396, 190, { columns: 2, fontSize: 13 }),
    item("headline", "परीक्षा और परिणाम", 24, 455, 340, 52, { fontSize: 22 }),
    item("article", smallStory, 24, 515, 340, 270, { columns: 2 }),
    item("headline", "करियर मार्गदर्शन", 385, 455, 351, 52, { fontSize: 22 }),
    item("article", story, 385, 515, 351, 270, { columns: 2 }),
  ]);

  if (template === "entertainment") return paper([
    item("masthead", name, 24, 14, 712, 65, { fontSize: 40 }), line,
    strip("मनोरंजन  •  सिनेमा  •  टीवी  •  संस्कृति", "#642d69"),
    item("image", "फिल्म / कलाकार की तस्वीर", 24, 152, 712, 310),
    item("headline", "मनोरंजन की बड़ी खबर यहाँ लिखें", 24, 476, 712, 80, { fontSize: 34 }),
    item("article", story, 24, 568, 440, 290, { columns: 3 }),
    item("article", smallStory, 485, 568, 250, 290, { columns: 2 }),
  ]);

  if (template === "editorial") return paper([
    item("masthead", name, 24, 14, 712, 66, { fontSize: 43 }), line,
    strip("संपादकीय  •  विचार  •  आपकी राय", "#343b44"),
    item("headline", "आज का संपादकीय शीर्षक", 24, 153, 712, 90, { fontSize: 36, align: "center" }),
    item("article", "यहाँ संपादकीय लेख लिखें। अपना विचार, तर्क, तथ्य और निष्कर्ष विस्तार से लिखें।", 72, 260, 616, 420, { columns: 2, fontSize: 16, fontFamily: "serif" }),
    item("rule", "", 72, 700, 616, 3),
    item("headline", "पाठकों की राय", 72, 720, 250, 48, { fontSize: 22 }),
    item("article", smallStory, 72, 775, 616, 145, { columns: 3, fontSize: 13 }),
  ]);

  if (template === "sunday") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 46, align: "center" }), line,
    strip("रविवार विशेष  •  फीचर  •  जीवनशैली  •  संस्कृति", "#7b5731"),
    item("headline", "इस रविवार की खास कवर स्टोरी", 24, 153, 712, 90, { fontSize: 36 }),
    item("image", "कवर स्टोरी की तस्वीर", 24, 252, 430, 290),
    item("article", story, 475, 252, 261, 290, { columns: 2, fontSize: 13 }),
    item("headline", "खास लेख और रोचक खबरें", 24, 560, 712, 55, { fontSize: 25 }),
    item("article", story, 24, 625, 712, 245, { columns: 4 }),
  ]);

  if (template === "classified") return paper([
    item("masthead", name, 24, 14, 712, 66, { fontSize: 42 }), line,
    strip("विज्ञापन  •  कारोबार  •  नौकरी  •  प्रॉपर्टी", "#555555"),
    item("headline", "विज्ञापन और क्लासीफाइड", 24, 153, 712, 64, { fontSize: 31, align: "center" }),
    item("ad", "नौकरी के विज्ञापन\nअपना विज्ञापन यहाँ लिखें", 24, 235, 345, 170),
    item("ad", "प्रॉपर्टी विज्ञापन\nअपना विज्ञापन यहाँ लिखें", 391, 235, 345, 170),
    item("ad", "व्यापार और सेवाएँ\nअपना विज्ञापन यहाँ लिखें", 24, 425, 345, 170),
    item("ad", "विवाह / अन्य सूचना\nअपना विज्ञापन यहाँ लिखें", 391, 425, 345, 170),
    item("ad", "आपका बड़ा विज्ञापन यहाँ", 24, 615, 712, 135),
  ]);

  if (template === "marathi") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 43 }), line,
    strip("महाराष्ट्र  •  स्थानिक बातम्या  •  देश-विदेश"),
    item("headline", "आजची प्रमुख बातमी येथे लिहा", 24, 153, 712, 82, { fontSize: 34 }),
    item("image", "मुख्य बातमीचा फोटो", 24, 247, 330, 210),
    item("article", "येथे बातमीचा संपूर्ण तपशील लिहा. महत्त्वाची माहिती आणि प्रतिक्रिया जोडा.", 370, 247, 366, 300, { columns: 2, fontSize: 14 }),
    item("headline", "दुसरी महत्त्वाची बातमी", 24, 480, 330, 52, { fontSize: 22 }),
    item("article", "या बातमीचा तपशील येथे लिहा.", 24, 540, 330, 220, { columns: 2 }),
  ]);

  if (template === "gujarati") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 43 }), line,
    strip("ગુજરાત  •  સ્થાનિક સમાચાર  •  દેશ-વિદેશ", "#17634f"),
    item("headline", "આજના મુખ્ય સમાચાર અહીં લખો", 24, 153, 712, 82, { fontSize: 34 }),
    item("image", "મુખ્ય સમાચારનો ફોટો", 24, 247, 330, 210),
    item("article", "સમાચારની સંપૂર્ણ વિગતો અહીં લખો. મહત્વની માહિતી અને પ્રતિભાવો ઉમેરો.", 370, 247, 366, 300, { columns: 2, fontSize: 14 }),
    item("headline", "બીજા મહત્વના સમાચાર", 24, 480, 330, 52, { fontSize: 22 }),
    item("article", "આ સમાચારની વિગતો અહીં લખો.", 24, 540, 330, 220, { columns: 2 }),
  ]);

  if (template === "english") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 44 }), line,
    strip("NATIONAL  |  LOCAL  |  WORLD  |  BUSINESS", "#253e59"),
    item("headline", "Write the main headline of today's edition", 24, 153, 712, 82, { fontSize: 34 }),
    item("image", "Add the lead news photograph", 24, 247, 330, 210),
    item("article", "Write the complete news report here. Add facts, quotes and important details for your readers.", 370, 247, 366, 300, { columns: 2, fontSize: 14 }),
    item("headline", "More top stories", 24, 480, 330, 52, { fontSize: 22 }),
    item("article", "Write another news report here.", 24, 540, 330, 220, { columns: 2 }),
  ]);

  // Classic newspaper layout
  return paper([
    title, line, strip("राष्ट्रीय  |  स्थानीय  |  खेल  |  व्यापार"),
    item("headline", "आज की मुख्य खबर की हेडलाइन", 24, 151, 712, 82, { fontSize: 33 }),
    item("article", "खबर की शुरुआत यहाँ लिखें। महत्वपूर्ण जानकारी, बयान और रिपोर्ट का पूरा विवरण यहाँ लिखें।", 24, 247, 440, 430, { columns: 3 }),
    item("ad", "विज्ञापन\nअपना विज्ञापन यहाँ लगाएँ", 485, 247, 250, 155),
    item("headline", "दूसरी खबर की हेडलाइन", 485, 426, 250, 58, { fontSize: 21 }),
    item("article", "दूसरी खबर का विवरण यहाँ लिखें।", 485, 495, 250, 180, { columns: 2, fontSize: 12 }),
  ]);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const output: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/);
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (line && ctx.measureText(test).width > maxWidth) { output.push(line); line = word; }
      else line = test;
    }
    output.push(line);
  }
  return output;
}

async function imageFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("फोटो नहीं खुल पाई।"));
    image.src = src;
  });
}

async function compressImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  const source = await imageFromSource(objectUrl);
  URL.revokeObjectURL(objectUrl);
  const scale = Math.min(1, 1400 / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("फोटो तैयार नहीं हो पाई।");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

export default function NewspaperEditor({ file, onClose, pageSize, newspaperName, userId, projectId }: Props) {
  const [size, setSize] = useState(pageSize || "Broadsheet");
  const [name, setName] = useState(newspaperName || "मेरा अखबार");
  const [pages, setPages] = useState<DesignPage[]>([makeTemplate("classic", newspaperName || "मेरा अखबार")]);
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState("डिजाइन शुरू करें");
  const [busy, setBusy] = useState(false);
  const [columns, setColumns] = useState(3);
  const [template, setTemplate] = useState("classic");
  const [colorMode, setColorMode] = useState<"color" | "mono">("color");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [importedFile, setImportedFile] = useState<File | null>(file || null);
  const current = pages[pageIndex] || { items: [] };
  const selected = current.items.find((entry) => entry.id === selectedId) || null;
  const height = useMemo(() => pageHeight(size), [size]);

  useEffect(() => {
    let live = true;
    async function restore() {
      if (file) { if (live) setDraftLoaded(true); return; }
      try {
        const ref = doc(firestoreDb, "users", userId, "projects", projectId, "designs", "current");
        const snap = await getDoc(ref);
        if (snap.exists() && live) {
          const saved = JSON.parse(String(snap.data().design || "")) as { name?: string; size?: string; colorMode?: "color" | "mono"; template?: string; pages?: DesignPage[] };
          if (saved.pages?.length) {
            setPages(saved.pages); setName(saved.name || newspaperName); setSize(saved.size || pageSize); setColorMode(saved.colorMode || "color"); setTemplate(saved.template || "classic");
            setStatus("आपका पिछला डिजाइन खुल गया।");
          }
        }
      } catch { if (live) setStatus("नया डिजाइन शुरू करें।"); }
      if (live) setDraftLoaded(true);
    }
    void restore();
    return () => { live = false; };
  }, [userId, projectId, newspaperName, pageSize, file]);

  useEffect(() => { setImportedFile(file || null); }, [file]);

  useEffect(() => {
    if (!importedFile) return;
    let cancelled = false;
    async function importPdf() {
      setBusy(true); setStatus("PDF के पेज जोड़े जा रहे हैं...");
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await importedFile!.arrayBuffer()) }).promise;
        const imported: DesignPage[] = [];
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
          if (cancelled) break;
          const pdfPage = await pdf.getPage(pageNo);
          const viewport = pdfPage.getViewport({ scale: 1.35 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) continue;
          await pdfPage.render({ canvasContext: context, viewport }).promise;
          imported.push({ items: [], pdfBackground: canvas.toDataURL("image/jpeg", 0.8) });
        }
        if (!cancelled && imported.length) { setPages(imported); setPageIndex(0); setStatus(imported.length + " PDF पेज आयात हुए। आप इनके ऊपर नए आइटम लगा सकते हैं।"); }
        await pdf.destroy();
      } catch { if (!cancelled) setStatus("PDF आयात नहीं हो सकी।"); }
      finally { if (!cancelled) setBusy(false); }
    }
    void importPdf();
    return () => { cancelled = true; };
  }, [importedFile]);

  function updateItem(id: string, patch: Partial<DesignItem>) {
    setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: pg.items.map((entry) => entry.id === id ? { ...entry, ...patch } : entry) } : pg));
  }
  function add(kind: Kind) {
    const defaults: Record<Kind, [string, number, number, number, number]> = {
      masthead: [name, 24, 18, 712, 70],
      headline: ["नई खबर की हेडलाइन", 24, 150, 470, 76],
      article: ["यहाँ खबर की पूरी जानकारी लिखें।", 24, 250, 460, 260],
      image: ["फोटो का विवरण", 24, 530, 330, 180],
      ad: ["विज्ञापन स्थान", 390, 530, 345, 160],
      section: ["स्थानीय समाचार", 24, 105, 712, 32],
      rule: ["", 24, 145, 712, 4],
    };
    const [text, x, y, w, h] = defaults[kind];
    const created = item(kind, text, x, Math.min(y, height - 70), w, Math.min(h, height - 20), { columns: kind === "article" ? columns : undefined });
    setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, created] } : pg));
    setSelectedId(created.id);
  }
  function applyTemplate(value: string) {
    setTemplate(value);
    setPages((old) => old.map((pg, index) => index === pageIndex ? makeTemplate(value, name) : pg));
    setSelectedId(null);
  }
  function moveItem(id: string, event: React.PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    const root = event.currentTarget.parentElement;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const entry = current.items.find((it) => it.id === id);
    if (!entry) return;
    const originalX = entry.x;
    const originalY = entry.y;
    event.currentTarget.setPointerCapture(event.pointerId);
    const onMove = (pointerEvent: PointerEvent) => {
      const dx = (pointerEvent.clientX - startX) * PAGE_WIDTH / rect.width;
      const dy = (pointerEvent.clientY - startY) * PAGE_WIDTH / rect.width;
      updateItem(id, { x: Math.max(0, Math.min(PAGE_WIDTH - entry.w, originalX + dx)), y: Math.max(0, Math.min(height - entry.h, originalY + dy)) });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }
  async function addPhoto(photo?: File) {
    if (!photo) return;
    try {
      setStatus("फोटो तैयार हो रही है...");
      const data = await compressImage(photo);
      const created = item("image", photo.name, 24, 250, 330, 210, { image: data });
      setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, created] } : pg));
      setSelectedId(created.id); setStatus("फोटो जोड़ दी गई।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "फोटो नहीं जुड़ पाई।"); }
  }
  async function replaceSelectedPhoto(photo?: File) {
    if (!photo || !selected || selected.kind !== "image") return;
    try {
      setStatus("फोटो बदली जा रही है...");
      const data = await compressImage(photo);
      updateItem(selected.id, { image: data, text: photo.name });
      setStatus("चुनी हुई फोटो बदल दी गई।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "फोटो नहीं बदली जा सकी।"); }
  }
  function updateName(value: string) {
    setName(value);
    setPages((old) => old.map((pg) => ({ ...pg, items: pg.items.map((entry) => entry.kind === "masthead" && entry.y < 110 ? { ...entry, text: value } : entry) })));
  }
  function newPage() {
    setPages((old) => [...old, makeTemplate(template, name)]);
    setPageIndex(pages.length); setSelectedId(null);
  }
  function duplicatePage() {
    const clone = JSON.parse(JSON.stringify(current)) as DesignPage;
    clone.items = clone.items.map((entry) => ({ ...entry, id: makeId() }));
    setPages((old) => [...old.slice(0, pageIndex + 1), clone, ...old.slice(pageIndex + 1)]);
    setPageIndex(pageIndex + 1); setSelectedId(null);
  }
  function deletePage() {
    if (pages.length <= 1) { setPages([{ items: [] }]); setSelectedId(null); return; }
    setPages((old) => old.filter((_, index) => index !== pageIndex));
    setPageIndex(Math.max(0, pageIndex - 1)); setSelectedId(null);
  }
  async function saveDesign() {
    setBusy(true); setStatus("डिजाइन ऑनलाइन सेव हो रहा है...");
    try {
      const design = JSON.stringify({ version: 1, name, size, colorMode, template, pages });
      if (design.length > 850000 || new TextEncoder().encode(design).length > 850000) throw new Error("डिजाइन बड़ा है। कुछ फोटो हटाकर फिर सेव करें।");
      await setDoc(doc(firestoreDb, "users", userId, "projects", projectId, "designs", "current"), { design, updatedAt: serverTimestamp() });
      setStatus("डिजाइन आपके अकाउंट में ऑनलाइन सेव हो गया।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "ऑनलाइन सेव नहीं हो पाया।"); }
    finally { setBusy(false); }
  }
  async function exportPdf() {
    setBusy(true); setStatus("अखबार की PDF तैयार हो रही है...");
    try {
      const output = await PDFDocument.create();
      const dimensions = SIZE_MM[size] || SIZE_MM.A4;
      for (const pg of pages) {
        const canvas = document.createElement("canvas");
        canvas.width = PAGE_WIDTH * 2; canvas.height = Math.round(pageHeight(size) * 2);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.scale(2, 2);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, PAGE_WIDTH, pageHeight(size));
        if (pg.pdfBackground) {
          const bg = await imageFromSource(pg.pdfBackground);
          ctx.drawImage(bg, 0, 0, PAGE_WIDTH, pageHeight(size));
        }
        for (const entry of pg.items) {
          if (entry.kind === "rule") {
            ctx.fillStyle = entry.background; ctx.fillRect(entry.x, entry.y, entry.w, Math.max(2, entry.h)); continue;
          }
          if (entry.kind === "image" && entry.image) {
            const img = await imageFromSource(entry.image);
            ctx.drawImage(img, entry.x, entry.y, entry.w, entry.h); continue;
          }
          if (entry.kind === "ad" || entry.kind === "section") {
            ctx.fillStyle = entry.background; if (entry.background !== "transparent") ctx.fillRect(entry.x, entry.y, entry.w, entry.h);
          }
          const isHeadline = entry.kind === "headline" || entry.kind === "masthead";
          ctx.font = (isHeadline || entry.kind === "masthead" ? "bold " : "") + entry.fontSize + "px " + (entry.fontFamily === "serif" || entry.kind === "masthead" || entry.kind === "headline" ? "Georgia, serif" : "Arial, sans-serif");
          ctx.fillStyle = entry.color; ctx.textBaseline = "top";
          const pad = entry.kind === "ad" || entry.kind === "section" ? 9 : 0;
          const maxWidth = entry.w - pad * 2;
          const lineHeight = entry.fontSize * 1.3;
          const colCount = entry.kind === "article" ? Math.max(1, entry.columns || 1) : 1;
          const colGap = 15;
          const colWidth = (maxWidth - colGap * (colCount - 1)) / colCount;
          const lines = wrapText(ctx, entry.text || "", colCount > 1 ? colWidth : maxWidth);
          const maxLines = Math.max(1, Math.floor(entry.h / lineHeight));
          let lineIndex = 0;
          for (let col = 0; col < colCount && lineIndex < lines.length; col++) {
            const x = entry.x + pad + col * (colWidth + colGap);
            const maxLinesThisCol = maxLines;
            for (let row = 0; row < maxLinesThisCol && lineIndex < lines.length; row++, lineIndex++) {
              const line = lines[lineIndex];
              let lineX = x;
              if (entry.align === "center") lineX = x + Math.max(0, (colWidth - ctx.measureText(line).width) / 2);
              if (entry.align === "right") lineX = x + Math.max(0, colWidth - ctx.measureText(line).width);
              ctx.fillText(line, lineX, entry.y + pad + row * lineHeight, colCount > 1 ? colWidth : undefined);
            }
          }
        }
        if (colorMode === "mono") {
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          for (let i = 0; i < pixels.data.length; i += 4) {
            const gray = Math.round(pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114);
            pixels.data[i] = gray; pixels.data[i + 1] = gray; pixels.data[i + 2] = gray;
          }
          ctx.putImageData(pixels, 0, 0);
        }
        const embedded = await output.embedPng(canvas.toDataURL("image/png"));
        const pdfPage = output.addPage([dimensions.width * 72 / 25.4, dimensions.height * 72 / 25.4]);
        pdfPage.drawImage(embedded, { x: 0, y: 0, width: pdfPage.getWidth(), height: pdfPage.getHeight() });
      }
      const bytes = await output.save();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const link = document.createElement("a"); link.href = url; link.download = (name || "newspaper").replace(/[^a-zA-Z0-9\u0900-\u097F-]/g, "-") + ".pdf"; link.click();
      URL.revokeObjectURL(url); setStatus("आपका अखबार PDF में डाउनलोड हो गया।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "PDF नहीं बन पाई।"); }
    finally { setBusy(false); }
  }

  return <section className="full-editor">
    <div className="full-editor-top">
      <div><strong>Newspaper Studio — अखबार डिजाइनर</strong><small>{status}</small></div>
      <div className="full-editor-actions"><button type="button" onClick={saveDesign} disabled={busy || !draftLoaded}>ऑनलाइन सेव करें</button><button type="button" className="primary" onClick={exportPdf} disabled={busy}>PDF डाउनलोड</button><button type="button" onClick={onClose}>बंद करें</button></div>
    </div>
    <div className="design-settings">
      <label>अखबार का नाम<input value={name} onChange={(e) => updateName(e.target.value)} /></label>
      <label>पेज आकार<select value={size} onChange={(e) => setSize(e.target.value)}>{Object.keys(SIZE_MM).map((v) => <option key={v}>{v}</option>)}</select></label>
      <label>लेख के कॉलम<select value={columns} onChange={(e) => setColumns(Number(e.target.value))}>{[1,2,3,4,5,6].map((v) => <option key={v} value={v}>{v} कॉलम</option>)}</select></label>
      <label>तैयार अखबार टेम्पलेट<select value={template} onChange={(e) => applyTemplate(e.target.value)}>
        <optgroup label="आम अखबार"><option value="classic">क्लासिक अखबार</option><option value="modern">मॉडर्न अखबार</option><option value="compact">कॉम्पैक्ट अखबार</option><option value="breaking">ब्रेकिंग न्यूज़</option><option value="photo">फोटो मुख्य पेज</option><option value="blank">खाली पेज</option></optgroup>
        <optgroup label="समाचार श्रेणी"><option value="local">लोकल / शहर समाचार</option><option value="sports">खेल समाचार</option><option value="business">बिज़नेस / व्यापार</option><option value="education">शिक्षा / करियर</option><option value="entertainment">मनोरंजन</option><option value="editorial">संपादकीय / विचार</option><option value="sunday">रविवार विशेष</option><option value="classified">विज्ञापन / क्लासीफाइड</option></optgroup>
        <optgroup label="बड़े अखबारों जैसी शैली"><option value="hindi-national">हिंदी राष्ट्रीय दैनिक</option><option value="hindi-regional">हिंदी क्षेत्रीय संस्करण</option><option value="hindi-premium">हिंदी प्रीमियम दैनिक</option><option value="english-general">अंग्रेज़ी जनरल डेली</option><option value="english-serious">अंग्रेज़ी गंभीर दैनिक</option><option value="investigative">खोजी रिपोर्ट अखबार</option><option value="financial-daily">फाइनेंशियल डेली</option><option value="metro-tabloid">मुंबई सिटी टैब्लॉइड</option></optgroup>
        <optgroup label="भाषा आधारित"><option value="marathi">मराठी अखबार</option><option value="gujarati">ગુજરાતી અખબાર</option><option value="english">English Newspaper</option></optgroup>
      </select></label>
      <label>प्रिंट स्टाइल<select value={colorMode} onChange={(e) => setColorMode(e.target.value as "color" | "mono")}><option value="color">रंगीन अखबार</option><option value="mono">सादा / ब्लैक-एंड-व्हाइट</option></select></label>
      <label className="pdf-import-control">पुरानी PDF आयात करें<input type="file" accept="application/pdf,.pdf" onChange={(e) => { const picked = e.target.files?.[0]; if (picked) setImportedFile(picked); }} /></label>
    </div>
    <section className="template-gallery">
      <div className="template-gallery-heading"><div><h3>बड़े अखबारों जैसी तैयार डिजाइन</h3><p>नमूना देखकर चुनें। चुनते ही पेज का लेआउट बदल जाएगा; फिर अपना नाम, खबर और फोटो डालें।</p></div><span>25 डिज़ाइन</span></div>
      <div className="template-gallery-grid">
        {TEMPLATE_CHOICES.map((choice) => <button type="button" key={choice.id} className={`template-choice ${template === choice.id ? "active" : ""}`} onClick={() => applyTemplate(choice.id)}>
          <span className={`template-preview template-preview-${choice.id}`}><i /><i /><i /><i /><b /></span>
          <strong>{choice.label}</strong><small>{choice.note}</small>
          <em>{template === choice.id ? "चुना हुआ" : "यह डिजाइन चुनें"}</em>
        </button>)}
      </div>
      <p className="template-rights-note">ये मौलिक टेम्पलेट बड़े हिंदी और अंग्रेज़ी अखबारों की सामान्य छपाई शैलियों से प्रेरित हैं। किसी अखबार का असली लोगो या हूबहू पेज-कॉपी इस्तेमाल नहीं किया गया है।</p>
    </section>
    <div className="design-workspace">
      <aside className="design-sidebar">
        <h3>अखबार में जोड़ें</h3>
        <button onClick={() => add("masthead")}>अखबार का नाम</button>
        <button onClick={() => add("headline")}>बड़ी हेडलाइन</button>
        <button onClick={() => add("article")}>खबर / लेख</button>
        <label className="add-photo">फोटो जोड़ें<input type="file" accept="image/*" onChange={(e) => addPhoto(e.target.files?.[0])} /></label>
        <button onClick={() => add("ad")}>विज्ञापन बॉक्स</button>
        <button onClick={() => add("section")}>रंगीन पट्टी / सेक्शन</button>
        <button onClick={() => add("rule")}>लाइन जोड़ें</button>
        <hr />
        <h3>पेज नियंत्रण</h3>
        <button onClick={newPage}>+ नया पेज</button>
        <button onClick={duplicatePage}>पेज कॉपी करें</button>
        <button onClick={deletePage}>पेज हटाएँ</button>
        <div className="page-count">पेज {pageIndex + 1} / {pages.length}</div>
      </aside>
      <div className="design-stage">
        <div className="design-stage-toolbar"><button type="button" disabled={pageIndex === 0} onClick={() => { setPageIndex(pageIndex - 1); setSelectedId(null); }}>← पिछला पेज</button><span>खबर चुनें → दाईं ओर लिखावट बदलें → पेज पर खींचकर जगह बदलें</span><button type="button" disabled={pageIndex >= pages.length - 1} onClick={() => { setPageIndex(pageIndex + 1); setSelectedId(null); }}>अगला पेज →</button></div>
        <div className="newspaper-page" style={{ aspectRatio: `${PAGE_WIDTH} / ${height}`, filter: colorMode === "mono" ? "grayscale(1)" : "none" }} onPointerDown={() => setSelectedId(null)}>
          {current.pdfBackground && <img className="page-pdf-background" src={current.pdfBackground} alt="PDF background" />}
          {current.items.map((entry) => <div key={entry.id} onPointerDown={(e) => { setSelectedId(entry.id); moveItem(entry.id, e); }} className={`design-item kind-${entry.kind} ${selectedId === entry.id ? "chosen" : ""}`} style={{ left: entry.x / PAGE_WIDTH * 100 + "%", top: entry.y / height * 100 + "%", width: entry.w / PAGE_WIDTH * 100 + "%", height: entry.h / height * 100 + "%", color: entry.color, background: entry.kind === "image" && entry.image ? "transparent" : entry.background, fontSize: `clamp(7px, ${entry.fontSize / PAGE_WIDTH * 100}cqw, 42px)`, fontFamily: entry.fontFamily === "serif" || entry.kind === "masthead" || entry.kind === "headline" ? "Georgia, serif" : "Arial, sans-serif", textAlign: entry.align || "left", columnCount: entry.kind === "article" ? entry.columns || 1 : 1, columnRule: entry.kind === "article" && (entry.columns || 1) > 1 ? "1px solid #d8ddd9" : "none" }}>
            {entry.kind === "image" && entry.image ? <img src={entry.image} alt={entry.text || "अखबार फोटो"} /> : entry.text}
          </div>)}
        </div>
      </div>
      <aside className="design-properties">
        <h3>आसान एडिटिंग</h3>
        {selected ? <>
          {selected.kind !== "image" && selected.kind !== "rule" && <label>यहाँ खबर या हेडलाइन लिखें<textarea className="easy-text-editor" value={selected.text || ""} onChange={(e) => updateItem(selected.id, { text: e.target.value })} rows={7} placeholder="अपनी खबर यहाँ लिखें..." /></label>}
          {selected.kind === "image" && <><label>फोटो का नाम<input value={selected.text || ""} readOnly /></label><label className="replace-photo">फोटो बदलने के लिए यहाँ चुनें<input type="file" accept="image/*" onChange={(e) => replaceSelectedPhoto(e.target.files?.[0])} /></label></>}
          {selected.kind !== "image" && selected.kind !== "rule" && <>
            <div className="easy-font-size">
              <span>अक्षर छोटे-बड़े करें</span>
              <div>
                <button type="button" aria-label="अक्षर छोटे करें" onClick={() => updateItem(selected.id, { fontSize: Math.max(8, selected.fontSize - 2) })}>−</button>
                <strong>{selected.fontSize}</strong>
                <button type="button" aria-label="अक्षर बड़े करें" onClick={() => updateItem(selected.id, { fontSize: Math.min(72, selected.fontSize + 2) })}>+</button>
              </div>
            </div>
            <label>फॉन्ट का प्रकार<select value={selected.fontFamily || "sans"} onChange={(e) => updateItem(selected.id, { fontFamily: e.target.value === "serif" ? "serif" : "sans" })}><option value="sans">सादा</option><option value="serif">अखबार जैसा</option></select></label>
            <div className="easy-align">
              <span>लिखावट की जगह</span>
              <div>
                <button type="button" className={(selected.align || "left") === "left" ? "active" : ""} onClick={() => updateItem(selected.id, { align: "left" })}>बाएँ</button>
                <button type="button" className={selected.align === "center" ? "active" : ""} onClick={() => updateItem(selected.id, { align: "center" })}>बीच</button>
                <button type="button" className={selected.align === "right" ? "active" : ""} onClick={() => updateItem(selected.id, { align: "right" })}>दाएँ</button>
              </div>
            </div>
          </>}
          {selected.kind !== "image" && selected.kind !== "rule" && <label>अक्षरों का रंग<input type="color" value={selected.color} onChange={(e) => updateItem(selected.id, { color: e.target.value })} /></label>}
          {(selected.kind === "ad" || selected.kind === "section" || selected.kind === "image") && <label>बॉक्स का रंग<input type="color" value={selected.background === "transparent" ? "#ffffff" : selected.background} onChange={(e) => updateItem(selected.id, { background: e.target.value })} /></label>}
          {selected.kind === "article" && <label>खबर के कॉलम<select value={selected.columns || 1} onChange={(e) => updateItem(selected.id, { columns: Number(e.target.value) })}>{[1,2,3,4,5,6].map((v) => <option key={v} value={v}>{v} कॉलम</option>)}</select></label>}
          <details className="design-advanced">
            <summary>जगह और आकार बदलें</summary>
            <label>बाएँ-दाएँ जगह<input type="range" min="0" max={Math.max(0, PAGE_WIDTH - selected.w)} value={Math.min(selected.x, PAGE_WIDTH - selected.w)} onChange={(e) => updateItem(selected.id, { x: Number(e.target.value) })} /></label>
            <label>ऊपर-नीचे जगह<input type="range" min="0" max={Math.max(0, height - selected.h)} value={Math.min(selected.y, height - selected.h)} onChange={(e) => updateItem(selected.id, { y: Number(e.target.value) })} /></label>
            <label>चौड़ाई<input type="range" min="60" max={PAGE_WIDTH} value={selected.w} onChange={(e) => updateItem(selected.id, { w: Number(e.target.value), x: Math.min(selected.x, PAGE_WIDTH - Number(e.target.value)) })} /></label>
            <label>ऊँचाई<input type="range" min="35" max={Math.round(height)} value={selected.h} onChange={(e) => updateItem(selected.id, { h: Number(e.target.value), y: Math.min(selected.y, height - Number(e.target.value)) })} /></label>
          </details>
          <button type="button" className="delete-design-item" onClick={() => { setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: pg.items.filter((entry) => entry.id !== selected.id) } : pg)); setSelectedId(null); }}>चुना हुआ हटाएँ</button>
        </> : <p>पेज पर जिस खबर, फोटो या बॉक्स को बदलना है, उसे एक बार चुनें। टेक्स्ट यहीं लिखें। पेज पर खींचकर उसकी जगह बदलें।</p>}
      </aside>
    </div>
    {!draftLoaded && <p className="editor-saving-note">आपका पुराना डिजाइन देखा जा रहा है...</p>}
    <p className="editor-saving-note">यह एडिटर खाली पेज से नया अखबार बनाने और पुरानी PDF के ऊपर नया डिजाइन लगाने, दोनों के लिए है। मूल PDF के अंदर छपा हुआ टेक्स्ट सीधे हटाने/बदलने की सुविधा अभी नहीं है।</p>
  </section>;
}
