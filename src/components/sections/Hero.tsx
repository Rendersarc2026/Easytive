"use client";

import { getImageProps } from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { HERO_DESKTOP_QUERY, HERO_MOBILE_QUERY, heroVideo } from "@/data/site";
import { Arrow } from "../icons";

// Pre-launch hero: a muted, looping video (its headline is part of the video)
// and the About us button. The page's h1 is in HomeIntro, below.
// Phones and portrait screens get the 4:5 cut, the rest the 16:9 one.
// The poster <picture> behind shows the matching first frame until playback
// starts, and stays when the visitor prefers reduced motion.
// The posters are the page's largest paint: let the image optimiser send a
// small WebP sized to the screen instead of the full JPEG. The video (~2 MB)
// only starts downloading once the poster has loaded, so it can't slow that
// paint down, and never for visitors who prefer reduced motion.
const common = { alt: "", sizes: "100vw" };
const { props: posterDesktop } = getImageProps({ ...common, src: heroVideo.desktop.poster, width: 1280, height: 720 });
const { props: posterMobile } = getImageProps({ ...common, src: heroVideo.mobile.poster, width: 1080, height: 1344 });

export function Hero({ link }: { link: { label: string; href: string } }) {
  const video = useRef<HTMLVideoElement>(null);
  const poster = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const v = video.current;
    const img = poster.current;
    if (!v || !img) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // iOS only autoplays muted video; set it on the element itself to be sure.
    v.muted = true;

    // Load the cut for this screen, and again whenever the screen crosses the
    // breakpoint (rotating, resizing, dev-tools device mode), so phones always
    // play the 4:5 cut and wide screens the 16:9 one.
    const mq = window.matchMedia(HERO_MOBILE_QUERY);
    const pick = () => {
      const want = new URL((mq.matches ? heroVideo.mobile : heroVideo.desktop).src, location.href).href;
      if (v.currentSrc !== want) {
        v.src = want;
        v.load();
      }
      v.play().catch(() => {
        // Autoplay blocked (e.g. low-power mode): the poster stays up.
      });
    };

    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      pick();
      mq.addEventListener("change", pick);
    };
    if (img.complete) start();
    else {
      img.addEventListener("load", start, { once: true });
      img.addEventListener("error", start, { once: true });
    }
    return () => {
      img.removeEventListener("load", start);
      img.removeEventListener("error", start);
      mq.removeEventListener("change", pick);
    };
  }, []);

  return (
    <section className="hero">
      {/* Hoisted to <head>, so the poster starts loading before the scripts. */}
      <link rel="preload" as="image" fetchPriority="high" media={HERO_MOBILE_QUERY} imageSrcSet={posterMobile.srcSet} imageSizes="100vw" />
      <link rel="preload" as="image" fetchPriority="high" media={HERO_DESKTOP_QUERY} imageSrcSet={posterDesktop.srcSet} imageSizes="100vw" />
      <picture className="hv-poster">
        <source media={HERO_MOBILE_QUERY} srcSet={posterMobile.srcSet} sizes="100vw" />
        <img ref={poster} src={posterDesktop.src} srcSet={posterDesktop.srcSet} sizes="100vw" alt="" fetchPriority="high" />
      </picture>
      {/* No src until the effect above picks one, so nothing downloads before the poster. */}
      <video ref={video} className="hv" muted loop playsInline preload="none" aria-hidden="true" disablePictureInPicture />

      <div className="hero-copy">
        <div className="ctas">
          <Link className="btn btn-light" href={link.href}>
            {link.label} <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
