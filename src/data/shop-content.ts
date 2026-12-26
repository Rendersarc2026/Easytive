// Words and photos for the store's home page sections, from the approved design
// (branch abin/future-update). Only what needs no proof is here: that design's
// reviews, press names, doctors, customer numbers, doses and delivery promises
// were placeholders and stay out until Easytive confirms them.

import type { StaticImageData } from "next/image";
import balconyReading from "@/assets/brand/balcony-reading.jpg";
import beachLaugh from "@/assets/brand/beach-laugh.jpg";
import bottleHand from "@/assets/brand/bottle-hand.jpg";
import friendsCar from "@/assets/brand/friends-car.jpg";
import iconEmboss from "@/assets/brand/icon-emboss.jpg";
import sunsetDance from "@/assets/brand/sunset-dance.jpg";
import sunsetRocks from "@/assets/brand/sunset-rocks.jpg";
import windowBlur from "@/assets/brand/window-blur.jpg";

export const statementImages = { a: bottleHand, b: iconEmboss, c: sunsetRocks };

export const moments: { src: StaticImageData; alt: string; label: string; line: string }[] = [
  { src: friendsCar, alt: "Two women laughing in an open-top car on a country road", label: "The road trip", line: "No pit-stop maths." },
  { src: sunsetDance, alt: "A couple dancing on a lakeside deck at sunset", label: "The party", line: "Stay for the last song." },
  { src: balconyReading, alt: "Someone reading on a sunny balcony over the water", label: "The morning", line: "A slow one, uninterrupted." },
  { src: beachLaugh, alt: "A woman laughing on the beach under a straw hat brim", label: "The beach day", line: "All day, all yours." },
  { src: windowBlur, alt: "A woman by a window overlooking the sea, softly out of focus", label: "The pause", line: "Nowhere you need to be." },
];

export const shopFaq: { question: string; answer: string }[] = [
  {
    question: "Is Easytive a treatment for UTIs?",
    answer:
      "No. Easytive products are dietary supplements for everyday urinary comfort. They do not diagnose, treat, cure or prevent any disease. If you have burning, fever, blood in your urine or pain in your back or side, see a doctor.",
  },
  {
    question: "Can I take it with my medicines?",
    answer:
      "Most people can, but check with your doctor first if you take blood thinners such as warfarin, diabetes medicines, or anything prescribed for your kidneys or bladder.",
  },
  {
    question: "Can I take it if I'm pregnant or breastfeeding?",
    answer: "Please speak to your doctor before taking any supplement while pregnant or breastfeeding.",
  },
];
