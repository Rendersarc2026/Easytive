// The URL next/image uses for each size of a picture (images.loaderFile in
// next.config.ts). Photos are resized by this site's own /media route and cached
// by the CDN, not by Vercel's image optimiser: that has a monthly quota, and once
// it is used up every picture fails with "402 Payment Required".
//
// Files in public/ can't be resized this way; give those <Image unoptimized>.

export default function imageLoader({ src, width }: { src: string; width: number }): string {
  return `${src}?w=${width}`;
}
