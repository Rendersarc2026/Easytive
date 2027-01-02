// Photos for the store's home page sections, from the approved design (branch
// abin/future-update). Only what needs no proof is used: that design's
// reviews, press names, doctors, customer numbers, doses and delivery promises
// were placeholders and stay out until Easytive confirms them.

import balconyReading from "@/assets/brand/balcony-reading.jpg";
import beachLaugh from "@/assets/brand/beach-laugh.jpg";
import bottleHand from "@/assets/brand/bottle-hand.jpg";
import friendsCar from "@/assets/brand/friends-car.jpg";
import iconEmboss from "@/assets/brand/icon-emboss.jpg";
import sunsetDance from "@/assets/brand/sunset-dance.jpg";
import sunsetRocks from "@/assets/brand/sunset-rocks.jpg";
import windowBlur from "@/assets/brand/window-blur.jpg";

export const statementImages = { a: bottleHand, b: iconEmboss, c: sunsetRocks };

/** In the order shown. The words are in the dictionaries (src/i18n/shop.en.ts). */
export const momentImages = [
  { name: "roadTrip", src: friendsCar },
  { name: "party", src: sunsetDance },
  { name: "morning", src: balconyReading },
  { name: "beach", src: beachLaugh },
  { name: "pause", src: windowBlur },
] as const;
