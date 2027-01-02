// The URL next/image uses for each size of a picture (images.loaderFile in
// next.config.ts). Photos are resized by this site's own /media route and cached
// by nginx (deploy/nginx/easytive.conf), so each size is only made once.
//
// Files in public/ can't be resized this way; give those <Image unoptimized>.

export default function imageLoader({ src, width }: { src: string; width: number }): string {
  return `${src}?w=${width}`;
}
