import Image from "next/image";
import Link from "next/link";
import { HomeLink, linkBrand } from "@/components/HomeLink";
import { SocialIcon } from "@/components/icons";
import { NewsletterForm } from "@/components/NewsletterForm";
import { socials } from "@/data/site";
import { localePath } from "@/i18n/config";
import { currentDict } from "@/i18n/server";

// The Easy Letter sign-up. Hidden until sign-ups are really stored (the form
// only shows a "preview" note); flip to true once it saves emails, and update
// the privacy policy (components/legal) to match.
const SHOW_NEWSLETTER = false;

export async function Footer() {
  const { lang, t } = await currentDict();
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="ftop solo">
          <div className="fbrand">
            <Image src="/easytive-logo-small.png" alt="Easytive" width={480} height={105} unoptimized />
            <ul className="fsocial" aria-label={t.footer.social}>
              {socials.map((s) => (
                <li key={s.name}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${t.footer.socialOn} ${s.name}`}>
                    <SocialIcon name={s.name} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          {SHOW_NEWSLETTER && <NewsletterForm text={t.newsletter} />}
        </div>
        <div className="fine">
          <p>{linkBrand(t.footer.disclaimer)}</p>
          <div className="flegal">
            <Link href={localePath(lang, "/contact")}>{t.footer.contact}</Link>
            <Link href={localePath(lang, "/privacy")}>{t.footer.privacy}</Link>
            <Link href={localePath(lang, "/terms")}>{t.footer.terms}</Link>
            <span>
              © 2026 <HomeLink />
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
