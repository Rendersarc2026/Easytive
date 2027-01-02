import { currentDict } from "@/i18n/server";
import { HeaderBar } from "./HeaderBar";

/** The site header in the page's language. */
export async function Header() {
  const { lang, t } = await currentDict();
  return <HeaderBar lang={lang} text={t.header} />;
}
