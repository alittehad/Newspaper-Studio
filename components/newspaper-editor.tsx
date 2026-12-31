"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { firebaseAuth } from "@/utils/firebase/client";
import { onAuthStateChanged } from "firebase/auth";
import { firestoreDb } from "@/utils/firebase/client";
import FabricNewspaperCanvas from "@/components/fabric-newspaper-canvas";
import RichStoryEditor from "@/components/rich-story-editor";
import PhotoCropDialog from "@/components/photo-crop-dialog";
import PagedPrintPreview from "@/components/paged-print-preview";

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
  richHtml?: string;
};
type DesignPage = { items: DesignItem[]; pdfBackground?: string; label?: string };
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
  { id: "hindi-frontpage-pro", label: "हिंदी दैनिक — प्रो फ्रंट पेज", note: "पारंपरिक ब्रॉडशीट: मास्टहेड, मुख्य खबर, फोटो और बहु-कॉलम" },
  { id: "hindi-city-pro", label: "हिंदी शहर संस्करण — प्रो", note: "लोकल रिपोर्ट, सिटी ब्रीफ, विज्ञापन और जिला खबरें" },
  { id: "english-frontpage-pro", label: "English Daily — Pro Front Page", note: "Classic broadsheet hierarchy with lead story and multi-column news" },
  { id: "edition-hindi-national", label: "पूरा हिंदी राष्ट्रीय दैनिक", note: "8 पेज: मुखपृष्ठ से विज्ञापन तक" },
  { id: "edition-hindi-regional", label: "पूरा हिंदी क्षेत्रीय अखबार", note: "6 पेज: शहर, जिला और प्रदेश" },
  { id: "edition-english", label: "पूरा अंग्रेज़ी दैनिक", note: "8 पेज का complete newspaper" },
  { id: "edition-mumbai-city", label: "पूरा मुंबई सिटी अखबार", note: "6 पेज: लोकल, ट्रैफिक और शहर" },
  { id: "edition-sunday", label: "पूरा रविवार विशेष अंक", note: "8 पेज: फीचर, जीवनशैली और मनोरंजन" },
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
  const strip = (text: string, background = "#1c604c") => item("section", text + "  |  नमूना अंक • अभ्यास हेतु", 24, 108, 712, 30, { fontSize: 15, background });
  const story = "नगर में नागरिक सुविधाओं को बेहतर बनाने के लिए नई पहल शुरू की गई है। स्थानीय प्रशासन के अनुसार पेयजल, सफाई और सड़क मरम्मत से जुड़े कामों को प्राथमिकता दी जाएगी। वार्ड स्तर पर शिकायतें दर्ज करने की व्यवस्था बनाई जाएगी और संबंधित विभागों से समयबद्ध कार्रवाई की रिपोर्ट मांगी जाएगी। नागरिकों ने कहा कि योजना का लाभ तभी मिलेगा जब काम नियमित रूप से जमीन पर दिखाई देगा। यह अभ्यास के लिए तैयार किया गया नमूना समाचार है, वास्तविक घटना की रिपोर्ट नहीं।";
  const smallStory = "स्थानीय लोगों ने सार्वजनिक सुविधाओं, सफाई और यातायात व्यवस्था में सुधार की मांग रखी। अधिकारियों से नियमित निरीक्षण और शिकायतों पर कार्रवाई की अपेक्षा जताई गई। यह केवल नमूना समाचार है।";

  // Original, editable layouts inspired by common Indian newspaper design families.
  if (template === "hindi-national") return paper([
    item("masthead", name, 24, 12, 712, 76, { fontSize: 48, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 94, 712, 3),
    strip("राष्ट्रीय  |  देश-दुनिया  |  प्रदेश  |  कारोबार  |  खेल", "#173b2e"),
    item("headline", "नगर में नागरिक सुविधाओं के लिए नई पहल, वार्ड स्तर पर शिकायत व्यवस्था बनेगी", 24, 151, 712, 100, { fontSize: 38, align: "center" }),
    item("image", "नागरिक बैठक की मुख्य तस्वीर", 24, 265, 420, 250),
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
    item("headline", "शहर में सफाई और पेयजल व्यवस्था सुधारने की नई योजना", 24, 151, 712, 86, { fontSize: 35 }),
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
    item("headline", "नागरिक सुविधाओं पर नई पहल: वार्ड स्तर पर होगी निगरानी", 24, 153, 470, 92, { fontSize: 33 }),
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
    item("headline", "City plans a new drive to improve water, roads and sanitation", 24, 153, 712, 96, { fontSize: 37, fontFamily: "serif" }),
    item("image", "मुख्य खबर की तस्वीर यहाँ लगाएँ", 24, 265, 420, 250),
    item("article", "The city is focusing on drinking water, sanitation and road repairs. Ward-level complaint desks and regular reviews are proposed. This is sample editorial content for layout demonstration, not a report of a verified event.", 465, 265, 271, 250, { columns: 2, fontSize: 13, fontFamily: "serif" }),
    item("headline", "More top stories", 24, 535, 712, 50, { fontSize: 24, fontFamily: "serif" }),
    item("article", "Residents seek better public transport, cleaner streets and timely repairs. This is sample content for the newspaper layout.", 24, 595, 224, 245, { columns: 2, fontSize: 12 }),
    item("article", "Write another story here.", 268, 595, 224, 245, { columns: 2, fontSize: 12 }),
    item("article", "Write another story here.", 512, 595, 224, 245, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "english-serious") return paper([
    item("masthead", name, 24, 16, 712, 70, { fontSize: 45, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 94, 712, 5),
    strip("EDITORIAL  |  NATIONAL  |  WORLD  |  CULTURE", "#343c44"),
    item("headline", "Public services in focus as city plans ward-level monitoring", 60, 153, 640, 110, { fontSize: 34, align: "center", fontFamily: "serif" }),
    item("article", "This sample report examines public services, civic planning and the importance of transparent monitoring. It is demonstration copy, not a verified news report.", 60, 280, 300, 390, { columns: 2, fontSize: 14, fontFamily: "serif" }),
    item("image", "विशेष रिपोर्ट की तस्वीर यहाँ लगाएँ", 390, 280, 310, 220),
    item("article", "Residents say regular updates and public accountability are essential. Sample copy for layout demonstration.", 390, 515, 310, 155, { columns: 2, fontSize: 12, fontFamily: "serif" }),
    item("rule", "", 60, 695, 640, 2),
    item("headline", "Editorial and analysis", 60, 715, 640, 52, { fontSize: 24, align: "center", fontFamily: "serif" }),
    item("article", story, 60, 775, 640, 150, { columns: 3, fontSize: 13, fontFamily: "serif" }),
  ]);

  if (template === "investigative") return paper([
    item("masthead", name, 24, 12, 712, 70, { fontSize: 42, align: "left", fontFamily: "serif" }),
    item("rule", "", 24, 90, 712, 4),
    strip("SPECIAL INVESTIGATION  •  ग्राउंड रिपोर्ट", "#9d2929"),
    item("headline", "ग्राउंड रिपोर्ट: नागरिक सुविधाओं की योजनाओं का असर कितना?", 24, 150, 712, 120, { fontSize: 39, fontFamily: "serif" }),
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
    item("headline", "छोटे कारोबार को बढ़ावा देने पर स्थानीय व्यापारियों का जोर", 24, 205, 470, 88, { fontSize: 34, fontFamily: "serif" }),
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
    item("headline", "शहर की सड़कों और यातायात पर नागरिकों ने उठाए सवाल", 24, 150, 712, 92, { fontSize: 38 }),
    item("image", "शहर की मुख्य तस्वीर", 24, 255, 712, 300),
    item("headline", "आपके शहर की खबरें", 24, 570, 345, 50, { fontSize: 24 }),
    item("article", story, 24, 630, 345, 245, { columns: 2, fontSize: 12 }),
    item("headline", "लोग, लाइफस्टाइल और कार्यक्रम", 390, 570, 346, 50, { fontSize: 23 }),
    item("article", smallStory, 390, 630, 346, 245, { columns: 2, fontSize: 12 }),
  ]);


  // Professionally structured original front-page systems: masthead metadata,
  // editorial grid, lead image/caption, byline, secondary briefs and ad inventory.
  if (template === "hindi-frontpage-pro") return paper([
    item("ad", "ई-पेपर  •  आज का मौसम", 24, 8, 150, 25, { fontSize: 9, background: "#f4f2ec" }),
    item("masthead", name, 185, 4, 390, 68, { fontSize: 49, align: "center", fontFamily: "serif" }),
    item("ad", "मूल्य ₹5  •  मुंबई संस्करण", 586, 8, 150, 25, { fontSize: 9, background: "#f4f2ec" }),
    item("rule", "", 24, 78, 712, 4),
    item("article", "वर्ष 01  |  अंक 001  |  गुरुवार, 31 दिसंबर 2026  |  www.example.in", 24, 86, 712, 18, { fontSize: 9, columns: 1, align: "center", color: "#4b4b4b" }),
    item("rule", "", 24, 108, 712, 1),
    item("section", "देश  •  प्रदेश  •  शहर  •  कारोबार  •  खेल  •  विचार", 24, 115, 712, 27, { fontSize: 13, background: "#202a27" }),
    item("section", "आज की सबसे बड़ी खबर", 24, 153, 712, 24, { fontSize: 12, background: "#e9ece8", color: "#202020" }),
    item("headline", "मुख्य समाचार की दमदार हेडलाइन यहाँ लिखें", 24, 184, 712, 86, { fontSize: 39, fontFamily: "serif" }),
    item("article", "दो पंक्तियों में खबर का सार — सबसे जरूरी तथ्य, स्थान और असर साफ लिखें।", 24, 276, 712, 34, { fontSize: 15, columns: 1, color: "#454545" }),
    item("article", "संवाददाता: नाम  •  स्थान: शहर  •  फोटो: स्टाफ रिपोर्टर", 24, 314, 712, 17, { fontSize: 9, columns: 1, color: "#777777" }),
    item("image", "मुख्य खबर की बड़ी फोटो यहाँ लगाएँ", 24, 340, 430, 250),
    item("article", "मुख्य तस्वीर का कैप्शन यहाँ लिखें।", 24, 594, 430, 20, { fontSize: 9, columns: 1, color: "#666666" }),
    item("headline", "दूसरी बड़ी खबर की हेडलाइन", 472, 340, 264, 55, { fontSize: 23 }),
    item("article", story, 472, 401, 264, 185, { columns: 2, fontSize: 11, fontFamily: "serif" }),
    item("rule", "", 472, 600, 264, 1),
    item("section", "एक नजर में", 472, 610, 264, 23, { fontSize: 12, background: "#eceeea", color: "#222222" }),
    item("headline", "शहर की तीन अहम खबरें", 472, 641, 264, 40, { fontSize: 18 }),
    item("article", "• नगर निगम की बैठक आज\n• स्कूलों में नया सत्र\n• यातायात पर विशेष अभियान", 472, 685, 264, 85, { fontSize: 11, columns: 1 }),
    item("ad", "स्थानीय विज्ञापन  •  आपका व्यवसाय यहाँ", 472, 780, 264, 105, { fontSize: 14, background: "#f3f0e7" }),
    item("rule", "", 24, 620, 430, 2),
    item("headline", "प्रदेश और देश की अन्य खबरें", 24, 632, 430, 42, { fontSize: 21 }),
    item("article", smallStory, 24, 680, 205, 200, { columns: 2, fontSize: 10 }),
    item("article", smallStory, 245, 680, 209, 200, { columns: 2, fontSize: 10 }),
    item("rule", "", 24, 900, 712, 2),
    item("article", name + "  •  आपका अखबार, आपकी आवाज़  •  पृष्ठ 1", 24, 909, 712, 18, { fontSize: 9, columns: 1, align: "center", color: "#666666" }),
  ]);

  if (template === "hindi-city-pro") return paper([
    item("masthead", name, 24, 8, 712, 66, { fontSize: 46, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 80, 712, 3),
    item("article", "मुंबई / ठाणे / पालघर संस्करण  •  दिनांक  •  अंक संख्या  •  संपर्क", 24, 88, 712, 18, { fontSize: 9, columns: 1, align: "center" }),
    item("section", "आपका शहर  |  वार्ड  |  जिला  |  प्रशासन  |  नागरिक आवाज", 24, 112, 712, 28, { fontSize: 13, background: "#8b2927" }),
    item("headline", "शहर की सबसे अहम खबर यहाँ लिखें", 24, 153, 712, 76, { fontSize: 36 }),
    item("image", "शहर / घटना की मुख्य तस्वीर", 24, 240, 350, 220),
    item("article", story, 390, 240, 346, 220, { columns: 2, fontSize: 12 }),
    item("rule", "", 24, 477, 712, 2),
    item("headline", "नगर निगम और नागरिक सुविधाएँ", 24, 490, 350, 48, { fontSize: 22 }),
    item("article", smallStory, 24, 546, 350, 205, { columns: 2, fontSize: 11 }),
    item("headline", "जिले से बड़ी खबरें", 390, 490, 346, 48, { fontSize: 22 }),
    item("article", story, 390, 546, 346, 205, { columns: 2, fontSize: 11 }),
    item("section", "सिटी ब्रीफ  •  कार्यक्रम  •  जनसमस्याएँ", 24, 770, 712, 25, { fontSize: 12, background: "#eceeea", color: "#222222" }),
    item("article", "• स्थानीय अपडेट और छोटी खबरें यहाँ लिखें।\n• नागरिक सूचना और सार्वजनिक घोषणाएँ यहाँ दें।\n• रिपोर्टर संपर्क और अगली खबर का संकेत यहाँ दें।", 24, 805, 430, 95, { fontSize: 10, columns: 1 }),
    item("ad", "स्थानीय कारोबार / क्लासीफाइड विज्ञापन", 472, 805, 264, 95, { fontSize: 13, background: "#f2eee5" }),
  ]);

  if (template === "english-frontpage-pro") return paper([
    item("masthead", name, 24, 7, 712, 70, { fontSize: 48, align: "center", fontFamily: "serif" }),
    item("rule", "", 24, 83, 712, 4),
    item("article", "MUMBAI EDITION  •  THURSDAY, DECEMBER 31, 2026  •  VOL. 01  •  NO. 001", 24, 91, 712, 18, { fontSize: 9, columns: 1, align: "center", color: "#555555" }),
    item("section", "NATION  |  WORLD  |  CITY  |  BUSINESS  |  SPORT  |  OPINION", 24, 116, 712, 27, { fontSize: 12, background: "#25394b" }),
    item("headline", "Write the lead headline of the day here", 24, 158, 712, 86, { fontSize: 39, fontFamily: "serif" }),
    item("article", "A concise standfirst goes here, explaining the central development and why it matters to readers.", 24, 250, 712, 35, { fontSize: 15, columns: 1, color: "#444444", fontFamily: "serif" }),
    item("article", "By Staff Reporter  |  City Desk  |  Photograph: Staff", 24, 290, 712, 17, { fontSize: 9, columns: 1, color: "#777777" }),
    item("image", "Lead photograph goes here", 24, 316, 430, 250),
    item("article", "Write a factual caption identifying the people, place and context in the photograph.", 24, 570, 430, 24, { fontSize: 9, columns: 1, color: "#666666" }),
    item("headline", "A second major story", 472, 316, 264, 54, { fontSize: 24, fontFamily: "serif" }),
    item("article", "Write the supporting report in this two-column space. Keep paragraphs short and facts clear.", 472, 376, 264, 180, { columns: 2, fontSize: 11, fontFamily: "serif" }),
    item("rule", "", 24, 615, 712, 2),
    item("headline", "More from across the region", 24, 628, 712, 42, { fontSize: 22, fontFamily: "serif" }),
    item("article", "A short regional report goes here with key facts and context.", 24, 680, 220, 190, { columns: 2, fontSize: 11 }),
    item("article", "A second short report goes here. Add a clear headline before publishing.", 268, 680, 220, 190, { columns: 2, fontSize: 11 }),
    item("article", "A third short report goes here. Replace this sample copy with verified information.", 512, 680, 224, 190, { columns: 2, fontSize: 11 }),
    item("rule", "", 24, 900, 712, 2),
    item("ad", "CLASSIFIEDS / LOCAL ADVERTISING", 24, 910, 712, 55, { fontSize: 14, background: "#f1efe8" }),
  ]);

  if (template === "blank") return { items: [] };

  if (template === "modern") return paper([
    item("masthead", name, 24, 18, 712, 66, { fontSize: 40, align: "left" }), line,
    strip("आज की खबरें  •  विशेष रिपोर्ट  •  देश-दुनिया"),
    item("headline", "नगर में नागरिक सुविधाओं को बेहतर बनाने की पहल", 24, 151, 470, 94, { fontSize: 34 }),
    item("ad", "विज्ञापन\nआपका संदेश यहाँ", 515, 151, 220, 185),
    item("article", story, 24, 265, 470, 470, { columns: 3 }),
    item("article", smallStory, 515, 365, 220, 245, { columns: 1, fontSize: 13 }),
  ]);

  if (template === "breaking") return paper([
    item("masthead", name, 24, 18, 712, 62, { fontSize: 38 }),
    strip("BREAKING NEWS  •  ताज़ा खबर", "#b51f2b"),
    item("headline", "नागरिक सुविधाओं पर प्रशासन की नई पहल", 24, 153, 712, 112, { fontSize: 40 }),
    item("article", story, 24, 285, 712, 360, { columns: 4 }),
    item("ad", "विज्ञापन स्थान", 24, 675, 712, 75),
  ]);

  if (template === "compact") return paper([
    item("masthead", name, 24, 14, 712, 65, { fontSize: 42 }), line,
    strip("आज का अंक  |  तारीख  |  शहर संस्करण", "#3e4652"),
    item("headline", "नगर में सफाई और पेयजल व्यवस्था सुधारने की योजना", 24, 154, 420, 105, { fontSize: 36 }),
    item("image", "मुख्य समाचार की तस्वीर यहाँ लगाएँ", 465, 154, 270, 205),
    item("article", story, 24, 275, 420, 380, { columns: 2 }),
    item("headline", "दूसरी अहम खबर", 465, 385, 270, 55, { fontSize: 22 }),
    item("article", smallStory, 465, 450, 270, 205, { columns: 2, fontSize: 12 }),
  ]);

  if (template === "photo") return paper([
    item("masthead", name, 24, 14, 712, 62, { fontSize: 40 }), line,
    strip("फोटो स्टोरी  •  नमूना अंक", "#263b55"),
    item("image", "बड़ी मुख्य तस्वीर यहाँ जोड़ें", 24, 152, 712, 350),
    item("headline", "तस्वीर के पीछे की कहानी: शहर की बदलती जरूरतें", 24, 518, 712, 82, { fontSize: 34 }),
    item("article", story, 24, 612, 440, 280, { columns: 3 }),
    item("article", smallStory, 485, 612, 250, 280, { columns: 2, fontSize: 13 }),
  ]);

  if (template === "local") return paper([
    title, line, strip("आपका शहर  •  वार्ड समाचार  •  स्थानीय रिपोर्ट", "#17634f"),
    item("headline", "वार्डों में सफाई और सड़क मरम्मत की मांग तेज", 24, 153, 712, 78, { fontSize: 32 }),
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
    item("headline", "खेल मैदानों को बेहतर बनाने की मांग, युवाओं ने रखे सुझाव", 24, 153, 712, 75, { fontSize: 38 }),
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
    item("headline", "स्थानीय कारोबार को बढ़ावा देने के लिए नई पहल पर चर्चा", 24, 153, 712, 82, { fontSize: 34 }),
    item("article", story, 24, 248, 440, 390, { columns: 3 }),
    item("ad", "व्यापार विज्ञापन\nअपना विज्ञापन यहाँ लगाएँ", 485, 248, 250, 150),
    item("headline", "आज का बाजार", 485, 418, 250, 48, { fontSize: 21 }),
    item("article", smallStory, 485, 475, 250, 163, { columns: 2, fontSize: 12 }),
    item("section", "नौकरी  |  कारोबार  |  निवेश  |  तकनीक", 24, 662, 712, 32, { background: "#263b55" }),
  ]);

  if (template === "education") return paper([
    title, line, strip("शिक्षा  •  परीक्षा  •  करियर  •  युवा", "#24618a"),
    item("headline", "स्कूलों में डिजिटल शिक्षा और पुस्तकालय सुविधाओं पर जोर", 24, 153, 712, 78, { fontSize: 34 }),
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
    item("headline", "स्थानीय कलाकारों को मंच देने के लिए सांस्कृतिक कार्यक्रम", 24, 476, 712, 80, { fontSize: 34 }),
    item("article", story, 24, 568, 440, 290, { columns: 3 }),
    item("article", smallStory, 485, 568, 250, 290, { columns: 2 }),
  ]);

  if (template === "editorial") return paper([
    item("masthead", name, 24, 14, 712, 66, { fontSize: 43 }), line,
    strip("संपादकीय  •  विचार  •  आपकी राय", "#343b44"),
    item("headline", "शहर का विकास तभी, जब नागरिकों की आवाज सुनी जाए", 24, 153, 712, 90, { fontSize: 36, align: "center" }),
    item("article", "यहाँ संपादकीय लेख लिखें। अपना विचार, तर्क, तथ्य और निष्कर्ष विस्तार से लिखें।", 72, 260, 616, 420, { columns: 2, fontSize: 16, fontFamily: "serif" }),
    item("rule", "", 72, 700, 616, 3),
    item("headline", "पाठकों की राय", 72, 720, 250, 48, { fontSize: 22 }),
    item("article", smallStory, 72, 775, 616, 145, { columns: 3, fontSize: 13 }),
  ]);

  if (template === "sunday") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 46, align: "center" }), line,
    strip("रविवार विशेष  •  फीचर  •  जीवनशैली  •  संस्कृति", "#7b5731"),
    item("headline", "रविवार विशेष: बदलते शहर में नागरिक जीवन की नई चुनौतियाँ", 24, 153, 712, 90, { fontSize: 36 }),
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
    item("headline", "शहरातील स्वच्छता आणि पाणीपुरवठा सुधारण्यासाठी नवी योजना", 24, 153, 712, 82, { fontSize: 34 }),
    item("image", "मुख्य बातमीचा फोटो", 24, 247, 330, 210),
    item("article", "येथे बातमीचा संपूर्ण तपशील लिहा. महत्त्वाची माहिती आणि प्रतिक्रिया जोडा.", 370, 247, 366, 300, { columns: 2, fontSize: 14 }),
    item("headline", "दुसरी महत्त्वाची बातमी", 24, 480, 330, 52, { fontSize: 22 }),
    item("article", "या बातमीचा तपशील येथे लिहा.", 24, 540, 330, 220, { columns: 2 }),
  ]);

  if (template === "gujarati") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 43 }), line,
    strip("ગુજરાત  •  સ્થાનિક સમાચાર  •  દેશ-વિદેશ", "#17634f"),
    item("headline", "શહેરમાં સફાઈ અને પાણી પુરવઠા સુધારવા નવી પહેલ", 24, 153, 712, 82, { fontSize: 34 }),
    item("image", "મુખ્ય સમાચારનો ફોટો", 24, 247, 330, 210),
    item("article", "સમાચારની સંપૂર્ણ વિગતો અહીં લખો. મહત્વની માહિતી અને પ્રતિભાવો ઉમેરો.", 370, 247, 366, 300, { columns: 2, fontSize: 14 }),
    item("headline", "બીજા મહત્વના સમાચાર", 24, 480, 330, 52, { fontSize: 22 }),
    item("article", "આ સમાચારની વિગતો અહીં લખો.", 24, 540, 330, 220, { columns: 2 }),
  ]);

  if (template === "english") return paper([
    item("masthead", name, 24, 14, 712, 70, { fontSize: 44 }), line,
    strip("NATIONAL  |  LOCAL  |  WORLD  |  BUSINESS", "#253e59"),
    item("headline", "City launches a sample plan to improve public services", 24, 153, 712, 82, { fontSize: 34 }),
    item("image", "Add the lead news photograph", 24, 247, 330, 210),
    item("article", "Write the complete news report here. Add facts, quotes and important details for your readers.", 370, 247, 366, 300, { columns: 2, fontSize: 14 }),
    item("headline", "More top stories", 24, 480, 330, 52, { fontSize: 22 }),
    item("article", "Write another news report here.", 24, 540, 330, 220, { columns: 2 }),
  ]);

  // Classic press-style front page: original identity, traditional grid and clear editorial hierarchy.
  return paper([
    item("ad", "आज का मौसम  •  शहर संस्करण", 24, 10, 132, 34, { fontSize: 8, background: "#f5f5f2", color: "#333333" }),
    item("masthead", name, 170, 8, 420, 66, { fontSize: 48, align: "center", fontFamily: "serif" }),
    item("ad", "मूल्य ₹5  •  ई-पेपर", 604, 10, 132, 34, { fontSize: 8, background: "#f5f5f2", color: "#333333" }),
    item("rule", "", 24, 80, 712, 3),
    item("article", "वर्ष 01  •  अंक 001  •  दिनांक: 31 दिसंबर 2026  •  मुंबई / महाराष्ट्र संस्करण", 24, 88, 712, 20, { fontSize: 8, columns: 1, color: "#444444" }),
    item("rule", "", 24, 112, 712, 1),
    strip("राष्ट्रीय  |  महाराष्ट्र  |  मुंबई  |  कारोबार  |  खेल  |  विचार", "#242b2b"),
    item("headline", "आज की सबसे बड़ी खबर यहाँ लिखें — मुख्य सुर्खी को स्पष्ट और प्रभावशाली रखें", 24, 151, 712, 94, { fontSize: 35, fontFamily: "serif" }),
    item("article", "एक या दो पंक्तियों में मुख्य खबर का सार लिखें। पाठक को खबर का महत्व और उसका असर तुरंत समझ आना चाहिए।", 24, 251, 712, 38, { fontSize: 14, columns: 1, color: "#3e4540" }),
    item("article", "रिपोर्टर: संवाददाता का नाम  •  स्थान: शहर  •  फोटो: फोटो पत्रकार", 24, 293, 712, 18, { fontSize: 8, columns: 1, color: "#5b625d" }),
    item("image", "मुख्य समाचार की बड़ी तस्वीर यहाँ लगाएँ", 24, 320, 420, 240),
    item("article", "मुख्य तस्वीर का कैप्शन यहाँ लिखें। फोटो में कौन, कहाँ और क्या दिख रहा है, स्पष्ट करें।", 24, 563, 420, 22, { fontSize: 8, columns: 1, color: "#555555" }),
    item("article", story, 24, 592, 420, 330, { columns: 3, fontSize: 8, fontFamily: "serif" }),
    item("rule", "", 455, 320, 1, 602, { background: "#b8bdb9" }),
    item("section", "आज की दूसरी बड़ी खबर", 468, 320, 268, 26, { fontSize: 12, background: "#e8ece8", color: "#222222" }),
    item("headline", "दूसरी प्रमुख खबर की हेडलाइन", 468, 355, 268, 58, { fontSize: 20, fontFamily: "serif" }),
    item("article", "रिपोर्टर: स्टाफ रिपोर्टर  •  स्थान: जिला मुख्यालय", 468, 416, 268, 16, { fontSize: 8, columns: 1, color: "#666666" }),
    item("article", smallStory, 468, 438, 268, 145, { columns: 2, fontSize: 8, fontFamily: "serif" }),
    item("rule", "", 468, 594, 268, 1),
    item("section", "संक्षिप्त खबरें", 468, 604, 268, 24, { fontSize: 11, background: "#f0f1ee", color: "#222222" }),
    item("headline", "शहर से तीन जरूरी अपडेट", 468, 636, 268, 42, { fontSize: 16 }),
    item("article", "• नागरिक सुविधाओं पर बैठक\n• स्कूलों में नया कार्यक्रम\n• यातायात व्यवस्था पर समीक्षा", 468, 682, 268, 88, { fontSize: 9, columns: 1 }),
    item("ad", "विज्ञापन स्थान  •  स्थानीय व्यापार / सेवा", 468, 782, 268, 108, { fontSize: 14, background: "#f3f1e9" }),
    item("rule", "", 24, 945, 712, 2),
    item("headline", "प्रदेश और देश की अन्य प्रमुख खबरें", 24, 958, 712, 40, { fontSize: 20 }),
    item("article", "यहाँ दूसरी और तीसरी खबर का संक्षिप्त विवरण लिखें। जरूरत के अनुसार खबरों को अलग कॉलम में रखें और हर खबर के साथ स्पष्ट शीर्षक दें।", 24, 1003, 712, 150, { columns: 4, fontSize: 8, fontFamily: "serif" }),
    item("rule", "", 24, 1165, 712, 1),
    item("article", name + "  •  आपका अखबार, आपकी आवाज़  •  पृष्ठ 1", 24, 1173, 712, 18, { fontSize: 8, columns: 1, align: "center", color: "#666666" }),
  ]);

}


function makeFullEdition(template: string, name: string): DesignPage[] | null {
  const story = "नगर में नागरिक सुविधाओं को बेहतर बनाने के लिए नई पहल शुरू की गई है। स्थानीय प्रशासन के अनुसार पेयजल, सफाई और सड़क मरम्मत से जुड़े कामों को प्राथमिकता दी जाएगी। वार्ड स्तर पर शिकायतें दर्ज करने की व्यवस्था बनाई जाएगी और संबंधित विभागों से समयबद्ध कार्रवाई की रिपोर्ट मांगी जाएगी। नागरिकों ने कहा कि योजना का लाभ तभी मिलेगा जब काम नियमित रूप से जमीन पर दिखाई देगा। यह अभ्यास के लिए तैयार किया गया नमूना समाचार है, वास्तविक घटना की रिपोर्ट नहीं।";
  const shortStory = "स्थानीय लोगों ने सार्वजनिक सुविधाओं, सफाई और यातायात व्यवस्था में सुधार की मांग रखी। अधिकारियों से नियमित निरीक्षण और शिकायतों पर कार्रवाई की अपेक्षा जताई गई। यह केवल नमूना समाचार है।";
  const page = (label: string, section: string, number: number, accent: string, content: DesignItem[]): DesignPage => ({
    label,
    items: [
      item("masthead", name, 24, 9, 712, 58, { fontSize: 39, align: "center", fontFamily: "serif" }),
      item("rule", "", 24, 73, 712, 3),
      item("section", section.toUpperCase() + "  •  नमूना अंक / SAMPLE EDITION", 24, 84, 712, 26, { fontSize: 13, background: accent }),
      item("article", "नमूना संस्करण • दिनांक: 31 दिसंबर 2026 • अभ्यास हेतु", 24, 116, 500, 20, { fontSize: 10, columns: 1, color: "#555555" }),
      item("article", "पृष्ठ " + number, 660, 116, 76, 20, { fontSize: 10, columns: 1, align: "right", color: "#555555" }),
      ...content,
      item("rule", "", 24, 1000, 712, 2),
      item("article", name + "  •  आपका अखबार, आपकी आवाज़", 24, 1007, 712, 18, { fontSize: 9, columns: 1, align: "center", color: "#777777" }),
    ],
  });
  const h = (text: string, x: number, y: number, w: number, size = 25, height = 58) => item("headline", text, x, y, w, height, { fontSize: size });
  const a = (text: string, x: number, y: number, w: number, height: number, columns = 2) => item("article", text, x, y, w, height, { fontSize: 12, columns });
  const photo = (text: string, x: number, y: number, w: number, height: number) => item("image", text, x, y, w, height);
  const ad = (text: string, x: number, y: number, w: number, height: number) => item("ad", text, x, y, w, height, { fontSize: 16 });
  const ribbon = (text: string, x: number, y: number, w: number, accent = "#ecefec") => item("section", text, x, y, w, 26, { fontSize: 13, background: accent, color: accent === "#ecefec" ? "#222222" : "#ffffff" });
  const line = (y: number) => item("rule", "", 24, y, 712, 2);
  const makeNational = () => [
    page("01 मुखपृष्ठ", "मुख्य समाचार  |  FRONT PAGE", 1, "#173b2e", [
      h("आज की सबसे बड़ी खबर की मुख्य सुर्खी यहाँ लिखें", 24, 153, 712, 38, 102),
      photo("मुख्य समाचार की बड़ी तस्वीर यहाँ लगाएँ", 24, 270, 420, 260),
      h("मुख्य खबर का उपशीर्षक यहाँ लिखें", 465, 270, 271, 60, 22),
      a(story, 465, 337, 271, 192, 2),
      line(544),
      h("देश की दूसरी प्रमुख खबर", 24, 560, 220, 54, 21), a(shortStory, 24, 620, 220, 300, 2),
      h("प्रदेश की बड़ी खबर", 265, 560, 220, 54, 21), a(shortStory, 265, 620, 220, 300, 2),
      h("आज का विशेष विश्लेषण", 505, 560, 231, 54, 21), a(shortStory, 505, 620, 231, 300, 2),
      ad("मुख्य विज्ञापन स्थान  •  विज्ञापनदाता का संदेश", 24, 930, 712, 58),
    ]),
    page("02 देश-दुनिया", "राष्ट्रीय  |  अंतरराष्ट्रीय", 2, "#283d51", [
      h("देश और दुनिया की प्रमुख खबरें", 24, 153, 712, 70, 34),
      photo("राष्ट्रीय खबर की तस्वीर", 24, 235, 330, 190), h("संसद और सरकार से जुड़ी खबर", 370, 235, 366, 52, 22),
      a(story, 370, 295, 366, 130, 2), line(440),
      h("राष्ट्रीय समाचार", 24, 455, 220, 48, 21), a(shortStory, 24, 510, 220, 420, 2),
      h("दुनिया की खबरें", 265, 455, 220, 48, 21), a(story, 265, 510, 220, 420, 2),
      h("विशेष रिपोर्ट", 505, 455, 231, 48, 21), a(shortStory, 505, 510, 231, 250, 2),
      photo("अंतरराष्ट्रीय तस्वीर", 505, 775, 231, 150),
    ]),
    page("03 शहर और प्रदेश", "शहर  |  जिला  |  प्रदेश", 3, "#8a3428", [
      h("आपके शहर की सबसे अहम खबर", 24, 153, 712, 75, 33),
      photo("शहर की मुख्य तस्वीर", 24, 240, 350, 220), a(story, 390, 240, 346, 220, 2),
      line(480), h("नगरपालिका और जनसमस्याएँ", 24, 495, 345, 52, 22), a(story, 24, 555, 345, 360, 2),
      h("जिले और आसपास की खबरें", 390, 495, 346, 52, 22), a(shortStory, 390, 555, 346, 360, 2),
      ribbon("जनता की आवाज़  |  प्रशासन  |  विकास", 24, 930, 712, "#8a3428"),
    ]),
    page("04 व्यापार और अर्थव्यवस्था", "व्यापार  |  बाजार  |  अर्थव्यवस्था", 4, "#244764", [
      h("बाजार और कारोबार की मुख्य खबर", 24, 153, 470, 78, 32),
      photo("व्यापार / बाजार की तस्वीर", 515, 153, 220, 155), a(story, 24, 242, 470, 340, 3),
      h("कंपनियों की खबरें", 515, 335, 220, 50, 21), a(shortStory, 515, 393, 220, 185, 2),
      ribbon("नौकरी  |  कारोबार  |  तकनीक  |  कृषि", 24, 610, 712, "#244764"),
      h("आज का बाजार", 24, 650, 220, 48, 22), a(shortStory, 24, 708, 220, 210, 2),
      h("बैंकिंग और वित्त", 265, 650, 220, 48, 22), a(shortStory, 265, 708, 220, 210, 2),
      h("विज्ञापन", 505, 650, 231, 48, 22), ad("आपका व्यापार विज्ञापन", 505, 708, 231, 150),
    ]),
    page("05 खेल", "खेल जगत  |  क्रिकेट  |  फुटबॉल", 5, "#a32e2e", [
      h("खेल की सबसे बड़ी खबर", 24, 153, 712, 72, 35),
      photo("मैच की मुख्य तस्वीर", 24, 238, 420, 260), h("मैच का पूरा हाल", 465, 238, 271, 52, 22), a(story, 465, 298, 271, 200, 2),
      ribbon("स्कोर बोर्ड  |  मैच अपडेट  |  खिलाड़ी", 24, 520, 712, "#a32e2e"),
      h("क्रिकेट", 24, 560, 220, 48, 22), a(shortStory, 24, 617, 220, 290, 2),
      h("फुटबॉल और अन्य खेल", 265, 560, 220, 48, 22), a(shortStory, 265, 617, 220, 290, 2),
      h("खेल विज्ञापन", 505, 560, 231, 48, 22), ad("खेल ब्रांड / स्थानीय विज्ञापन", 505, 617, 231, 140),
    ]),
    page("06 संपादकीय और विचार", "संपादकीय  |  विचार  |  पाठकों की राय", 6, "#454545", [
      h("आज का संपादकीय शीर्षक", 72, 153, 616, 86, 34),
      a("यहाँ संपादकीय लेख लिखें। विचार, तथ्य, तर्क, संदर्भ और निष्कर्ष विस्तार से लिखें।", 72, 250, 300, 430, 2),
      a(story, 390, 250, 298, 430, 2),
      line(700), h("पाठकों की राय और कॉलम", 72, 720, 616, 52, 24), a(shortStory, 72, 780, 616, 140, 3),
    ]),
    page("07 फीचर और जीवनशैली", "फीचर  |  शिक्षा  |  मनोरंजन  |  स्वास्थ्य", 7, "#6b4b70", [
      h("आज की खास फीचर स्टोरी", 24, 153, 712, 72, 34),
      photo("फीचर स्टोरी की बड़ी तस्वीर", 24, 238, 420, 245), a(story, 465, 238, 271, 245, 2),
      line(500), h("शिक्षा और करियर", 24, 520, 220, 48, 22), a(shortStory, 24, 578, 220, 330, 2),
      h("मनोरंजन और संस्कृति", 265, 520, 220, 48, 22), a(shortStory, 265, 578, 220, 330, 2),
      h("जीवनशैली", 505, 520, 231, 48, 22), a(shortStory, 505, 578, 231, 330, 2),
    ]),
    page("08 विज्ञापन और क्लासीफाइड", "विज्ञापन  |  नौकरी  |  प्रॉपर्टी  |  सेवाएँ", 8, "#555555", [
      h("विज्ञापन और क्लासीफाइड", 24, 153, 712, 30, 64),
      ad("नौकरी के विज्ञापन\nअपना विज्ञापन यहाँ लिखें", 24, 235, 345, 170),
      ad("प्रॉपर्टी विज्ञापन\nअपना विज्ञापन यहाँ लिखें", 391, 235, 345, 170),
      ad("व्यापार और सेवाएँ", 24, 425, 345, 170),
      ad("विवाह / अन्य सूचना", 391, 425, 345, 170),
      ad("आपका बड़ा रंगीन विज्ञापन", 24, 615, 712, 280),
    ]),
  ];
  const makeRegional = () => [
    page("01 मुखपृष्ठ", "क्षेत्रीय समाचार  |  मुख्य पृष्ठ", 1, "#8a3428", [
      h("आपके शहर की सबसे बड़ी खबर", 24, 153, 712, 88, 36), photo("मुख्य स्थानीय तस्वीर", 24, 252, 350, 240), a(story, 390, 252, 346, 240, 2),
      h("जिले की दूसरी बड़ी खबर", 24, 515, 345, 52, 22), a(shortStory, 24, 575, 345, 330, 2),
      h("प्रदेश की खास खबर", 390, 515, 346, 52, 22), a(shortStory, 390, 575, 346, 330, 2),
    ]),
    page("02 शहर समाचार", "नगर  |  वार्ड  |  नागरिक मुद्दे", 2, "#8a3428", [
      h("शहर की समस्याएँ और समाधान", 24, 153, 712, 70, 32), photo("स्थानीय घटना की तस्वीर", 24, 235, 330, 200), a(story, 370, 235, 366, 200, 2),
      h("नगरपालिका", 24, 465, 220, 48, 22), a(shortStory, 24, 520, 220, 400, 2),
      h("पुलिस और प्रशासन", 265, 465, 220, 48, 22), a(shortStory, 265, 520, 220, 400, 2),
      h("आसपास", 505, 465, 231, 48, 22), a(shortStory, 505, 520, 231, 400, 2),
    ]),
    page("03 जिला और प्रदेश", "जिला  |  तहसील  |  प्रदेश", 3, "#315c49", [
      h("जिले की प्रमुख खबरें", 24, 153, 712, 66, 30), a(story, 24, 235, 345, 640, 2), a(story, 390, 235, 346, 640, 2),
      photo("जिला संवाददाता की तस्वीर", 390, 700, 346, 170),
    ]),
    page("04 देश-दुनिया", "राष्ट्रीय  |  अंतरराष्ट्रीय", 4, "#344b60", [
      h("देश-दुनिया की मुख्य खबर", 24, 153, 712, 75, 34), photo("राष्ट्रीय समाचार की तस्वीर", 24, 240, 330, 195), a(story, 370, 240, 366, 195, 2),
      h("राष्ट्रीय खबरें", 24, 465, 345, 50, 22), a(shortStory, 24, 525, 345, 390, 2),
      h("दुनिया से", 390, 465, 346, 50, 22), a(shortStory, 390, 525, 346, 390, 2),
    ]),
    page("05 खेल और शिक्षा", "खेल  |  शिक्षा  |  युवा", 5, "#a32e2e", [
      h("खेल और शिक्षा की बड़ी खबरें", 24, 153, 712, 70, 32), photo("खेल / शिक्षा की तस्वीर", 24, 235, 330, 200), a(story, 370, 235, 366, 200, 2),
      h("परीक्षा और परिणाम", 24, 465, 345, 50, 22), a(shortStory, 24, 525, 345, 390, 2),
      h("खेल समाचार", 390, 465, 346, 50, 22), a(shortStory, 390, 525, 346, 390, 2),
    ]),
    page("06 विज्ञापन", "विज्ञापन  |  नौकरी  |  सेवाएँ", 6, "#555555", [
      h("स्थानीय विज्ञापन", 24, 153, 712, 30, 64),
      ad("नौकरी / भर्ती", 24, 235, 345, 180), ad("प्रॉपर्टी / किराया", 391, 235, 345, 180),
      ad("व्यापार / दुकान", 24, 435, 345, 180), ad("विवाह / अन्य सूचना", 391, 435, 345, 180),
      ad("मुख्य विज्ञापन", 24, 635, 712, 250),
    ]),
  ];
  const makeCity = () => [
    page("01 मुखपृष्ठ", "मुंबई  |  सिटी फ्रंट पेज", 1, "#b52c32", [
      h("मुंबई की आज की सबसे बड़ी खबर", 24, 153, 712, 90, 38), photo("मुंबई शहर की मुख्य तस्वीर", 24, 255, 712, 280),
      h("शहर की खबरें", 24, 555, 345, 50, 23), a(story, 24, 615, 345, 300, 2),
      h("लोग और घटनाएँ", 390, 555, 346, 50, 23), a(shortStory, 390, 615, 346, 300, 2),
    ]),
    page("02 लोकल रिपोर्ट", "मुंबई  |  उपनगर  |  वार्ड", 2, "#b52c32", [
      h("आपके इलाके की खबर", 24, 153, 712, 70, 32), photo("स्थानीय रिपोर्ट की फोटो", 24, 235, 330, 210), a(story, 370, 235, 366, 210, 2),
      h("नगर निगम और नागरिक मुद्दे", 24, 470, 345, 50, 22), a(shortStory, 24, 530, 345, 385, 2),
      h("पुलिस, अदालत और प्रशासन", 390, 470, 346, 50, 22), a(shortStory, 390, 530, 346, 385, 2),
    ]),
    page("03 ट्रैफिक और यात्रा", "ट्रैफिक  |  रेल  |  यात्रा", 3, "#244764", [
      h("शहर की आवाजाही और यात्रा अपडेट", 24, 153, 712, 70, 31), photo("शहर / परिवहन की तस्वीर", 24, 235, 330, 205), a(story, 370, 235, 366, 205, 2),
      h("लोकल ट्रेन और बस", 24, 470, 345, 50, 22), a(shortStory, 24, 530, 345, 385, 2),
      h("सड़क और ट्रैफिक", 390, 470, 346, 50, 22), a(shortStory, 390, 530, 346, 385, 2),
    ]),
    page("04 बिज़नेस और रोजगार", "मुंबई कारोबार  |  नौकरी  |  बाजार", 4, "#31506e", [
      h("कारोबार और रोजगार की बड़ी खबर", 24, 153, 712, 70, 31), a(story, 24, 235, 345, 420, 2), a(story, 390, 235, 346, 420, 2),
      ad("व्यापार विज्ञापन", 24, 690, 712, 200),
    ]),
    page("05 खेल और मनोरंजन", "खेल  |  सिनेमा  |  कार्यक्रम", 5, "#6b3b68", [
      h("मैदान और मनोरंजन की खबरें", 24, 153, 712, 70, 31), photo("मैच / कार्यक्रम की तस्वीर", 24, 235, 330, 205), a(story, 370, 235, 366, 205, 2),
      h("खेल समाचार", 24, 470, 345, 50, 22), a(shortStory, 24, 530, 345, 385, 2),
      h("सिनेमा और कार्यक्रम", 390, 470, 346, 50, 22), a(shortStory, 390, 530, 346, 385, 2),
    ]),
    page("06 क्लासीफाइड", "विज्ञापन  |  नौकरी  |  प्रॉपर्टी", 6, "#555555", [
      h("विज्ञापन और क्लासीफाइड", 24, 153, 712, 30, 64),
      ad("नौकरी", 24, 235, 220, 160), ad("घर / प्रॉपर्टी", 265, 235, 220, 160), ad("व्यापार", 505, 235, 231, 160),
      ad("सेवाएँ", 24, 415, 345, 180), ad("अन्य सूचना", 390, 415, 346, 180),
      ad("बड़ा विज्ञापन", 24, 615, 712, 280),
    ]),
  ];
  const makeEnglish = () => [
    page("01 Front Page", "NATIONAL  |  FRONT PAGE", 1, "#183a2e", [
      h("Write the lead headline of today's edition", 24, 153, 712, 92, 36), photo("Add the lead news photograph", 24, 258, 420, 250),
      h("Lead story summary", 465, 258, 271, 52, 22), a("Write the full lead story here with facts and quotes.", 465, 320, 271, 188, 2),
      h("More top stories", 24, 530, 712, 50, 24), a("Write another report here.", 24, 590, 220, 315, 2),
      a("Write a second report here.", 265, 590, 220, 315, 2), a("Write a third report here.", 505, 590, 231, 315, 2),
    ]),
    page("02 World", "WORLD  |  NATIONAL", 2, "#344b60", [
      h("National and international news", 24, 153, 712, 70, 32), photo("Add a world news photograph", 24, 235, 330, 195), a("Write the main report here.", 370, 235, 366, 195, 2),
      h("National updates", 24, 455, 220, 50, 22), a("Write national updates here.", 24, 515, 220, 400, 2),
      h("World briefing", 265, 455, 220, 50, 22), a("Write global news here.", 265, 515, 220, 400, 2),
      h("Analysis", 505, 455, 231, 50, 22), a("Write analysis here.", 505, 515, 231, 400, 2),
    ]),
    page("03 City", "CITY  |  LOCAL REPORTS", 3, "#8a3428", [
      h("The biggest story from your city", 24, 153, 712, 70, 32), photo("Add a city photograph", 24, 235, 330, 195), a("Write the local report here.", 370, 235, 366, 195, 2),
      h("Civic affairs", 24, 455, 345, 50, 22), a("Write civic updates here.", 24, 515, 345, 400, 2),
      h("People and neighbourhoods", 390, 455, 346, 50, 22), a("Write neighbourhood reports here.", 390, 515, 346, 400, 2),
    ]),
    page("04 Business", "BUSINESS  |  MARKETS", 4, "#244764", [
      h("Business and economy lead story", 24, 153, 712, 70, 32), a("Write the business report here.", 24, 235, 345, 420, 2), a("Write market coverage here.", 390, 235, 346, 420, 2),
      ad("Business advertisement", 24, 690, 712, 200),
    ]),
    page("05 Sport", "SPORTS  |  RESULTS", 5, "#a32e2e", [
      h("The big sporting headline", 24, 153, 712, 70, 32), photo("Add a match photograph", 24, 235, 420, 255), a("Write the match report here.", 465, 235, 271, 255, 2),
      h("Match reports", 24, 520, 345, 50, 22), a("Write sports updates here.", 24, 580, 345, 335, 2),
      h("Scores and fixtures", 390, 520, 346, 50, 22), a("Add results and fixtures here.", 390, 580, 346, 335, 2),
    ]),
    page("06 Opinion", "EDITORIAL  |  OPINION", 6, "#454545", [
      h("Today's editorial", 72, 153, 616, 70, 32), a("Write the editorial here.", 72, 235, 300, 520, 2), a("Write a guest column here.", 390, 235, 298, 520, 2),
      h("Letters to the editor", 72, 790, 616, 48, 22), a("Add readers' letters here.", 72, 845, 616, 100, 3),
    ]),
    page("07 Culture", "CULTURE  |  EDUCATION  |  LIFESTYLE", 7, "#6b4b70", [
      h("Culture and lifestyle feature", 24, 153, 712, 70, 32), photo("Add a feature photograph", 24, 235, 420, 245), a("Write your feature story here.", 465, 235, 271, 245, 2),
      h("Education", 24, 510, 220, 48, 22), a("Education news here.", 24, 565, 220, 350, 2),
      h("Entertainment", 265, 510, 220, 48, 22), a("Entertainment news here.", 265, 565, 220, 350, 2),
      h("Lifestyle", 505, 510, 231, 48, 22), a("Lifestyle news here.", 505, 565, 231, 350, 2),
    ]),
    page("08 Classifieds", "CLASSIFIEDS  |  ADVERTISEMENTS", 8, "#555555", [
      h("Classifieds and advertisements", 24, 153, 712, 30, 64),
      ad("Jobs and recruitment", 24, 235, 345, 170), ad("Property", 390, 235, 346, 170),
      ad("Business services", 24, 425, 345, 170), ad("Public notices", 390, 425, 346, 170),
      ad("Display advertisement", 24, 615, 712, 280),
    ]),
  ];

  if (template === "edition-hindi-national") return makeNational();
  if (template === "edition-hindi-regional") return makeRegional();
  if (template === "edition-english") return makeEnglish();
  if (template === "edition-mumbai-city") return makeCity();
  if (template === "edition-sunday") return [
    page("01 Sunday Cover", "रविवार विशेष  |  COVER STORY", 1, "#805c36", [h("इस रविवार की बड़ी कवर स्टोरी", 24, 153, 712, 82, 36), photo("कवर स्टोरी की बड़ी तस्वीर", 24, 250, 712, 320), a(story, 24, 590, 712, 330, 3)]),
    page("02 समाज और जीवन", "समाज  |  लोग  |  जीवनशैली", 2, "#805c36", [h("समाज और जीवन की खास कहानी", 24, 153, 712, 70, 32), photo("फीचर तस्वीर", 24, 235, 330, 220), a(story, 370, 235, 366, 220, 2), h("लोगों की प्रेरक कहानियाँ", 24, 485, 345, 50, 22), a(shortStory, 24, 545, 345, 370, 2), h("जीवनशैली", 390, 485, 346, 50, 22), a(shortStory, 390, 545, 346, 370, 2)]),
    page("03 यात्रा", "यात्रा  |  पर्यटन  |  प्रकृति", 3, "#477363", [h("नई जगहें और यात्रा अनुभव", 24, 153, 712, 70, 32), photo("यात्रा की तस्वीर", 24, 235, 420, 260), a(story, 465, 235, 271, 260, 2), a(shortStory, 24, 520, 712, 380, 4)]),
    page("04 खान-पान", "खाना  |  रेसिपी  |  स्वास्थ्य", 4, "#9a5d36", [h("खान-पान और रसोई की खास बातें", 24, 153, 712, 70, 32), photo("भोजन की तस्वीर", 24, 235, 330, 215), a(story, 370, 235, 366, 215, 2), h("रेसिपी और सुझाव", 24, 480, 345, 50, 22), a(shortStory, 24, 540, 345, 370, 2), h("स्वस्थ जीवन", 390, 480, 346, 50, 22), a(shortStory, 390, 540, 346, 370, 2)]),
    page("05 मनोरंजन", "मनोरंजन  |  सिनेमा  |  संस्कृति", 5, "#6b3b68", [h("मनोरंजन जगत की बड़ी खबर", 24, 153, 712, 70, 32), photo("मनोरंजन की तस्वीर", 24, 235, 420, 245), a(story, 465, 235, 271, 245, 2), a(shortStory, 24, 510, 712, 390, 4)]),
    page("06 शिक्षा और युवा", "शिक्षा  |  करियर  |  युवा", 6, "#315c8a", [h("युवाओं के लिए खास पेज", 24, 153, 712, 70, 32), h("शिक्षा और परीक्षा", 24, 235, 345, 50, 22), a(story, 24, 295, 345, 550, 2), h("करियर और रोजगार", 390, 235, 346, 50, 22), a(shortStory, 390, 295, 346, 550, 2)]),
    page("07 कला और विचार", "कला  |  किताबें  |  विचार", 7, "#454545", [h("कला, साहित्य और विचार", 24, 153, 712, 70, 32), a(story, 24, 235, 345, 620, 2), a(story, 390, 235, 346, 620, 2)]),
    page("08 विज्ञापन", "विज्ञापन  |  सप्लीमेंट", 8, "#555555", [h("रविवार विशेष विज्ञापन", 24, 153, 712, 30, 64), ad("बड़ा विज्ञापन", 24, 235, 712, 250), ad("स्थानीय विज्ञापन", 24, 505, 345, 180), ad("सेवा / सूचना", 390, 505, 346, 180), ad("अंतिम विज्ञापन", 24, 705, 712, 190)]),
  ];
  return null;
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
  const [ocrBusy, setOcrBusy] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState<Array<{ id: string; title: string; category: string; size: string; design: string }>>([]);
  const [templateTitle, setTemplateTitle] = useState("");
  const [templateCategory, setTemplateCategory] = useState("हिंदी अखबार");
  const [storyTitle, setStoryTitle] = useState("");
  const [storyText, setStoryText] = useState("");
  const [storySection, setStorySection] = useState("मुख्य समाचार");
  const [storyByline, setStoryByline] = useState("");
  const [storyDate, setStoryDate] = useState(() => new Date().toLocaleDateString("hi-IN"));
  const [storyStyle, setStoryStyle] = useState("classic");
  const [columns, setColumns] = useState(3);
  const [template, setTemplate] = useState("classic");
  const [colorMode, setColorMode] = useState<"color" | "mono">("color");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const userChangedDesign = useRef(false);
  const [importedFile, setImportedFile] = useState<File | null>(file || null);
  const [cropRequest, setCropRequest] = useState<{ src: string; fileName: string; targetId: string | null } | null>(null);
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
        if (snap.exists() && live && !userChangedDesign.current) {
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
    let live = true;
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!user) {
        if (live) { setIsAdmin(false); setSavedTemplates([]); }
        return;
      }
      try {
        const token = await user.getIdTokenResult();
        const admin = token.claims.admin === true;
        if (!live) return;
        setIsAdmin(admin);
        const source = collection(firestoreDb, "newspaperTemplates");
        const snapshot = await getDocs(admin ? source : query(source, where("published", "==", true)));
        if (!live) return;
        setSavedTemplates(snapshot.docs.map((entry) => {
          const data = entry.data();
          return { id: entry.id, title: String(data.title || "बिना नाम का टेम्पलेट"), category: String(data.category || "अन्य"), size: String(data.size || "Broadsheet"), design: String(data.design || "") };
        }));
      } catch {
        if (live) setStatus("टेम्पलेट लाइब्रेरी लोड नहीं हो पाई। Firebase rules और Admin claim जाँचें।");
      }
    });
    return () => { live = false; unsubscribe(); };
  }, [userId]);


  useEffect(() => {
    const sourceFile = importedFile;
    if (!sourceFile) return;
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    async function importPdf() {
      setBusy(true);
      setStatus("PDF जाँची जा रही है और पेज पढ़े जा रहे हैं...");
      try {
        const bytes = new Uint8Array(await sourceFile.arrayBuffer());
        const signature = new TextDecoder().decode(bytes.subarray(0, 5));
        if (signature !== "%PDF-") throw new Error("चुनी गई फ़ाइल असली PDF नहीं लगती। कृपया .pdf फ़ाइल चुनें।");
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
        loadingTask = pdfjs.getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false });
        const pdf = await loadingTask.promise;
        if (pdf.numPages > 30) throw new Error("इस समय एक बार में अधिकतम 30 पेज वाली PDF आयात करें। बड़ी PDF को 30-30 पेज के हिस्सों में बाँटें।");
        const imported: DesignPage[] = [];
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
          if (cancelled) break;
          setStatus("PDF पेज " + pageNo + " / " + pdf.numPages + " पढ़ा जा रहा है...");
          const pdfPage = await pdf.getPage(pageNo);
          const baseViewport = pdfPage.getViewport({ scale: 1 });
          const renderScale = Math.min(1.35, 1800 / Math.max(baseViewport.width, baseViewport.height));
          const viewport = pdfPage.getViewport({ scale: renderScale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.ceil(viewport.width));
          canvas.height = Math.max(1, Math.ceil(viewport.height));
          const context = canvas.getContext("2d");
          if (!context) throw new Error("मोबाइल में PDF पेज बनाने के लिए पर्याप्त मेमोरी नहीं मिली।");
          await pdfPage.render({ canvasContext: context, viewport }).promise;

          // Keep a compressed visual reference while extracting native PDF text.
          const textContent = await pdfPage.getTextContent();
          const scaleX = PAGE_WIDTH / Math.max(1, viewport.width);
          const scaleY = height / Math.max(1, viewport.height);
          const editableText: DesignItem[] = [];
          for (const raw of textContent.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }>) {
            const value = (raw.str || "").replace(/\s+/g, " ").trim();
            if (!value || !raw.transform || raw.transform.length < 6) continue;
            const baseline = viewport.convertToViewportPoint(raw.transform[4], raw.transform[5]);
            const fontHeight = Math.max(7, Math.min(72,
              Math.hypot(raw.transform[2] || 0, raw.transform[3] || 0) * viewport.scale * scaleY
            ));
            const boxWidth = Math.max(18, Math.min(PAGE_WIDTH, (raw.width || fontHeight * value.length * 0.48) * viewport.scale * scaleX));
            const boxHeight = Math.max(fontHeight * 1.45, (raw.height || fontHeight) * viewport.scale * scaleY * 1.35);
            const x = Math.max(0, Math.min(PAGE_WIDTH - boxWidth, baseline[0] * scaleX));
            const y = Math.max(0, Math.min(height - boxHeight, (baseline[1] - fontHeight * 1.12) * scaleY));
            const kind: Kind = fontHeight >= 19 ? "headline" : "article";
            editableText.push(item(kind, value, x, y, boxWidth, boxHeight, {
              fontSize: fontHeight, columns: 1,
              fontFamily: fontHeight >= 19 ? "serif" : "sans",
              color: "#171717", background: "#ffffff", align: "left",
            }));
          }
          imported.push({ items: editableText, pdfBackground: canvas.toDataURL("image/jpeg", 0.72) });
          canvas.width = 1;
          canvas.height = 1;
          pdfPage.cleanup();
        }
        if (!cancelled && imported.length) {
          imported.forEach((pg, index) => { pg.label = "PDF पेज " + (index + 1); });
          const editableCount = imported.reduce((total, pg) => total + pg.items.length, 0);
          setPages(imported); setPageIndex(0); setSelectedId(null);
          setStatus(imported.length + " PDF पेज आयात हुए; " + editableCount + " टेक्स्ट बॉक्स संपादन योग्य बने। फोटो/ग्राफिक्स बैकग्राउंड में रहेंगे।");
        }
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : String(error);
          const lower = message.toLowerCase();
          setStatus(lower.includes("password") || lower.includes("encrypted")
            ? "यह PDF पासवर्ड से सुरक्षित है। पहले पासवर्ड हटाकर PDF दोबारा चुनें।"
            : lower.includes("worker") ? "PDF रीडर शुरू नहीं हुआ। पेज रीफ्रेश करके दोबारा कोशिश करें।"
            : "PDF आयात नहीं हुई: " + message);
        }
      } finally {
        if (loadingTask) { try { await loadingTask.destroy(); } catch { /* ignore cleanup errors */ } }
        if (!cancelled) setBusy(false);
      }
    }
    void importPdf();
    return () => { cancelled = true; };
  }, [importedFile]);

  async function importReferenceImage(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus("कृपया JPG, PNG या WebP अखबार पेज की फोटो चुनें।");
      return;
    }
    setBusy(true);
    setStatus("रेफरेंस पेज तैयार हो रहा है...");
    try {
      const background = await compressImage(file);
      const blankPage: DesignPage = {
        label: "रेफरेंस से टेम्पलेट",
        pdfBackground: background,
        items: [],
      };
      setPages([blankPage]);
      setPageIndex(0);
      setSelectedId(null);
      setTemplate("reference-import");
      userChangedDesign.current = true;
      setStatus("रेफरेंस पेज जुड़ गया। अब इसके ऊपर टेक्स्ट, कॉलम, फोटो और विज्ञापन के editable बॉक्स रखें।");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "रेफरेंस फोटो आयात नहीं हो पाई।");
    } finally {
      setBusy(false);
    }
  }

  async function runReferenceOcr() {
    const reference = pages[pageIndex]?.pdfBackground;
    if (!reference) return;
    setOcrBusy(true);
    setStatus("OCR चल रहा है: हिंदी और अंग्रेज़ी टेक्स्ट पहचाना जा रहा है...");
    let terminateWorker: (() => Promise<unknown>) | null = null;
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng+hin");
      terminateWorker = () => worker.terminate();
      const result = await worker.recognize(reference);
      const image = await imageFromSource(reference);
      const scale = Math.min(PAGE_WIDTH / image.width, height / image.height);
      const offsetX = (PAGE_WIDTH - image.width * scale) / 2;
      const offsetY = (height - image.height * scale) / 2;
      const ocrData = result.data as unknown as {
        blocks?: Array<{ paragraphs?: Array<{ lines?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number } }> }> }>;
      };
      const ocrLines = (ocrData.blocks || []).flatMap((block) =>
        (block.paragraphs || []).flatMap((paragraph) => paragraph.lines || [])
      );
      const lines = ocrLines
        .filter((line) => (line.text || "").trim() && line.bbox)
        .map((line) => ({ text: (line.text || "").trim(), x: line.bbox!.x0 * scale + offsetX, y: line.bbox!.y0 * scale + offsetY, right: line.bbox!.x1 * scale + offsetX, bottom: line.bbox!.y1 * scale + offsetY }))
        .sort((a, b) => a.y - b.y || a.x - b.x);
      const blocks: Array<{ lines: typeof lines; x: number; y: number; right: number; bottom: number }> = [];
      for (const line of lines) {
        const lineHeight = Math.max(8, line.bottom - line.y);
        const candidate = blocks.find((block) => {
          const verticalGap = line.y - block.bottom;
          const overlap = Math.max(0, Math.min(block.right, line.right) - Math.max(block.x, line.x));
          const narrowWidth = Math.max(1, Math.min(block.right - block.x, line.right - line.x));
          return verticalGap >= -lineHeight * 0.5 && verticalGap <= lineHeight * 1.8 && (overlap / narrowWidth > 0.18 || Math.abs(block.x - line.x) < 28);
        });
        if (candidate) {
          candidate.lines.push(line);
          candidate.x = Math.min(candidate.x, line.x); candidate.y = Math.min(candidate.y, line.y);
          candidate.right = Math.max(candidate.right, line.right); candidate.bottom = Math.max(candidate.bottom, line.bottom);
        } else blocks.push({ lines: [line], x: line.x, y: line.y, right: line.right, bottom: line.bottom });
      }
      const detected: DesignItem[] = blocks.map((block) => {
        const text = block.lines.sort((a, b) => a.y - b.y).map((line) => line.text).join("\n");
        const w = Math.max(55, Math.min(PAGE_WIDTH - 8, block.right - block.x));
        const h = Math.max(24, block.bottom - block.y + 8);
        const headline = h / Math.max(1, block.lines.length) >= 18 || (block.lines.length <= 2 && w >= 260);
        return item(headline ? "headline" : "article", text, Math.max(0, Math.min(PAGE_WIDTH - w, block.x)), Math.max(0, Math.min(height - Math.min(height, h), block.y)), w, Math.min(height, h + (headline ? 10 : 18)), {
          fontSize: Math.max(8, Math.min(34, Math.round(h / Math.max(1, block.lines.length) * 0.82))),
          columns: 1,
          fontFamily: headline ? "serif" : "sans",
          background: "transparent",
        });
      });
      if (!detected.length) throw new Error("इस पेज पर पढ़ने योग्य टेक्स्ट नहीं मिला। साफ और सीधी फोटो अपलोड करें।");
      setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, ...detected] } : pg));
      setStatus(detected.length + " editable टेक्स्ट बॉक्स पहचाने गए। OCR में गलतियाँ हो सकती हैं—हर बॉक्स जाँचकर सुधारें।");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "OCR पूरा नहीं हो पाया।");
    } finally {
      if (terminateWorker) await terminateWorker().catch(() => undefined);
      setOcrBusy(false);
    }
  }

  function createStoryPage() {
    if (!storyTitle.trim() || !storyText.trim()) {
      setStatus("पहले खबर की हेडलाइन और पूरी खबर लिखें।");
      return;
    }
    const styles: Record<string, { bar: string; ink: string; paper: string; serif: boolean }> = {
      classic: { bar: "#1c604c", ink: "#151515", paper: "#ffffff", serif: true },
      school: { bar: "#245b91", ink: "#14243a", paper: "#ffffff", serif: false },
      community: { bar: "#8d2b22", ink: "#291b19", paper: "#fffdf9", serif: true },
      company: { bar: "#263d59", ink: "#172638", paper: "#ffffff", serif: false },
      vintage: { bar: "#765331", ink: "#3c2c1e", paper: "#f5efdf", serif: true },
      celebration: { bar: "#a52b36", ink: "#3c1720", paper: "#fffaf5", serif: true },
      kids: { bar: "#d66a19", ink: "#3a2a1d", paper: "#fffdf5", serif: false },
    };
    const style = styles[storyStyle] || styles.classic;
    const page: DesignPage = {
      label: `${storySection} — ${pages.length + 1}`,
      items: [
        item("masthead", name, 24, 12, 712, 68, { fontSize: 44, color: style.ink, background: "transparent", align: "center", fontFamily: style.serif ? "serif" : "sans" }),
        item("rule", "", 24, 88, 712, 3, { background: style.bar }),
        item("section", `${storySection}  |  ${storyDate}`, 24, 101, 712, 30, { fontSize: 15, background: style.bar }),
        item("headline", storyTitle.trim(), 24, 146, 712, 108, { fontSize: 36, color: style.ink, fontFamily: style.serif ? "serif" : "sans" }),
        item("article", storyByline.trim() ? `रिपोर्ट: ${storyByline.trim()}` : "विशेष संवाददाता", 24, 260, 712, 24, { fontSize: 11, color: "#666666", background: "transparent", columns: 1 }),
        item("image", "मुख्य खबर की फोटो यहाँ जोड़ें", 24, 294, 712, 220, { background: style.paper }),
        item("article", storyText.trim(), 24, 530, 712, Math.max(300, height - 550), { fontSize: 14, columns: 3, color: style.ink, background: "transparent", fontFamily: style.serif ? "serif" : "sans" }),
      ],
    };
    setPages((old) => [...old, page]);
    setPageIndex(pages.length);
    setSelectedId(null);
    setStoryTitle("");
    setStoryText("");
    setStatus("आपकी दी हुई खबर से नया संपादन योग्य अखबार पेज बन गया। फोटो और लेआउट अब बदल सकते हैं।");
  }

  async function saveTemplateToLibrary() {
    if (!isAdmin) { setStatus("टेम्पलेट प्रकाशित करने के लिए Admin अनुमति जरूरी है।"); return; }
    const title = templateTitle.trim();
    if (!title) { setStatus("पहले टेम्पलेट का नाम लिखें।"); return; }
    setBusy(true);
    try {
      const design = JSON.stringify({ version: 1, name, size, colorMode, pages });
      if (new TextEncoder().encode(design).length > 850000) throw new Error("टेम्पलेट बहुत बड़ा है। फोटो का आकार कम करें या कुछ फोटो हटाएँ।");
      const created = await addDoc(collection(firestoreDb, "newspaperTemplates"), {
        title, category: templateCategory, size, design, published: true,
        createdBy: userId, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      setSavedTemplates((old) => [...old, { id: created.id, title, category: templateCategory, size, design }]);
      setTemplateTitle("");
      setStatus("टेम्पलेट लाइब्रेरी में प्रकाशित हो गया।");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "टेम्पलेट प्रकाशित नहीं हो पाया। Firebase में Admin custom claim और नियम जाँचें।");
    } finally { setBusy(false); }
  }

  function openLibraryTemplate(entry: { title: string; design: string }) {
    try {
      const saved = JSON.parse(entry.design) as { name?: string; size?: string; colorMode?: "color" | "mono"; pages?: DesignPage[] };
      if (!saved.pages?.length) throw new Error("इस टेम्पलेट में पेज नहीं हैं।");
      userChangedDesign.current = true;
      setPages(saved.pages); setPageIndex(0); setSelectedId(null);
      if (saved.size && SIZE_MM[saved.size]) setSize(saved.size);
      setColorMode(saved.colorMode || "color");
      setTemplate("library");
      setStatus("लाइब्रेरी का टेम्पलेट खुल गया। अब इसे अपने अखबार के लिए संपादित करें।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "टेम्पलेट नहीं खुला।"); }
  }

  function removeReferenceBackground() {
    setPages((old) => old.map((pg, index) => index === pageIndex
      ? { ...pg, pdfBackground: undefined, label: pg.label || "नया टेम्पलेट" }
      : pg));
    setStatus("रेफरेंस बैकग्राउंड हट गया। ऊपर बनाए गए editable बॉक्स बने रहेंगे।");
  }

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
      rule: ["", 24, 390, 712, 2],
    };
    const [text, x, y, w, h] = defaults[kind];
    const created = item(kind, text, x, Math.min(y, height - 70), w, Math.min(h, height - 20), { columns: kind === "article" ? columns : undefined });
    setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, created] } : pg));
    setSelectedId(created.id);
  }
  function applyTemplate(value: string) {
    userChangedDesign.current = true;
    setTemplate(value);
    const editionPages = makeFullEdition(value, name);
    if (editionPages) {
      setPages(editionPages);
      setPageIndex(0);
      setSelectedId(null);
      setStatus(editionPages.length + " पेज का पूरा अखबार टेम्पलेट खुल गया। सभी पेज नीचे दिख रहे हैं।");
      return;
    }
    // A single-page template is a fresh page design, not a replacement for
    // just the currently selected page in a previously loaded multi-page edition.
    // Reset to exactly one page so old edition pages cannot silently remain.
    setPages([makeTemplate(value, name)]);
    setPageIndex(0);
    setSelectedId(null);
    setStatus("नया " + (value === "blank" ? "खाली" : "अखबार") + " पेज डिजाइन खुल गया।");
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
  function addPhoto(photo?: File) {
    if (!photo) return;
    const src = URL.createObjectURL(photo);
    setCropRequest({ src, fileName: photo.name, targetId: null });
  }
  function replaceSelectedPhoto(photo?: File) {
    if (!photo || !selected || selected.kind !== "image") return;
    const src = URL.createObjectURL(photo);
    setCropRequest({ src, fileName: photo.name, targetId: selected.id });
  }
  function applyCroppedPhoto(dataUrl: string) {
    if (!cropRequest) return;
    const request = cropRequest;
    if (request.targetId) {
      setPages((old) => old.map((pg) => ({ ...pg, items: pg.items.map((entry) => entry.id === request.targetId ? { ...entry, image: dataUrl, text: request.fileName } : entry) })));
      setSelectedId(request.targetId);
      setStatus("कटी हुई फोटो बदल दी गई।");
    } else {
      const created = item("image", request.fileName, 24, 250, 330, 210, { image: dataUrl });
      setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, created] } : pg));
      setSelectedId(created.id);
      setStatus("फोटो काटकर अखबार में जोड़ दी गई।");
    }
    URL.revokeObjectURL(request.src);
    setCropRequest(null);
  }
  function cancelPhotoCrop() {
    if (cropRequest) URL.revokeObjectURL(cropRequest.src);
    setCropRequest(null);
  }
  function updateName(value: string) {
    setName(value);
    setPages((old) => old.map((pg) => ({ ...pg, items: pg.items.map((entry) => entry.kind === "masthead" && entry.y < 110 ? { ...entry, text: value } : entry) })));
  }
  function changePageSize(value: string) {
    if (value === size || !SIZE_MM[value]) return;
    const oldHeight = pageHeight(size);
    const nextHeight = pageHeight(value);
    const ratio = nextHeight / oldHeight;
    setPages((old) => old.map((pg) => ({
      ...pg,
      items: pg.items.map((entry) => ({
        ...entry,
        y: Math.round(entry.y * ratio),
        h: Math.max(2, Math.round(entry.h * ratio)),
      })),
    })));
    setSize(value);
    setSelectedId(null);
    setStatus("पेज आकार बदला गया और सभी पेजों का लेआउट नए आकार के अनुसार समायोजित किया गया।");
  }

  function newPage() {
    const pageTemplate = template.startsWith("edition-") ? { items: [], label: "नया पेज " + (pages.length + 1) } : makeTemplate(template, name);
    setPages((old) => [...old, pageTemplate]);
    setPageIndex(pages.length); setSelectedId(null);
  }
  function duplicatePage() {
    const clone = JSON.parse(JSON.stringify(current)) as DesignPage;
    clone.items = clone.items.map((entry) => ({ ...entry, id: makeId() }));
    clone.label = (clone.label || "पेज " + (pageIndex + 1)) + " — कॉपी";
    setPages((old) => [...old.slice(0, pageIndex + 1), clone, ...old.slice(pageIndex + 1)]);
    setPageIndex(pageIndex + 1); setSelectedId(null);
  }
  function deletePage() {
    if (pages.length <= 1) { setPages([{ items: [] }]); setSelectedId(null); return; }
    setPages((old) => old.filter((_, index) => index !== pageIndex));
    setPageIndex(Math.max(0, pageIndex - 1)); setSelectedId(null);
  }

  // अतिरिक्त पेज-ऑब्जेक्ट टूल: कॉपी, लेयर क्रम और संरेखण।
  function duplicateSelected() {
    if (!selected) return;
    const clone = { ...selected, id: makeId(), x: Math.min(PAGE_WIDTH - selected.w, selected.x + 18), y: Math.min(height - selected.h, selected.y + 18) };
    setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, clone] } : pg));
    setSelectedId(clone.id);
    setStatus("चुना हुआ बॉक्स कॉपी हो गया।");
  }
  function moveLayer(direction: "front" | "back" | "forward" | "backward") {
    if (!selected) return;
    setPages((old) => old.map((pg, index) => {
      if (index !== pageIndex) return pg;
      const items = [...pg.items];
      const at = items.findIndex((entry) => entry.id === selected.id);
      if (at < 0) return pg;
      const [entry] = items.splice(at, 1);
      const target = direction === "front" ? items.length : direction === "back" ? 0 : direction === "forward" ? Math.min(items.length, at + 1) : Math.max(0, at - 1);
      items.splice(target, 0, entry);
      return { ...pg, items };
    }));
    setStatus("ऑब्जेक्ट की लेयर बदल दी गई।");
  }
  function alignSelected(where: "left" | "center" | "right") {
    if (!selected) return;
    const x = where === "left" ? 24 : where === "right" ? PAGE_WIDTH - selected.w - 24 : Math.round((PAGE_WIDTH - selected.w) / 2);
    updateItem(selected.id, { x: Math.max(0, x) });
  }
  async function saveDesign() {
    setBusy(true); setStatus("डिजाइन ऑनलाइन सेव हो रहा है...");
    try {
      const design = JSON.stringify({ version: 1, name, size, colorMode, template, pages });
      if (new TextEncoder().encode(design).length > 850000) throw new Error("डिजाइन और फोटो Firestore की मुफ्त सीमा से बड़े हैं। फोटो की संख्या/आकार कम करें और फिर सेव करें।");
      await setDoc(doc(firestoreDb, "users", userId, "projects", projectId, "designs", "current"), { design, updatedAt: serverTimestamp() });
      setStatus("डिजाइन Firestore में ऑनलाइन सेव हो गया।");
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
          if (entry.background && entry.background !== "transparent") {
            ctx.fillStyle = entry.background;
            ctx.fillRect(entry.x, entry.y, entry.w, entry.h);
          }
          const isHeadline = entry.kind === "headline" || entry.kind === "masthead";
          const family = entry.fontFamily === "serif" || isHeadline ? '"Noto Serif Devanagari", Georgia, serif' : '"Noto Sans Devanagari", Arial, sans-serif';
          const weight = isHeadline ? "bold " : "";
          ctx.fillStyle = entry.color; ctx.textBaseline = "top";
          const pad = entry.kind === "ad" || entry.kind === "section" ? 9 : 0;
          const maxWidth = entry.w - pad * 2;
          const colCount = entry.kind === "article" ? Math.max(1, entry.columns || 1) : 1;
          const colGap = 15;
          const colWidth = (maxWidth - colGap * (colCount - 1)) / colCount;
          let effectiveFontSize = Math.max(8, entry.fontSize);
          let lines: string[] = [];
          let lineHeight = effectiveFontSize * 1.3;
          const wrapAtSize = (fontSize: number) => {
            ctx.font = weight + fontSize + "px " + family;
            return wrapText(ctx, entry.text || "", colCount > 1 ? colWidth : maxWidth);
          };
          lines = wrapAtSize(effectiveFontSize);
          while (entry.kind === "article" && effectiveFontSize > 8 && Math.ceil(lines.length / colCount) > Math.floor(entry.h / (effectiveFontSize * 1.3))) {
            effectiveFontSize -= 1;
            lines = wrapAtSize(effectiveFontSize);
          }
          ctx.font = weight + effectiveFontSize + "px " + family;
          lineHeight = effectiveFontSize * 1.3;
          const linesPerColumn = colCount > 1 ? Math.max(1, Math.ceil(lines.length / colCount)) : lines.length;
          let lineIndex = 0;
          for (let col = 0; col < colCount && lineIndex < lines.length; col++) {
            const x = entry.x + pad + col * (colWidth + colGap);
            const maxLinesThisCol = Math.min(linesPerColumn, Math.max(1, Math.floor(entry.h / lineHeight)));
            for (let row = 0; row < maxLinesThisCol && lineIndex < lines.length; row++, lineIndex++) {
              const line = lines[lineIndex];
              let lineX = x;
              if (entry.align === "center") lineX = x + Math.max(0, (colWidth - ctx.measureText(line).width) / 2);
              if (entry.align === "right") lineX = x + Math.max(0, colWidth - ctx.measureText(line).width);
              ctx.fillText(line, lineX, entry.y + pad + row * lineHeight, colCount > 1 ? colWidth : undefined);
            }
            if (col < colCount - 1 && colCount > 1) {
              ctx.fillStyle = "#d5d9d6";
              ctx.fillRect(entry.x + pad + (col + 1) * colWidth + col * colGap + colGap / 2, entry.y + 2, 0.7, Math.max(8, entry.h - 4));
              ctx.fillStyle = entry.color;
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
      <div className="full-editor-actions"><button type="button" onClick={saveDesign} disabled={busy || !draftLoaded}>ऑनलाइन सेव करें</button><button type="button" className="primary" onClick={exportPdf} disabled={busy}>PDF डाउनलोड</button><PagedPrintPreview pages={pages} size={size} title={name} /><button type="button" onClick={onClose}>बंद करें</button></div>
    </div>
    <div className="design-settings">
      <label>अखबार का नाम<input value={name} onChange={(e) => updateName(e.target.value)} /></label>
      <label>पेज आकार<select value={size} onChange={(e) => changePageSize(e.target.value)}>{Object.keys(SIZE_MM).map((v) => <option key={v}>{v}</option>)}</select></label>
      <label>लेख के कॉलम<select value={columns} onChange={(e) => setColumns(Number(e.target.value))}>{[1,2,3,4,5,6].map((v) => <option key={v} value={v}>{v} कॉलम</option>)}</select></label>
      <label>तैयार अखबार टेम्पलेट<select value={template} onChange={(e) => applyTemplate(e.target.value)}>
        <option value="library">Admin लाइब्रेरी टेम्पलेट</option><optgroup label="आम अखबार"><option value="classic">क्लासिक अखबार</option><option value="modern">मॉडर्न अखबार</option><option value="compact">कॉम्पैक्ट अखबार</option><option value="breaking">ब्रेकिंग न्यूज़</option><option value="photo">फोटो मुख्य पेज</option><option value="blank">खाली पेज</option></optgroup>
        <optgroup label="समाचार श्रेणी"><option value="local">लोकल / शहर समाचार</option><option value="sports">खेल समाचार</option><option value="business">बिज़नेस / व्यापार</option><option value="education">शिक्षा / करियर</option><option value="entertainment">मनोरंजन</option><option value="editorial">संपादकीय / विचार</option><option value="sunday">रविवार विशेष</option><option value="classified">विज्ञापन / क्लासीफाइड</option></optgroup>
        <optgroup label="बड़े अखबारों जैसी शैली"><option value="hindi-national">हिंदी राष्ट्रीय दैनिक</option><option value="hindi-regional">हिंदी क्षेत्रीय संस्करण</option><option value="hindi-premium">हिंदी प्रीमियम दैनिक</option><option value="english-general">अंग्रेज़ी जनरल डेली</option><option value="english-serious">अंग्रेज़ी गंभीर दैनिक</option><option value="investigative">खोजी रिपोर्ट अखबार</option><option value="financial-daily">फाइनेंशियल डेली</option><option value="metro-tabloid">मुंबई सिटी टैब्लॉइड</option></optgroup>
        <optgroup label="भाषा आधारित"><option value="marathi">मराठी अखबार</option><option value="gujarati">ગુજરાતી અખબાર</option><option value="english">English Newspaper</option></optgroup>
        <optgroup label="पूरा अखबार — सभी पेज एक साथ"><option value="edition-hindi-national">पूरा हिंदी राष्ट्रीय दैनिक · 8 पेज</option><option value="edition-hindi-regional">पूरा हिंदी क्षेत्रीय अखबार · 6 पेज</option><option value="edition-english">पूरा अंग्रेज़ी दैनिक · 8 पेज</option><option value="edition-mumbai-city">पूरा मुंबई सिटी अखबार · 6 पेज</option><option value="edition-sunday">पूरा रविवार विशेष अंक · 8 पेज</option></optgroup>
      </select></label>
      <label>प्रिंट स्टाइल<select value={colorMode} onChange={(e) => setColorMode(e.target.value as "color" | "mono")}><option value="color">रंगीन अखबार</option><option value="mono">सादा / ब्लैक-एंड-व्हाइट</option></select></label>
      <label className="pdf-import-control">पुरानी PDF आयात करें<input type="file" accept=".pdf,application/pdf" onChange={(e) => { const picked = e.target.files?.[0]; e.currentTarget.value = ""; if (!picked) return; const isPdf = picked.type === "application/pdf" || picked.name.toLowerCase().endsWith(".pdf"); if (!isPdf) { setStatus("कृपया .pdf फ़ाइल ही चुनें।"); return; } if (picked.size > 30 * 1024 * 1024) { setStatus("PDF 30 MB से बड़ी है। मोबाइल पर आयात के लिए इसे छोटे हिस्सों में बाँटें।"); return; } if (picked.size < 8) { setStatus("यह PDF फ़ाइल खाली या अधूरी है।"); return; } setImportedFile(picked); }} /></label>
      <label className="pdf-import-control">अखबार पेज की फोटो से टेम्पलेट बनाएँ<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const picked = e.target.files?.[0]; if (picked) void importReferenceImage(picked); e.currentTarget.value = ""; }} /></label>
    </div>
    <section className="template-gallery">
      <div className="template-gallery-heading"><div><h3>बड़े अखबारों जैसी तैयार डिजाइन</h3><p>नमूना देखकर चुनें। चुनते ही पेज का लेआउट बदल जाएगा; फिर अपना नाम, खबर और फोटो डालें।</p></div><span>25 सिंगल पेज + 5 पूरे अखबार</span></div>
      <div className="template-gallery-grid">
        {TEMPLATE_CHOICES.map((choice) => <button type="button" key={choice.id} className={`template-choice ${template === choice.id ? "active" : ""}`} onClick={() => applyTemplate(choice.id)}>
          {(() => {
            const previewPage = choice.id.startsWith("edition-") ? makeFullEdition(choice.id, name)?.[0] : makeTemplate(choice.id, name);
            const previewHeight = pageHeight(size);
            return <span className={`template-preview template-preview-${choice.id}`} style={{ aspectRatio: `760 / ${previewHeight}` }}>
              {previewPage?.items.map((entry) => <span key={entry.id} className={`template-preview-item kind-${entry.kind}`} style={{
                left: entry.x / PAGE_WIDTH * 100 + "%",
                top: entry.y / previewHeight * 100 + "%",
                width: entry.w / PAGE_WIDTH * 100 + "%",
                height: entry.h / previewHeight * 100 + "%",
                background: entry.kind === "image" && entry.image ? "transparent" : entry.background,
                color: entry.color,
                fontSize: Math.max(1, entry.fontSize * (112 / PAGE_WIDTH)) + "px",
                columnCount: entry.kind === "article" ? entry.columns || 1 : 1,
                textAlign: entry.align || "left",
              }}>
                {entry.kind === "image" && entry.image ? <img src={entry.image} alt="" /> : entry.text}
              </span>)}
            </span>;
          })()}
          <strong>{choice.label}</strong><small>{choice.note}</small>
          <em>{template === choice.id ? "चुना हुआ" : choice.id.startsWith("edition-") ? (choice.id === "edition-hindi-regional" || choice.id === "edition-mumbai-city" ? "पूरा अंक · 6 पेज" : "पूरा अंक · 8 पेज") : "एक पेज डिजाइन"}</em>
        </button>)}
      </div>
      <p className="template-rights-note">ये मौलिक टेम्पलेट बड़े हिंदी और अंग्रेज़ी अखबारों की सामान्य छपाई शैलियों से प्रेरित हैं। किसी अखबार का असली लोगो या हूबहू पेज-कॉपी इस्तेमाल नहीं किया गया है।</p>
    </section>
    <section className="story-builder-panel">
      <div className="template-gallery-heading"><div><h3>खबर लिखें → अखबार पेज तैयार करें</h3><p>अपनी असली खबर भरें। ऐप उसी टेक्स्ट से संपादन योग्य पेज और कॉलम बनाएगा—कोई खबर या उद्धरण खुद से नहीं गढ़ेगा।</p></div><span>स्थानीय लेआउट टूल</span></div>
      <div className="story-builder-grid">
        <label>खबर की हेडलाइन<input value={storyTitle} onChange={(event) => setStoryTitle(event.target.value)} maxLength={220} placeholder="मुख्य खबर की हेडलाइन लिखें" /></label>
        <label>सेक्शन<select value={storySection} onChange={(event) => setStorySection(event.target.value)}><option>मुख्य समाचार</option><option>शहर समाचार</option><option>प्रदेश</option><option>देश-दुनिया</option><option>शिक्षा</option><option>खेल</option><option>व्यापार</option><option>मनोरंजन</option><option>संपादकीय</option></select></label>
        <label>डिजाइन शैली<select value={storyStyle} onChange={(event) => setStoryStyle(event.target.value)}><option value="classic">Classic</option><option value="school">School</option><option value="community">Community</option><option value="company">Company</option><option value="vintage">Vintage</option><option value="celebration">Celebration</option><option value="kids">Kids</option></select></label>
        <label>रिपोर्टर / बायलाइन<input value={storyByline} onChange={(event) => setStoryByline(event.target.value)} maxLength={80} placeholder="रिपोर्टर का नाम (वैकल्पिक)" /></label>
        <label>तारीख<input value={storyDate} onChange={(event) => setStoryDate(event.target.value)} maxLength={30} /></label>
        <label className="story-builder-body">पूरी खबर<textarea value={storyText} onChange={(event) => setStoryText(event.target.value)} rows={5} maxLength={12000} placeholder="अपनी सत्यापित खबर यहाँ लिखें..." /></label>
      </div>
      <button className="auth-submit" type="button" onClick={createStoryPage} disabled={!storyTitle.trim() || !storyText.trim()}>+ खबर से अखबार पेज बनाएँ</button>
    </section>
    <section className="template-gallery" style={{ marginTop: 20 }}>
      <div className="template-gallery-heading"><div><h3>Template Library</h3><p>Admin द्वारा प्रकाशित डिज़ाइन चुनें। वही पेज एडिटर में खुलेगा।</p></div><span>{savedTemplates.length} सेव टेम्पलेट</span></div>
      {savedTemplates.length > 0 ? <div className="template-gallery-grid">
        {savedTemplates.map((entry) => <button type="button" className="template-choice" key={entry.id} onClick={() => openLibraryTemplate(entry)}>
          <strong>{entry.title}</strong><small>{entry.category} · {entry.size}</small><em>टेम्पलेट खोलें</em>
        </button>)}
      </div> : <p>अभी कोई प्रकाशित कस्टम टेम्पलेट नहीं है।</p>}
      {isAdmin && <div style={{ border: "1px solid #c8d0ca", borderRadius: 10, padding: 14, marginTop: 14, display: "grid", gap: 10 }}>
        <h3 style={{ margin: 0 }}>Admin: इस डिजाइन को लाइब्रेरी में प्रकाशित करें</h3>
        <label>टेम्पलेट का नाम<input value={templateTitle} onChange={(event) => setTemplateTitle(event.target.value)} placeholder="जैसे: मेरा हिंदी फ्रंट पेज" /></label>
        <label>श्रेणी<select value={templateCategory} onChange={(event) => setTemplateCategory(event.target.value)}><option>हिंदी अखबार</option><option>अंग्रेज़ी अखबार</option><option>लोकल न्यूज़</option><option>बिज़नेस</option><option>खेल</option><option>रविवार विशेष</option><option>अन्य</option></select></label>
        <button type="button" disabled={busy} onClick={() => void saveTemplateToLibrary()}>लाइब्रेरी में प्रकाशित करें</button>
        <small>यह सुविधा केवल Firebase Admin custom claim वाले खाते को दिखेगी।</small>
      </div>}
    </section>
    <section className="all-pages-overview">
      <div className="all-pages-heading">
        <div><h3>आपके अखबार के सभी पेज</h3><p>हर पेज का छोटा नमूना यहाँ दिखेगा। जिस पेज को बदलना हो, उसकी तस्वीर पर क्लिक करें।</p></div>
        <span>{pages.length} पेज</span>
      </div>
      <div className="all-pages-grid">
        {pages.map((pg, index) => <button type="button" key={index} className={`page-overview-card ${pageIndex === index ? "active" : ""}`} onClick={() => { setPageIndex(index); setSelectedId(null); }}>
          <span className="page-overview-label"><b>{String(index + 1).padStart(2, "0")}</b>{pg.label || "अखबार पेज"}</span>
          <span className="page-thumb-paper" style={{ aspectRatio: `760 / ${height}` }}>
            {pg.pdfBackground && <img className="page-thumb-background" src={pg.pdfBackground} alt="" />}
            {pg.items.map((entry) => <span key={entry.id} className={`page-thumb-item kind-${entry.kind}`} style={{ left: entry.x / PAGE_WIDTH * 100 + "%", top: entry.y / height * 100 + "%", width: entry.w / PAGE_WIDTH * 100 + "%", height: entry.h / height * 100 + "%", background: entry.kind === "image" && entry.image ? "transparent" : entry.background, color: entry.color, fontSize: Math.max(1, entry.fontSize * (150 / PAGE_WIDTH)) + "px", columnCount: entry.kind === "article" ? entry.columns || 1 : 1 }}>
              {entry.kind === "image" && entry.image ? <img src={entry.image} alt="" /> : entry.text}
            </span>)}
          </span>
          <span className="page-overview-footer">{pageIndex === index ? "अभी खुला है" : "इस पेज को संपादित करें"}</span>
        </button>)}
      </div>
    </section>
    <div className="design-workspace">
      <aside className="design-sidebar">
        <h3>अखबार में जोड़ें</h3>
        {current.pdfBackground && <div className="reference-template-tools">
          <strong>रेफरेंस पेज और OCR</strong>
          <p>हिंदी/अंग्रेज़ी टेक्स्ट पहचानकर editable बॉक्स बनाने की कोशिश करें। नतीजे जाँचकर सुधारें।</p>
          <button type="button" disabled={ocrBusy} onClick={() => void runReferenceOcr()}>{ocrBusy ? "OCR चल रहा है..." : "OCR से editable टेक्स्ट बनाएँ"}</button>
          <button type="button" onClick={removeReferenceBackground}>रेफरेंस हटाएँ, अपना डिजाइन रखें</button>
        </div>}
        <button onClick={() => add("masthead")}>अखबार का नाम</button>
        <button onClick={() => add("headline")}>बड़ी हेडलाइन</button>
        <button onClick={() => add("article")}>खबर / लेख</button>
        <label className="add-photo">फोटो जोड़ें<input type="file" accept="image/*" onChange={(e) => addPhoto(e.target.files?.[0])} /></label>
        <button onClick={() => add("ad")}>विज्ञापन बॉक्स</button>
        <button onClick={() => add("section")}>रंगीन पट्टी / सेक्शन</button>
        <button onClick={() => add("rule")}>खबरों के बीच लाइन लगाएँ</button>
        <button onClick={() => add("headline")}>सब-हेडिंग जोड़ें</button>
        <button onClick={() => add("article")}>अतिरिक्त लेख कॉलम</button>
        <hr />
        <h3>पेज नियंत्रण</h3>
        <button onClick={newPage}>+ नया पेज</button>
        <button onClick={duplicatePage}>पेज कॉपी करें</button>
        <button onClick={deletePage}>पेज हटाएँ</button>
        <div className="page-count">पेज {pageIndex + 1} / {pages.length}</div>
      </aside>
      <div className="design-stage">
        <div className="design-stage-toolbar"><button type="button" disabled={pageIndex === 0} onClick={() => { setPageIndex(pageIndex - 1); setSelectedId(null); }}>← पिछला पेज</button><span>खबर चुनें → दाईं ओर लिखावट बदलें → पेज पर खींचकर जगह बदलें</span><button type="button" disabled={pageIndex >= pages.length - 1} onClick={() => { setPageIndex(pageIndex + 1); setSelectedId(null); }}>अगला पेज →</button></div>
        <div className="newspaper-page fabric-newspaper-page" onPointerDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <FabricNewspaperCanvas
            items={current.items}
            height={height}
            colorMode={colorMode}
            selectedId={selectedId}
            backgroundImage={current.pdfBackground}
            onSelect={setSelectedId}
            onItemChange={(id, patch) => updateItem(id, patch)}
          />
        </div>
      </div>
      <aside className="design-properties">
        <h3>आसान एडिटिंग</h3>
        {selected ? <>
          <div className="object-tools">
            <strong>चुने हुए बॉक्स के टूल</strong>
            <div className="object-tools-grid">
              <button type="button" onClick={duplicateSelected}>कॉपी बनाएँ</button>
              <button type="button" onClick={() => moveLayer("front")}>सबसे आगे</button>
              <button type="button" onClick={() => moveLayer("forward")}>एक आगे</button>
              <button type="button" onClick={() => moveLayer("backward")}>एक पीछे</button>
              <button type="button" onClick={() => moveLayer("back")}>सबसे पीछे</button>
            </div>
            <div className="object-tools-grid">
              <button type="button" onClick={() => alignSelected("left")}>बाएँ लगाएँ</button>
              <button type="button" onClick={() => alignSelected("center")}>बीच में</button>
              <button type="button" onClick={() => alignSelected("right")}>दाएँ लगाएँ</button>
            </div>
          </div>
          {selected.kind === "article" ? <label>खबर लिखें और फॉर्मेट करें<RichStoryEditor value={selected.richHtml || selected.text || ""} onChange={(richHtml, text) => updateItem(selected.id, { richHtml, text })} /></label> : selected.kind !== "image" && selected.kind !== "rule" ? <label>यहाँ खबर या हेडलाइन लिखें<textarea className="easy-text-editor" value={selected.text || ""} onChange={(e) => updateItem(selected.id, { text: e.target.value })} rows={7} placeholder="अपनी खबर यहाँ लिखें..." /></label> : null}
          {selected.kind === "image" && <><p className="editor-hint">फोटो के कोने वाले हैंडल को पकड़कर खींचें—फोटो छोटी या बड़ी होगी।</p><label>फोटो का नाम<input value={selected.text || ""} readOnly /></label><label>फोटो की चौड़ाई<input type="range" min="40" max={PAGE_WIDTH} value={selected.w} onChange={(e) => updateItem(selected.id, { w: Number(e.target.value) })} /></label><label>फोटो की ऊँचाई<input type="range" min="40" max={height} value={selected.h} onChange={(e) => updateItem(selected.id, { h: Number(e.target.value) })} /></label><label className="replace-photo">फोटो बदलने के लिए यहाँ चुनें<input type="file" accept="image/*" onChange={(e) => replaceSelectedPhoto(e.target.files?.[0])} /></label></>}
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
          {selected.kind !== "image" && selected.kind !== "rule" && <label>बॉक्स / बैकग्राउंड का रंग<input type="color" value={selected.background === "transparent" ? "#ffffff" : selected.background} onChange={(e) => updateItem(selected.id, { background: e.target.value })} /></label>}
          {selected.kind === "rule" && <><label>लाइन की मोटाई<input type="range" min="1" max="12" value={Math.max(1, Math.min(12, selected.h))} onChange={(e) => updateItem(selected.id, { h: Number(e.target.value) })} /></label><label>लाइन का रंग<input type="color" value={selected.background || "#252525"} onChange={(e) => updateItem(selected.id, { background: e.target.value })} /></label><label>लाइन की लंबाई<input type="range" min="80" max={PAGE_WIDTH} value={selected.w} onChange={(e) => updateItem(selected.id, { w: Number(e.target.value) })} /></label></>}
          {selected.kind === "article" && <label>खबर के कॉलम<select value={selected.columns || 1} onChange={(e) => updateItem(selected.id, { columns: Number(e.target.value) })}>{[1,2,3,4,5,6].map((v) => <option key={v} value={v}>{v} कॉलम</option>)}</select></label>}
          <details className="design-advanced" open={current.label?.startsWith("PDF पेज")}>
            <summary>सटीक माप और जगह (mm / pt)</summary>
            <div className="pdf-measure-grid">
              <label>X स्थान (mm)<input type="number" min="0" max={SIZE_MM[size].width} step="0.1" value={(selected.x * SIZE_MM[size].width / PAGE_WIDTH).toFixed(1)} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value)) updateItem(selected.id, { x: Math.max(0, Math.min(PAGE_WIDTH - selected.w, value * PAGE_WIDTH / SIZE_MM[size].width)) }); }} /></label>
              <label>Y स्थान (mm)<input type="number" min="0" max={SIZE_MM[size].height} step="0.1" value={(selected.y * SIZE_MM[size].height / height).toFixed(1)} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value)) updateItem(selected.id, { y: Math.max(0, Math.min(height - selected.h, value * height / SIZE_MM[size].height)) }); }} /></label>
              <label>चौड़ाई (mm)<input type="number" min="1" max={SIZE_MM[size].width} step="0.1" value={(selected.w * SIZE_MM[size].width / PAGE_WIDTH).toFixed(1)} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value) && value > 0) { const w = Math.min(PAGE_WIDTH, value * PAGE_WIDTH / SIZE_MM[size].width); updateItem(selected.id, { w, x: Math.min(selected.x, PAGE_WIDTH - w) }); } }} /></label>
              <label>ऊँचाई (mm)<input type="number" min="1" max={SIZE_MM[size].height} step="0.1" value={(selected.h * SIZE_MM[size].height / height).toFixed(1)} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value) && value > 0) { const h = Math.min(height, value * height / SIZE_MM[size].height); updateItem(selected.id, { h, y: Math.min(selected.y, height - h) }); } }} /></label>
            </div>
            {selected.kind !== "image" && selected.kind !== "rule" && <label>फॉन्ट आकार (pt)<input type="number" min="4" max="120" step="0.5" value={(selected.fontSize * SIZE_MM[size].width / PAGE_WIDTH * 72 / 25.4).toFixed(1)} onChange={(e) => { const value = Number(e.target.value); if (Number.isFinite(value) && value > 0) updateItem(selected.id, { fontSize: Math.max(4, Math.min(120, value * 25.4 / 72 * PAGE_WIDTH / SIZE_MM[size].width)) }); }} /></label>}
            <label>बाएँ-दाएँ जगह<input type="range" min="0" max={Math.max(0, PAGE_WIDTH - selected.w)} value={Math.min(selected.x, PAGE_WIDTH - selected.w)} onChange={(e) => updateItem(selected.id, { x: Number(e.target.value) })} /></label>
            <label>ऊपर-नीचे जगह<input type="range" min="0" max={Math.max(0, height - selected.h)} value={Math.min(selected.y, height - selected.h)} onChange={(e) => updateItem(selected.id, { y: Number(e.target.value) })} /></label>
            <label>चौड़ाई (त्वरित आकार)<input type="range" min="30" max={PAGE_WIDTH} value={Math.min(PAGE_WIDTH, selected.w)} onChange={(e) => updateItem(selected.id, { w: Number(e.target.value), x: Math.min(selected.x, PAGE_WIDTH - Number(e.target.value)) })} /></label>
            <label>ऊँचाई (त्वरित आकार)<input type="range" min="18" max={Math.round(height)} value={Math.min(height, selected.h)} onChange={(e) => updateItem(selected.id, { h: Number(e.target.value), y: Math.min(selected.y, height - Number(e.target.value)) })} /></label>
          </details>
          <button type="button" className="delete-design-item" onClick={() => { setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: pg.items.filter((entry) => entry.id !== selected.id) } : pg)); setSelectedId(null); }}>चुना हुआ हटाएँ</button>
        </> : <p>पेज पर जिस खबर, फोटो या बॉक्स को बदलना है, उसे एक बार चुनें। टेक्स्ट यहीं लिखें। पेज पर खींचकर उसकी जगह बदलें।</p>}
      </aside>
    </div>
    {!draftLoaded && <p className="editor-saving-note">आपका पुराना डिजाइन देखा जा रहा है...</p>}
    <p className="editor-saving-note">खबरों के बीच क्षैतिज लाइन लगाएँ; लाइन चुनकर उसकी मोटाई, रंग और लंबाई बदलें। लाइन को पेज पर खींचकर खबरों के बीच सही जगह रखें।</p>
    {cropRequest && <PhotoCropDialog src={cropRequest.src} onApply={applyCroppedPhoto} onCancel={cancelPhotoCrop} />}
  </section>;
}
